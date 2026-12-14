import "server-only";
import Stripe from "stripe";
import { serverEnv } from "@/lib/env.server";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

const log = createLogger("billing.stripe");

let client: Stripe | null = null;
export function stripe(): Stripe {
  client ??= new Stripe(serverEnv().STRIPE_SECRET_KEY, { appInfo: { name: "Regulars" } });
  return client;
}

type SubStatus = Database["public"]["Enums"]["subscription_status"];

function mapStatus(status: Stripe.Subscription.Status): SubStatus {
  // Stripe's status type is open-ended (string), so map explicitly.
  const map: Record<string, SubStatus> = {
    active: "active",
    trialing: "trialing",
    past_due: "past_due",
    canceled: "canceled",
    incomplete: "incomplete",
    unpaid: "unpaid",
    incomplete_expired: "canceled",
    paused: "past_due",
  };
  return map[status] ?? "incomplete";
}

/** Statuses that keep Pro features on. past_due keeps access during Stripe's retry window. */
const PAID_STATUSES: SubStatus[] = ["active", "trialing", "past_due"];

/**
 * Single place that writes Stripe state into public.subscriptions. Called by
 * the webhook and by the checkout success page, so it must be idempotent.
 */
export async function syncSubscription(sub: Stripe.Subscription, source: string) {
  const organizationId = sub.metadata.organization_id;
  if (!organizationId) {
    log.warn("subscription without organization_id metadata, ignoring", { subscriptionId: sub.id, source });
    return;
  }

  const status = mapStatus(sub.status);
  const plan = PAID_STATUSES.includes(status) ? "pro" : "starter";
  const periodEnd = sub.items.data[0]?.current_period_end;
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const { error } = await createAdminClient()
    .from("subscriptions")
    .update({
      plan,
      status,
      stripe_customer_id: customerId,
      stripe_subscription_id: sub.id,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      cancel_at_period_end: sub.cancel_at_period_end,
    })
    .eq("organization_id", organizationId);

  if (error) {
    log.error("could not sync subscription", { organizationId, subscriptionId: sub.id, error, source });
    throw error;
  }

  await createAdminClient().from("audit_logs").insert({
    organization_id: organizationId,
    actor_type: "system",
    action: "subscription.synced",
    entity_type: "subscription",
    entity_id: sub.id,
    new_values: { plan, status, cancel_at_period_end: sub.cancel_at_period_end },
    metadata: { source },
  });
  log.info("subscription synced", { organizationId, subscriptionId: sub.id, plan, status, source });
}
