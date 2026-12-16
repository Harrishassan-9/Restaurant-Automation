import "server-only";
import { cache } from "react";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("loyalty.queries");

export const getCurrentProgram = cache(async (organizationId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("loyalty_programs")
    .select("id, version, visits_required, window_days, min_spend_minor, reward_title, reward_description, reward_validity_days, created_at")
    .eq("organization_id", organizationId)
    .eq("is_current", true)
    .maybeSingle();
  if (error) {
    log.error("could not load program", { organizationId, error });
    throw error;
  }
  return data;
});

export type Program = NonNullable<Awaited<ReturnType<typeof getCurrentProgram>>>;

export interface BranchToday {
  visits: number;
  stamps: number;
  redeemed: number;
  recent: {
    id: string;
    created_at: string;
    bill_amount_minor: number;
    result: "counted" | "below_minimum_spend" | "daily_limit_reached";
    reward_id: string | null;
    customer: { phone_e164: string; display_name: string | null } | null;
  }[];
}

/** Midnight today in the org's timezone, as `{ date: "2026-12-16", start: ISO }`. */
function startOfToday(timeZone: string) {
  const now = new Date();
  const date = new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  const offset =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")
      ?.value.replace("GMT", "") || "Z";
  return { date, start: new Date(`${date}T00:00:00${offset}`).toISOString() };
}

/** What the counter has done today at one branch (business date in the org's timezone). */
export async function getBranchToday(organizationId: string, branchId: string): Promise<BranchToday> {
  const supabase = await createClient();
  const done = log.time("branch today", { organizationId, branchId });
  const org = await supabase.from("organizations").select("timezone").eq("id", organizationId).single();
  if (org.error) {
    log.error("could not load timezone", { organizationId, error: org.error });
    throw org.error;
  }
  const { date, start } = startOfToday(org.data.timezone);
  const count = { count: "exact", head: true } as const;

  const [recent, stamps, redeemed] = await Promise.all([
    supabase
      .from("visits")
      .select("id, created_at, bill_amount_minor, result, reward_id, customer:customers(phone_e164, display_name)", { count: "exact" })
      .eq("organization_id", organizationId)
      .eq("branch_id", branchId)
      .eq("business_date", date)
      .is("voided_at", null)
      .order("created_at", { ascending: false })
      .limit(30),
    supabase
      .from("visits")
      .select("id", count)
      .eq("organization_id", organizationId)
      .eq("branch_id", branchId)
      .eq("business_date", date)
      .eq("result", "counted")
      .is("voided_at", null),
    supabase
      .from("rewards")
      .select("id", count)
      .eq("organization_id", organizationId)
      .eq("redeemed_branch_id", branchId)
      .eq("status", "redeemed")
      .gte("redeemed_at", start),
  ]);
  const error = [recent, stamps, redeemed].find((r) => r.error)?.error;
  if (error) {
    log.error("branch today failed", { organizationId, branchId, error });
    throw error;
  }
  done();
  return {
    visits: recent.count ?? 0,
    stamps: stamps.count ?? 0,
    redeemed: redeemed.count ?? 0,
    recent: (recent.data ?? []) as BranchToday["recent"],
  };
}
