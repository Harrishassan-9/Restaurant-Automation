import "server-only";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { lapsedCutoff } from "@/lib/customers/queries";

const log = createLogger("dashboard.analytics");

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export const parseRange = (v: unknown): Range => (RANGES.includes(Number(v) as Range) ? (Number(v) as Range) : 30);

export interface DayStat {
  day: string;
  visits: number;
  stamped: number;
  new_members: number;
  returning_guests: number;
  spend_minor: number;
  rewards_unlocked: number;
  rewards_redeemed: number;
}

export interface PeriodTotals {
  visits: number;
  stamped: number;
  newMembers: number;
  returningGuests: number;
  spendMinor: number;
  rewardsUnlocked: number;
  rewardsRedeemed: number;
}

export interface Analytics {
  range: Range;
  days: DayStat[];
  current: PeriodTotals;
  previous: PeriodTotals;
  weekday: { day: string; avgVisits: number }[];
  mix: { regulars: number; newGuests: number; atRisk: number; notYet: number };
  topGuests: { id: string; name: string | null; phone: string; visits: number; spendMinor: number; lastVisitAt: string | null }[];
}

const sum = (rows: DayStat[]): PeriodTotals => ({
  visits: rows.reduce((a, r) => a + r.visits, 0),
  stamped: rows.reduce((a, r) => a + r.stamped, 0),
  newMembers: rows.reduce((a, r) => a + r.new_members, 0),
  returningGuests: rows.reduce((a, r) => a + r.returning_guests, 0),
  spendMinor: rows.reduce((a, r) => a + Number(r.spend_minor), 0),
  rewardsUnlocked: rows.reduce((a, r) => a + r.rewards_unlocked, 0),
  rewardsRedeemed: rows.reduce((a, r) => a + r.rewards_redeemed, 0),
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Everything the analytics page and its exports need, one round of parallel queries. */
export async function getAnalytics(orgId: string, range: Range): Promise<Analytics> {
  const supabase = await createClient();
  const done = log.time("analytics", { orgId, range });
  const count = { count: "exact", head: true } as const;
  const lapsed = lapsedCutoff();
  const since30 = new Date(Date.now() - 30 * 86_400_000).toISOString();

  const [stats, regulars, newGuests, atRisk, notYet, top] = await Promise.all([
    // Twice the range: the first half is the comparison period.
    supabase.rpc("restaurant_daily_stats", { p_org: orgId, p_days: range * 2 }),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).gte("counted_visits", 2).gte("last_visit_at", lapsed),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).lt("counted_visits", 2).gt("total_visits", 0).gte("last_visit_at", since30),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).lt("last_visit_at", lapsed),
    supabase.from("customers").select("id", count).eq("organization_id", orgId).eq("total_visits", 0),
    supabase
      .from("customers")
      .select("id, display_name, phone_e164, counted_visits, total_spend_minor, last_visit_at")
      .eq("organization_id", orgId)
      .order("counted_visits", { ascending: false })
      .order("total_spend_minor", { ascending: false })
      .limit(10),
  ]);
  const failed = [stats, regulars, newGuests, atRisk, notYet, top].find((r) => r.error)?.error;
  if (failed) {
    log.error("analytics query failed", { orgId, error: failed });
    throw failed;
  }

  const all = (stats.data ?? []) as DayStat[];
  const days = all.slice(-range);
  const prev = all.slice(0, Math.max(0, all.length - range));

  // Average visits per weekday over the selected range.
  const byWeekday = WEEKDAYS.map(() => ({ total: 0, n: 0 }));
  for (const d of days) {
    const wd = (new Date(`${d.day}T00:00:00Z`).getUTCDay() + 6) % 7;
    byWeekday[wd]!.total += d.visits;
    byWeekday[wd]!.n += 1;
  }

  done({ days: days.length });
  return {
    range,
    days,
    current: sum(days),
    previous: sum(prev),
    weekday: WEEKDAYS.map((day, i) => ({ day, avgVisits: byWeekday[i]!.n ? byWeekday[i]!.total / byWeekday[i]!.n : 0 })),
    mix: { regulars: regulars.count ?? 0, newGuests: newGuests.count ?? 0, atRisk: atRisk.count ?? 0, notYet: notYet.count ?? 0 },
    topGuests: (top.data ?? [])
      .filter((c) => c.counted_visits > 0)
      .map((c) => ({
        id: c.id,
        name: c.display_name,
        phone: c.phone_e164,
        visits: c.counted_visits,
        spendMinor: c.total_spend_minor,
        lastVisitAt: c.last_visit_at,
      })),
  };
}

/** % change vs the previous period, or null when there is no baseline. */
export function delta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

export const dayLabel = (iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...opts }).format(new Date(`${iso}T00:00:00Z`));
