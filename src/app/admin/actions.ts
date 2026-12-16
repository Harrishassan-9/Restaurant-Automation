"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { sendEmail } from "@/lib/email/send";
import { adminAccessEmail } from "@/lib/email/templates";
import { publicEnv } from "@/lib/env";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { emailSchema } from "@/lib/validation/auth";
import type { Json } from "@/types/database";

const log = createLogger("admin.actions");
const uuid = z.uuid();

async function audit(orgId: string | null, actorId: string, action: string, newValues: Record<string, Json>) {
  await createAdminClient().from("audit_logs").insert({
    organization_id: orgId,
    actor_user_id: actorId,
    actor_type: "platform_admin",
    action,
    entity_type: orgId ? "organization" : "contact_message",
    entity_id: orgId ?? (typeof newValues.id === "string" ? newValues.id : null),
    new_values: newValues,
  });
}

/** Comp or revoke Pro without Stripe (pilots, support). Stripe-managed subscriptions should be changed in Stripe. */
export async function setRestaurantPlan(orgId: string, plan: "pro" | "starter"): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "set_plan", orgId, plan, adminId: admin.id, requestId: await getRequestId() });
  if (!uuid.safeParse(orgId).success) return fail("Invalid restaurant");

  const { error } = await createAdminClient()
    .from("subscriptions")
    .update({ plan, status: plan === "pro" ? "active" : "canceled" })
    .eq("organization_id", orgId);
  if (error) {
    l.error("could not change plan", { error });
    return fail("Couldn't change the plan.");
  }
  await audit(orgId, admin.id, plan === "pro" ? "admin.plan.granted" : "admin.plan.revoked", { plan });
  l.info("plan changed by admin");
  revalidatePath("/admin", "layout");
  return ok(null);
}

export async function setRestaurantStatus(orgId: string, status: "active" | "suspended"): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "set_status", orgId, status, adminId: admin.id, requestId: await getRequestId() });
  if (!uuid.safeParse(orgId).success) return fail("Invalid restaurant");

  const { error } = await createAdminClient().from("organizations").update({ status }).eq("id", orgId);
  if (error) {
    l.error("could not change status", { error });
    return fail("Couldn't change the status.");
  }
  await audit(orgId, admin.id, status === "suspended" ? "admin.restaurant.suspended" : "admin.restaurant.reactivated", { status });
  l.info("status changed by admin");
  revalidatePath("/admin", "layout");
  return ok(null);
}

export async function resolveMessage(id: string): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  if (!uuid.safeParse(id).success) return fail("Invalid message");
  const { error } = await createAdminClient()
    .from("contact_messages")
    .update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: admin.id })
    .eq("id", id);
  if (error) {
    log.error("could not resolve message", { id, error });
    return fail("Couldn't update the message.");
  }
  await audit(null, admin.id, "admin.message.resolved", { id });
  revalidatePath("/admin/messages");
  return ok(null);
}

async function auditUser(actorId: string, action: string, userId: string, values: Record<string, Json>) {
  await createAdminClient().from("audit_logs").insert({
    organization_id: null,
    actor_user_id: actorId,
    actor_type: "platform_admin",
    action,
    entity_type: "user",
    entity_id: userId,
    new_values: values,
  });
}

/** Grant or revoke access to this console. You can't remove your own access. */
export async function setPlatformAdmin(userId: string, grant: boolean): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "set_platform_admin", userId, grant, adminId: admin.id, requestId: await getRequestId() });
  if (!uuid.safeParse(userId).success) return fail("Invalid user");
  if (userId === admin.id && !grant) return fail("You can't remove your own admin access.");

  const db = createAdminClient();
  const { error } = grant
    ? await db.from("platform_admins").upsert({ user_id: userId, note: `granted by ${admin.email}` })
    : await db.from("platform_admins").delete().eq("user_id", userId);
  if (error) {
    l.error("could not change admin access", { error });
    return fail("Couldn't change admin access.");
  }
  await auditUser(admin.id, grant ? "admin.access.granted" : "admin.access.revoked", userId, { grant });
  l.info("admin access changed");
  revalidatePath("/admin/users");
  return ok(null);
}

export interface AdminInviteSent {
  url: string;
  emailed: boolean;
}

/**
 * The only way to add a platform admin from the app: an existing admin adds an
 * email here. There is no self-service request; everyone else gets a 404 on /admin.
 * Creates the account if the person has never signed in, so they can sign in at once.
 */
export async function inviteAdmin(input: { email: string }): Promise<ActionResult<AdminInviteSent>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "invite_admin", adminId: admin.id, requestId: await getRequestId() });
  const parsed = z.object({ email: emailSchema }).safeParse(input);
  if (!parsed.success) return fail("Enter a valid email address.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const { email } = parsed.data;

  const db = createAdminClient();
  try {
    const { data: profile, error: profileError } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
    if (profileError) throw profileError;

    let userId = profile?.id;
    if (!userId) {
      const done = l.time("auth.admin.createUser", { email });
      // The profile row is created by the auth.users trigger.
      const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true });
      if (error) throw error;
      userId = data.user.id;
      done({ userId });
    } else {
      const { data: existing, error } = await db.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
      if (error) throw error;
      if (existing) return fail(`${email} is already a platform admin.`, { code: "already_admin" });
    }

    const { error: grantError } = await db.from("platform_admins").upsert({ user_id: userId, note: `invited by ${admin.email}` });
    if (grantError) throw grantError;
    await auditUser(admin.id, "admin.access.invited", userId, { email });

    const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
    const url = new URL("/login?next=%2Fadmin", appUrl).toString();
    const { data: me } = await db.from("profiles").select("full_name").eq("id", admin.id).maybeSingle();
    const { delivered } = await sendEmail(adminAccessEmail({ to: email, inviterName: me?.full_name ?? null, url, appUrl }));

    l.info("admin invited", { email, userId, emailed: delivered });
    revalidatePath("/admin/users");
    return ok({ url, emailed: delivered });
  } catch (err) {
    l.error("could not invite admin", { email, error: err });
    return fail("Couldn't add this admin. Please try again.");
  }
}

/** Blocks (or restores) sign-in for a restaurant user. Their data is untouched. */
export async function setUserSuspended(userId: string, suspended: boolean): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "set_user_suspended", userId, suspended, adminId: admin.id, requestId: await getRequestId() });
  if (!uuid.safeParse(userId).success) return fail("Invalid user");
  if (userId === admin.id) return fail("You can't suspend your own account.");

  const done = l.time("auth.admin.updateUserById");
  // ~100 years is Supabase's way to say "until lifted".
  const { error } = await createAdminClient().auth.admin.updateUserById(userId, { ban_duration: suspended ? "876000h" : "none" });
  if (error) {
    l.error("could not change sign-in access", { error });
    return fail("Couldn't update the user.");
  }
  done();
  await auditUser(admin.id, suspended ? "admin.user.suspended" : "admin.user.restored", userId, { suspended });
  revalidatePath("/admin/users");
  return ok(null);
}
