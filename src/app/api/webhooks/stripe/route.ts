import type Stripe from "stripe";
import { stripe, syncInvoice, syncSubscription } from "@/lib/billing/stripe";
import { serverEnv } from "@/lib/env.server";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("webhook.stripe");

const HANDLED = new Set<Stripe.Event.Type>([
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "invoice.paid",
  "invoice.payment_failed",
]);

export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const body = await request.text(); // raw body: required for signature verification

  let event: Stripe.Event;
  try {
    event = stripe().webhooks.constructEvent(body, signature ?? "", serverEnv().STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    log.warn("invalid signature", { error: err });
    return new Response("Invalid signature", { status: 400 });
  }

  const l = log.child({ eventId: event.id, type: event.type });
  if (!HANDLED.has(event.type)) {
    l.debug("ignored event type");
    return Response.json({ received: true });
  }

  // Idempotency: Stripe retries and can deliver an event more than once.
  const admin = createAdminClient();
  const { data: seen } = await admin.from("stripe_events").select("processed_at").eq("id", event.id).maybeSingle();
  if (seen?.processed_at) {
    l.info("duplicate event, already processed");
    return Response.json({ received: true, duplicate: true });
  }
  if (!seen) await admin.from("stripe_events").insert({ id: event.id, type: event.type });

  try {
    await handle(event, l);
    await admin.from("stripe_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
    l.info("event processed");
    return Response.json({ received: true });
  } catch (err) {
    l.error("event processing failed", { error: err });
    await admin.from("stripe_events").update({ error: String(err) }).eq("id", event.id);
    // 500 → Stripe retries with backoff.
    return new Response("Processing failed", { status: 500 });
  }
}

async function handle(event: Stripe.Event, l: ReturnType<typeof log.child>) {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object;
      if (session.mode !== "subscription" || !session.subscription) return;
      const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
      await syncSubscription(await stripe().subscriptions.retrieve(subId), "webhook.checkout");
      return;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object, `webhook.${event.type}`);
      return;
    case "invoice.paid":
    case "invoice.payment_failed": {
      const subRef = event.data.object.parent?.subscription_details?.subscription;
      if (!subRef) return;
      const subId = typeof subRef === "string" ? subRef : subRef.id;
      const sub = await stripe().subscriptions.retrieve(subId);
      await syncSubscription(sub, `webhook.${event.type}`);
      if (sub.metadata.organization_id) await syncInvoice(event.data.object, sub.metadata.organization_id, `webhook.${event.type}`);
      if (event.type === "invoice.payment_failed") l.warn("payment failed", { subscriptionId: subId });
      return;
    }
  }
}
