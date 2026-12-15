"use server";

import { redirect } from "next/navigation";
import { fail, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { stripe } from "@/lib/billing/stripe";
import { publicEnv } from "@/lib/env";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("billing.actions");

async function ownerContext(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const l = log.child({ action, slug, orgId: ctx.restaurant.organization_id, requestId: await getRequestId() });
  return { ctx, l };
}

/** Creates (once) the Stripe customer for a restaurant and returns its id. */
async function ensureCustomer(orgId: string, name: string, email: string) {
  const admin = createAdminClient();
  const { data: sub, error } = await admin.from("subscriptions").select("stripe_customer_id").eq("organization_id", orgId).single();
  if (error) throw error;
  if (sub.stripe_customer_id) return sub.stripe_customer_id;

  const customer = await stripe().customers.create(
    { name, email, metadata: { organization_id: orgId } },
    { idempotencyKey: `customer-${orgId}` },
  );
  await admin.from("subscriptions").update({ stripe_customer_id: customer.id }).eq("organization_id", orgId);
  return customer.id;
}

/** `returnTo: "welcome"` is the first-run paywall: success lands on the welcome screen. */
export async function startCheckout(slug: string, returnTo: "billing" | "welcome" = "billing"): Promise<ActionResult<never>> {
  const { ctx, l } = await ownerContext(slug, "checkout");
  if (!ctx.can.manageBilling) return fail("Only the owner can manage billing.");
  if (ctx.restaurant.plan === "pro") redirect(returnTo === "welcome" ? `/start/${slug}/welcome` : `/app/${slug}/billing`);

  let url: string;
  try {
    const admin = createAdminClient();
    const { data: plan } = await admin.from("plans").select("stripe_price_id").eq("tier", "pro").single();
    if (!plan?.stripe_price_id) {
      l.error("pro plan has no stripe_price_id, run npm run stripe:setup");
      return fail("Billing isn't configured yet.");
    }

    const orgId = ctx.restaurant.organization_id;
    const customer = await ensureCustomer(orgId, ctx.restaurant.name, ctx.user.email);
    const app = publicEnv().NEXT_PUBLIC_APP_URL;
    const success = returnTo === "welcome" ? `${app}/start/${slug}/welcome` : `${app}/app/${slug}/billing`;
    const cancel = returnTo === "welcome" ? `${app}/start/${slug}` : `${app}/app/${slug}/billing`;

    const session = await stripe().checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: orgId,
      line_items: [{ price: plan.stripe_price_id, quantity: 1 }],
      subscription_data: { metadata: { organization_id: orgId } },
      metadata: { organization_id: orgId },
      allow_promotion_codes: true,
      success_url: `${success}?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${cancel}?checkout=cancelled`,
    });
    l.info("checkout session created", { sessionId: session.id });
    url = session.url!;
  } catch (err) {
    l.error("could not create checkout session", { error: err });
    return fail("Couldn't open checkout. Please try again.");
  }
  redirect(url);
}

export async function openBillingPortal(slug: string): Promise<ActionResult<never>> {
  const { ctx, l } = await ownerContext(slug, "portal");
  if (!ctx.can.manageBilling) return fail("Only the owner can manage billing.");

  let url: string;
  try {
    const customer = await ensureCustomer(ctx.restaurant.organization_id, ctx.restaurant.name, ctx.user.email);
    const session = await stripe().billingPortal.sessions.create({
      customer,
      return_url: `${publicEnv().NEXT_PUBLIC_APP_URL}/app/${slug}/billing`,
    });
    l.info("portal session created");
    url = session.url;
  } catch (err) {
    l.error("could not open billing portal", { error: err });
    return fail("Couldn't open the billing portal. In Stripe test mode, save the portal settings once in the dashboard.");
  }
  redirect(url);
}
