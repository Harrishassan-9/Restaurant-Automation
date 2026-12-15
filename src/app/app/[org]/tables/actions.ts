"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";

const baseLog = createLogger("tables.actions");
const label = z.string().trim().min(1, "Give the table a name").max(20, "Keep it under 20 characters").regex(/^[\p{L}\p{N} ._#-]+$/u, "Letters, numbers, spaces and - . # only");

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const log = baseLog.child({ action, slug, userId: ctx.user.id, requestId: await getRequestId() });
  const allowed = ctx.restaurant.role !== "staff";
  return { ctx, log, allowed, supabase: await createClient() };
}

/** Adds one table ("Patio 2") or a numbered range ("1"–"12"). Existing labels are skipped. */
export async function addTables(
  slug: string,
  input: { branchId: string; label?: string; from?: number; to?: number },
): Promise<ActionResult<{ added: number; skipped: number }>> {
  const { ctx, log, allowed, supabase } = await context(slug, "add");
  if (!allowed) return fail("Only owners and managers can manage tables.");
  if (!ctx.branches.some((b) => b.id === input.branchId)) return fail("You don't have access to that branch.");

  let labels: string[];
  if (input.label !== undefined) {
    const parsed = label.safeParse(input.label);
    if (!parsed.success) return fail(parsed.error.issues[0]!.message, { fieldErrors: { label: parsed.error.issues[0]!.message } });
    labels = [parsed.data];
  } else {
    const range = z.object({ from: z.number().int().min(1).max(500), to: z.number().int().min(1).max(500) }).safeParse(input);
    if (!range.success || range.data.to < range.data.from) return fail("Enter a range like 1 to 12.", { fieldErrors: { to: "Use a range like 1 to 12" } });
    if (range.data.to - range.data.from >= 100) return fail("Add at most 100 tables at a time.", { fieldErrors: { to: "At most 100 at once" } });
    labels = Array.from({ length: range.data.to - range.data.from + 1 }, (_, i) => String(range.data.from + i));
  }

  const { data: existing } = await supabase.from("restaurant_tables").select("label").eq("branch_id", input.branchId);
  const taken = new Set((existing ?? []).map((t) => t.label.toLowerCase()));
  const fresh = labels.filter((l) => !taken.has(l.toLowerCase()));
  if (fresh.length) {
    const { error } = await supabase
      .from("restaurant_tables")
      .insert(fresh.map((l) => ({ organization_id: ctx.restaurant.organization_id, branch_id: input.branchId, label: l })));
    if (error) {
      log.error("could not add tables", { error, count: fresh.length });
      return fail("Couldn't add the tables. Please try again.");
    }
  }
  log.info("tables added", { branchId: input.branchId, added: fresh.length, skipped: labels.length - fresh.length });
  revalidatePath(`/app/${slug}/tables`);
  return ok({ added: fresh.length, skipped: labels.length - fresh.length });
}

export async function updateTable(slug: string, tableId: string, input: { label: string; isActive: boolean }): Promise<ActionResult<null>> {
  const { ctx, log, allowed, supabase } = await context(slug, "update");
  if (!allowed) return fail("Only owners and managers can manage tables.");
  const parsed = z.object({ label, isActive: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("Please check the name.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const { error } = await supabase
    .from("restaurant_tables")
    .update({ label: parsed.data.label, is_active: parsed.data.isActive })
    .eq("id", tableId)
    .eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.warn("table update failed", { tableId, error });
    return fail(error.code === "23505" ? "Another table at this branch already has that name." : "Couldn't save the table.", error.code === "23505" ? { fieldErrors: { label: "Name already used" } } : {});
  }
  revalidatePath(`/app/${slug}/tables`);
  return ok(null);
}

export async function deleteTable(slug: string, tableId: string): Promise<ActionResult<null>> {
  const { ctx, log, allowed, supabase } = await context(slug, "delete");
  if (!allowed) return fail("Only owners and managers can manage tables.");
  // Past orders keep their history (table_id is set to null).
  const { error } = await supabase.from("restaurant_tables").delete().eq("id", tableId).eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.error("table delete failed", { tableId, error });
    return fail("Couldn't delete the table.");
  }
  log.info("table deleted", { tableId });
  revalidatePath(`/app/${slug}/tables`);
  return ok(null);
}
