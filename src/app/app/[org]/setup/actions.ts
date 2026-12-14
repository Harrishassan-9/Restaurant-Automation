"use server";

import { revalidatePath } from "next/cache";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { programSchema, type ProgramInput } from "@/lib/validation/loyalty";

const log = createLogger("loyalty.program");

export async function saveProgram(slug: string, input: ProgramInput): Promise<ActionResult<{ programId: string }>> {
  const reqLog = log.child({ requestId: await getRequestId(), slug });
  const ctx = await requireRestaurant(slug);
  if (!ctx.can.manageProgram) return fail("Only the owner can change the loyalty card.");

  const parsed = programSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const p = parsed.data;

  const done = reqLog.time("save_loyalty_program", { orgId: ctx.restaurant.organization_id, ...p });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_loyalty_program", {
    p_org: ctx.restaurant.organization_id,
    p_visits_required: p.visitsRequired,
    p_window_days: p.windowDays,
    p_min_spend_minor: p.minSpendRupees * 100,
    p_reward_title: p.rewardTitle,
    p_reward_description: p.rewardDescription ?? "",
    p_reward_validity_days: p.rewardValidityDays,
  });
  if (error) {
    reqLog.error("save_loyalty_program failed", { error });
    return fail("We couldn't save your loyalty card. Please try again.");
  }
  done({ programId: data });

  revalidatePath(`/app/${slug}`, "layout");
  return ok({ programId: data });
}
