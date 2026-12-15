import "server-only";
import { cache } from "react";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("billing.usage");

export interface PlanUsage {
  plan: "starter" | "growth" | "pro";
  planName: string;
  members: number;
  memberLimit: number | null;
  /** Active branches allowed (null = unlimited). */
  branchLimit: number | null;
  /** Guests turned away by the member cap in the last 30 days. */
  blockedJoins: number;
  priceMinor: number;
  currency: string;
}

/** Plan, limits and usage for the paywall surfaces (sidebar meter, banners, billing). */
export const getPlanUsage = cache(async (organizationId: string): Promise<PlanUsage> => {
  const supabase = await createClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [sub, members, blocked] = await Promise.all([
    supabase
      .from("subscriptions")
      .select("plan, plans(name, max_loyalty_members, max_branches, price_minor, currency)")
      .eq("organization_id", organizationId)
      .single(),
    supabase.from("customers").select("id", { count: "exact", head: true }).eq("organization_id", organizationId),
    supabase
      .from("audit_logs")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("action", "customer.blocked_by_plan_limit")
      .gte("created_at", since),
  ]);

  if (sub.error) {
    log.error("could not load subscription", { organizationId, error: sub.error });
    throw sub.error;
  }

  return {
    plan: sub.data.plan,
    planName: sub.data.plans?.name ?? "Starter",
    members: members.count ?? 0,
    memberLimit: sub.data.plans?.max_loyalty_members ?? null,
    branchLimit: sub.data.plans?.max_branches ?? null,
    blockedJoins: blocked.count ?? 0,
    priceMinor: sub.data.plans?.price_minor ?? 0,
    currency: sub.data.plans?.currency ?? "USD",
  };
});
