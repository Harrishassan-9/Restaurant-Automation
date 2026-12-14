"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("loyalty.stamp");

export interface CheckInPreview {
  check_in_id: string;
  expires_at: string;
  customer: { id: string; display_name: string | null; phone_e164: string; counted_visits: number; first_visit: boolean };
  progress: { visits_required: number; stamps: number; remaining: number } | null;
  rewards: { id: string; title: string; expires_at: string }[];
}

export interface StampResult {
  result: "counted" | "below_minimum_spend" | "daily_limit_reached";
  progress: { visits_required: number; stamps: number; remaining: number } | null;
  reward_unlocked: { id: string; title: string; expires_at: string } | null;
}

const CODE = /^\d{4}$/;

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const l = log.child({ action, slug, branchId: ctx.branch.id, userId: ctx.user.id, requestId: await getRequestId() });
  return { ctx, l, supabase: await createClient() };
}

export async function previewCheckIn(slug: string, code: string): Promise<ActionResult<CheckInPreview>> {
  if (!CODE.test(code)) return fail("Codes are 4 digits.");
  const { ctx, l, supabase } = await context(slug, "preview");
  const { data, error } = await supabase.rpc("staff_check_in_preview", { p_branch: ctx.branch.id, p_code: code });
  if (error) {
    l.error("preview failed", { error });
    return fail("Couldn't look up that code.");
  }
  if (!data) {
    l.info("code not found", { code });
    return fail("No active code matches. Ask the guest to refresh their card.", { code: "not_found" });
  }
  return ok(data as unknown as CheckInPreview);
}

export async function stampVisit(slug: string, input: { code: string; billRupees: number }): Promise<ActionResult<StampResult>> {
  if (!CODE.test(input.code)) return fail("Codes are 4 digits.");
  if (!Number.isFinite(input.billRupees) || input.billRupees < 0 || input.billRupees > 10_000_000) {
    return fail("Enter the bill amount in rupees.", { fieldErrors: { bill: "Invalid amount" } });
  }
  const { ctx, l, supabase } = await context(slug, "stamp");
  const done = l.time("claim_check_in", { code: input.code, billRupees: input.billRupees });

  const { data, error } = await supabase.rpc("claim_check_in", {
    p_branch: ctx.branch.id,
    p_code: input.code,
    p_bill_minor: Math.round(input.billRupees * 100),
  });
  if (error) {
    l.warn("claim_check_in rejected", { error });
    if (error.hint === "code_not_found") return fail("This code was already used or doesn't exist.");
    if (error.hint === "code_expired") return fail("This code has expired. Ask the guest for a new one.");
    if (error.hint === "no_program") return fail("Set up your loyalty card first.");
    return fail("Couldn't record the visit. Please try again.");
  }
  const result = data as unknown as StampResult;
  done({ result: result.result, rewardUnlocked: !!result.reward_unlocked });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(result);
}

export async function redeemReward(slug: string, rewardId: string): Promise<ActionResult<{ title: string }>> {
  const { ctx, l, supabase } = await context(slug, "redeem");
  const { data, error } = await supabase.rpc("redeem_reward", { p_reward: rewardId, p_branch: ctx.branch.id });
  if (error) {
    l.warn("redeem_reward rejected", { rewardId, error });
    if (error.hint === "reward_expired") return fail("This reward has expired.");
    if (error.hint === "reward_not_available") return fail("This reward was already redeemed.");
    return fail("Couldn't redeem the reward.");
  }
  l.info("reward redeemed", { rewardId });
  revalidatePath(`/app/${slug}`, "layout");
  return ok({ title: (data as { title: string }).title });
}
