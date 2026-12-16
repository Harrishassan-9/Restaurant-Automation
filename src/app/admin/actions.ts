"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { stripe, syncInvoice } from "@/lib/billing/stripe";
import { sendEmail } from "@/lib/email/send";
import { adminAccessEmail, invoiceReminderEmail } from "@/lib/email/templates";
import { publicEnv } from "@/lib/env";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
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
  // The sidebar count and Needs you change too.
  revalidatePath("/admin", "layout");
  return ok(null);
}

/** Puts a resolved message back in the open inbox (e.g. the sender wrote back). */
export async function reopenMessage(id: string): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  if (!uuid.safeParse(id).success) return fail("Invalid message");
  const { error } = await createAdminClient().from("contact_messages").update({ status: "open", resolved_at: null, resolved_by: null }).eq("id", id);
  if (error) {
    log.error("could not reopen message", { id, error });
    return fail("Couldn't reopen the message.");
  }
  await audit(null, admin.id, "admin.message.reopened", { id });
  revalidatePath("/admin", "layout");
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
export async function inviteAdmin(input: { email: string; fullName: string }): Promise<ActionResult<AdminInviteSent>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "invite_admin", adminId: admin.id, requestId: await getRequestId() });
  const parsed = z
    .object({ email: emailSchema, fullName: z.string().trim().min(2, "Enter their full name").max(120) })
    .safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const { email, fullName } = parsed.data;

  const db = createAdminClient();
  try {
    const { data: profile, error: profileError } = await db.from("profiles").select("id, full_name").eq("email", email).maybeSingle();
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
    // Never overwrite a name the person set themselves.
    if (!profile?.full_name) {
      const { error: nameError } = await db.from("profiles").update({ full_name: fullName }).eq("id", userId);
      if (nameError) l.warn("could not set admin name", { userId, error: nameError });
    }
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

/** The admin's own display name (sidebar, greeting, audit trail). */
export async function updateAdminProfile(input: { fullName: string }): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const parsed = z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(120) }).safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  // The signed-in client, so RLS and the column grants still apply to this write.
  const { error } = await (await createClient()).from("profiles").update({ full_name: parsed.data.fullName }).eq("id", admin.id);
  if (error) {
    log.error("admin profile update failed", { adminId: admin.id, error, requestId: await getRequestId() });
    return fail("Couldn't save your name.");
  }
  log.info("admin profile updated", { adminId: admin.id });
  revalidatePath("/admin", "layout");
  return ok(null);
}

// -----------------------------------------------------------------------------
// Invoices
// -----------------------------------------------------------------------------

/** Demo invoices written by the seed scripts never existed in Stripe. */
const isSeedInvoice = (id: string) => id.startsWith("in_seed_");
const invoiceId = z.string().regex(/^in_[A-Za-z0-9_-]+$/);

async function loadInvoice(id: string) {
  const { data, error } = await createAdminClient()
    .from("invoices")
    .select("id, organization_id, number, status, amount_due_minor, currency, hosted_invoice_url, organizations(name)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Records a payment made outside Stripe (bank transfer, cash). Real invoices are
 * marked paid in Stripe so both sides agree; seeded demo invoices only locally.
 */
export async function markInvoicePaid(id: string): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "mark_invoice_paid", invoiceId: id, adminId: admin.id, requestId: await getRequestId() });
  if (!invoiceId.safeParse(id).success) return fail("Invalid invoice");

  try {
    const invoice = await loadInvoice(id);
    if (!invoice) return fail("Invoice not found.");
    if (invoice.status !== "open") return fail("Only open invoices can be marked as paid.");

    if (isSeedInvoice(id)) {
      const { error } = await createAdminClient()
        .from("invoices")
        .update({ status: "paid", amount_paid_minor: invoice.amount_due_minor, paid_at: new Date().toISOString() })
        .eq("id", id);
      if (error) throw error;
    } else {
      const done = l.time("stripe.invoices.pay");
      const paid = await stripe().invoices.pay(id, { paid_out_of_band: true });
      done();
      await syncInvoice(paid, invoice.organization_id, "admin.mark_paid");
    }
    await audit(invoice.organization_id, admin.id, "admin.invoice.marked_paid", { invoice: id });
    l.info("invoice marked paid");
    revalidatePath("/admin", "layout");
    return ok(null);
  } catch (err) {
    l.error("could not mark invoice paid", { error: err });
    return fail("Couldn't mark this invoice as paid.");
  }
}

/** Emails the restaurant owner a reminder with the Stripe payment link. */
export async function sendInvoiceReminder(id: string): Promise<ActionResult<{ emailed: boolean }>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "invoice_reminder", invoiceId: id, adminId: admin.id, requestId: await getRequestId() });
  if (!invoiceId.safeParse(id).success) return fail("Invalid invoice");

  try {
    const invoice = await loadInvoice(id);
    if (!invoice) return fail("Invoice not found.");
    if (invoice.status !== "open") return fail("This invoice is already settled.");

    const db = createAdminClient();
    const { data: owner, error } = await db
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", invoice.organization_id)
      .eq("role", "owner")
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    const { data: profile } = owner ? await db.from("profiles").select("email").eq("id", owner.user_id).maybeSingle() : { data: null };
    const to = profile?.email;
    if (!to) return fail("This restaurant has no owner email.");

    const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: invoice.currency.toUpperCase() }).format(invoice.amount_due_minor / 100);
    const { delivered } = await sendEmail(
      invoiceReminderEmail({
        to,
        restaurantName: (invoice.organizations as { name: string } | null)?.name ?? "your restaurant",
        number: invoice.number ?? invoice.id,
        amount,
        url: invoice.hosted_invoice_url,
        appUrl: publicEnv().NEXT_PUBLIC_APP_URL,
      }),
    );
    await audit(invoice.organization_id, admin.id, "admin.invoice.reminder_sent", { invoice: id, emailed: delivered });
    l.info("invoice reminder", { emailed: delivered });
    return ok({ emailed: delivered });
  } catch (err) {
    l.error("could not send invoice reminder", { error: err });
    return fail("Couldn't send the reminder.");
  }
}
