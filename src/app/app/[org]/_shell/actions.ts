"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { activeBranchCookie, requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";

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
