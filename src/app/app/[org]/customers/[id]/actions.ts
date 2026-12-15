"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";

const baseLog = createLogger("customers.detail");

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const log = baseLog.child({ action, slug, userId: ctx.user.id, requestId: await getRequestId() });
  return { ctx, log, supabase: await createClient() };
}

export async function voidVisit(slug: string, input: { visitId: string; customerId: string; reason: string }): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "void");
  if (!ctx.can.voidVisits) return fail("Only managers can void visits.");
  const parsed = z
    .object({ visitId: z.uuid(), reason: z.string().trim().min(3, "Say briefly why, e.g. wrong guest").max(200, "Keep it under 200 characters") })
    .safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const { error } = await supabase.rpc("void_visit", { p_visit: parsed.data.visitId, p_reason: parsed.data.reason });
  if (error) {
    log.warn("void_visit rejected", { visitId: parsed.data.visitId, error });
    if (error.hint === "stamp_consumed") return fail("This stamp already unlocked a reward, so it can't be voided.");
    if (error.code === "42501") return fail("You can only void visits at your branch.");
    return fail("Couldn't void the visit. Please try again.");
  }
  log.info("visit voided", { visitId: parsed.data.visitId });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}

export async function renameCustomer(slug: string, input: { customerId: string; displayName: string }): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "rename");
  if (!ctx.can.voidVisits) return fail("Only owners and managers can edit guests.");
  const parsed = z
    .object({ customerId: z.uuid(), displayName: z.string().trim().max(80, "Keep it under 80 characters") })
    .safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const { error } = await supabase
    .from("customers")
    .update({ display_name: parsed.data.displayName || null })
    .eq("id", parsed.data.customerId)
    .eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.error("rename failed", { customerId: parsed.data.customerId, error });
    return fail("Couldn't save the name.");
  }
  log.info("customer renamed", { customerId: parsed.data.customerId });
  revalidatePath(`/app/${slug}/customers`, "layout");
  return ok(null);
}
