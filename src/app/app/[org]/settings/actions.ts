"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { normalizePkMobile } from "@/lib/phone";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { restaurantDetailsSchema } from "@/lib/validation/auth";

const log = createLogger("settings");

const phoneField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null;
    const e164 = normalizePkMobile(v);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Enter a Pakistani mobile number, e.g. 0300 1234567" });
      return z.NEVER;
    }
    return e164;
  });

export async function updateProfile(slug: string, input: { fullName: string; phone: string }): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  const parsed = z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(120), phone: phoneField }).safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName, phone: parsed.data.phone }).eq("id", ctx.user.id);
  if (error) {
    log.error("profile update failed", { userId: ctx.user.id, error, requestId: await getRequestId() });
    return fail("Couldn't save your profile.");
  }
  log.info("profile updated", { userId: ctx.user.id });
  revalidatePath(`/app/${slug}/settings`);
  return ok(null);
}

export async function updateRestaurant(slug: string, input: { restaurantName: string; city: string; phone: string }): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return fail("Only the owner can change restaurant details.");
  const parsed = restaurantDetailsSchema.extend({ phone: phoneField }).safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({ name: parsed.data.restaurantName, city: parsed.data.city, phone: parsed.data.phone })
    .eq("id", ctx.restaurant.organization_id);
  if (error) {
    log.error("restaurant update failed", { orgId: ctx.restaurant.organization_id, error, requestId: await getRequestId() });
    return fail("Couldn't save restaurant details.");
  }
  log.info("restaurant updated", { orgId: ctx.restaurant.organization_id });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}
