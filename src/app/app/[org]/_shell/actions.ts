"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { activeBranchCookie, requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { SUPPORT_TOPICS } from "@/lib/validation/support";

const log = createLogger("shell.branch");

/** Switches the branch the stamp screen and QR poster work with. */
export async function setActiveBranch(slug: string, branchId: string): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  // Only branches this user can access (scoped roles have exactly one).
  if (!ctx.branches.some((b) => b.id === branchId)) return fail("You don't have access to that branch.");

  (await cookies()).set(activeBranchCookie(ctx.restaurant.organization_id), branchId, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 365,
  });
  log.info("active branch changed", { slug, branchId, userId: ctx.user.id, requestId: await getRequestId() });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}

const SUPPORT_PER_HOUR = 5;

/**
 * "Contact support" from inside the app: lands in the admin Messages inbox
 * with the restaurant, name and email already attached.
 */
export async function contactSupport(slug: string, input: { topic: string; message: string }): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  const l = log.child({ action: "contact_support", orgId: ctx.restaurant.organization_id, requestId: await getRequestId() });
  const parsed = z
    .object({
      topic: z.enum(SUPPORT_TOPICS, "Pick a topic"),
      message: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(4000),
    })
    .safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const db = createAdminClient();
  const { count } = await db
    .from("contact_messages")
    .select("id", { count: "exact", head: true })
    .eq("email", ctx.user.email)
    .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
  if ((count ?? 0) >= SUPPORT_PER_HOUR) {
    l.warn("support rate limited");
    return fail("You've sent several messages in the last hour. We'll reply soon.");
  }

  const { data: profile } = await db.from("profiles").select("full_name, phone").eq("id", ctx.user.id).maybeSingle();
  const { error } = await db.from("contact_messages").insert({
    kind: "support",
    name: profile?.full_name ?? ctx.user.email,
    email: ctx.user.email,
    phone: profile?.phone ?? null,
    restaurant: ctx.restaurant.name,
    topic: parsed.data.topic,
    message: parsed.data.message,
  });
  if (error) {
    l.error("could not save support message", { error });
    return fail("We couldn't send your message. Please try again.");
  }
  l.info("support message sent", { topic: parsed.data.topic });
  return ok(null);
}
