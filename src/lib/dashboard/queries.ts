import "server-only";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("dashboard.queries");

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

export interface OverviewStats {
  members: number;
  newMembers7d: number;
  returningMembers: number;
  visits7d: number;
  stamped7d: number;
  rewardsUnlocked30d: number;
  rewardsRedeemed30d: number;
  atRisk: number;
  recentVisits: {
    id: string;
    created_at: string;
    bill_amount_minor: number;
    result: "counted" | "below_minimum_spend" | "daily_limit_reached";
    reward_id: string | null;
    customer: { phone_e164: string; display_name: string | null } | null;
  }[];
}

/** All overview numbers in parallel; each is an indexed count scoped by organization_id. */
export async function getOverview(orgId: string): Promise<OverviewStats> {
  const supabase = await createClient();
  const count = { count: "exact", head: true } as const;
  const done = log.time("overview", { orgId });

  const [members, newMembers, returning, visits, stamped, unlocked, redeemed, atRisk, recent] = await Promise.all([
    supabase.from("customers").select("id", count).eq("organization_id", orgId),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).gte("created_at", daysAgo(7)),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).gte("counted_visits", 2),
    supabase.from("visits").select("id", count).eq("organization_id", orgId).is("voided_at", null).gte("created_at", daysAgo(7)),
    supabase
      .from("visits")
      .select("id", count)
      .eq("organization_id", orgId)
      .eq("result", "counted")
      .is("voided_at", null)
      .gte("created_at", daysAgo(7)),
    supabase.from("rewards").select("id", count).eq("organization_id", orgId).gte("unlocked_at", daysAgo(30)),
    supabase.from("rewards").select("id", count).eq("organization_id", orgId).eq("status", "redeemed").gte("redeemed_at", daysAgo(30)),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).lt("last_visit_at", daysAgo(30)),
    supabase
      .from("visits")
      .select("id, created_at, bill_amount_minor, result, reward_id, customer:customers(phone_e164, display_name)")
      .eq("organization_id", orgId)
      .is("voided_at", null)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const firstError = [members, newMembers, returning, visits, stamped, unlocked, redeemed, atRisk, recent].find((r) => r.error)?.error;
  if (firstError) {
    log.error("overview query failed", { orgId, error: firstError });
    throw firstError;
  }
  done();

  return {
    members: members.count ?? 0,
    newMembers7d: newMembers.count ?? 0,
    returningMembers: returning.count ?? 0,
    visits7d: visits.count ?? 0,
    stamped7d: stamped.count ?? 0,
    rewardsUnlocked30d: unlocked.count ?? 0,
    rewardsRedeemed30d: redeemed.count ?? 0,
    atRisk: atRisk.count ?? 0,
    recentVisits: (recent.data ?? []) as OverviewStats["recentVisits"],
  };
}

export interface AlmostThere {
  total: number;
  rows: { customer_id: string; phone_e164: string; display_name: string | null; stamps: number; visits_required: number }[];
}

/** Guests exactly one stamp from a reward (paywall moment: "nudge them on WhatsApp"). */
export async function getAlmostThere(orgId: string, limit = 5): Promise<AlmostThere> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("almost_there", { p_org: orgId, p_limit: limit });
  if (error) {
    log.error("almost_there failed", { orgId, error });
    return { total: 0, rows: [] };
  }
  return { total: Number(data?.[0]?.total_count ?? 0), rows: data ?? [] };
}

export interface Attention {
  newOrders: number;
  /** Orders not closed or cancelled yet at the branch, the same total as the Orders board. */
  openOrders: number;
  unhappy: { id: string; rating: number; comment: string | null; created_at: string; customer: { display_name: string | null; phone_e164: string } | null }[];
  daily: { day: string; visits: number; new_members: number; rewards_unlocked: number; rewards_redeemed: number }[];
}

/** Dashboard extras: orders waiting, recent unhappy feedback and 30 days of daily totals. */
export async function getAttention(orgId: string, branchId: string): Promise<Attention> {
  const supabase = await createClient();
  const [orders, open, feedback, daily] = await Promise.all([
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("branch_id", branchId).eq("status", "placed"),
    supabase.from("orders").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("branch_id", branchId).in("status", ["placed", "accepted", "ready", "served"]),
    supabase
      .from("feedback")
      .select("id, rating, comment, created_at, customer:customers(display_name, phone_e164)")
      .eq("organization_id", orgId)
      .lte("rating", 3)
      .gte("created_at", daysAgo(7))
      .order("created_at", { ascending: false })
      .limit(10),
    supabase.rpc("restaurant_daily_stats", { p_org: orgId, p_days: 30 }),
  ]);
  for (const res of [orders, open, feedback, daily]) {
    if (res.error) {
      log.error("attention query failed", { orgId, error: res.error });
      throw res.error;
    }
  }
  return {
    newOrders: orders.count ?? 0,
    openOrders: open.count ?? 0,
    unhappy: (feedback.data ?? []) as Attention["unhappy"],
    daily: daily.data ?? [],
  };
}
