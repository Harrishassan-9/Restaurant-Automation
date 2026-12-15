"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { provinceForCity } from "@/lib/validation/auth";
import { branchSchema, type BranchInput } from "@/lib/validation/branch";

const baseLog = createLogger("branches.actions");

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const log = baseLog.child({ action, slug, userId: ctx.user.id, requestId: await getRequestId() });
  return { ctx, log, supabase: await createClient() };
}

function mapError(hint: string | undefined) {
  if (hint === "branch_limit") return fail("Your plan includes one branch. Go live on Pro to add more.", { code: "branch_limit" });
  if (hint === "last_branch") return fail("Keep at least one branch open.");
  return fail("Couldn't save the branch. Please try again.");
}

export async function createBranch(slug: string, input: BranchInput): Promise<ActionResult<{ id: string }>> {
  const { ctx, log, supabase } = await context(slug, "create");
  if (!ctx.can.manageBranches) return fail("Only the owner can add branches.");
  const parsed = branchSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const b = parsed.data;

  const { data, error } = await supabase.rpc("create_branch", {
    p_org: ctx.restaurant.organization_id,
    p_name: b.name,
    p_address: b.address,
    p_city: b.city,
    p_province: provinceForCity(b.city)!,
    p_google_maps_url: b.googleMapsUrl,
  });
  if (error) {
    log.warn("create_branch rejected", { error });
    return mapError(error.hint);
  }
  if (b.googleReviewUrl) await supabase.from("branches").update({ google_review_url: b.googleReviewUrl }).eq("id", data);
  log.info("branch created", { branchId: data });
  revalidatePath(`/app/${slug}`, "layout");
  return ok({ id: data });
}

export async function updateBranch(slug: string, branchId: string, input: BranchInput & { isActive: boolean }): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "update");
  if (!ctx.can.manageBranches) return fail("Only the owner can edit branches.");
  const parsed = branchSchema.extend({ isActive: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const b = parsed.data;

  const { error } = await supabase.rpc("update_branch", {
    p_branch: branchId,
    p_name: b.name,
    p_address: b.address,
    p_city: b.city,
    p_province: provinceForCity(b.city)!,
    p_google_maps_url: b.googleMapsUrl,
    p_is_active: b.isActive,
  });
  if (error) {
    log.warn("update_branch rejected", { branchId, error });
    return mapError(error.hint);
  }
  // Only when the form sent it (the setup wizard's address step doesn't).
  if (b.googleReviewUrl !== undefined) {
    const { error: reviewError } = await supabase.from("branches").update({ google_review_url: b.googleReviewUrl || null }).eq("id", branchId);
    if (reviewError) log.warn("review link not saved", { branchId, error: reviewError });
  }
  log.info("branch updated", { branchId, isActive: b.isActive });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}
