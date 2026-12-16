"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getGuestCard, type GuestCard } from "@/lib/guest/card";
import { getGuestOrders, getGuestVisits, isRefCode, isTableCode, type GuestOrder, type GuestVisit } from "@/lib/guest/ordering";
import { GuestOtpError, sendGuestCode, verifyGuestCode } from "@/lib/guest/phone-otp";
import { endGuestSession, getGuestDinerId, startGuestSession } from "@/lib/guest/session";
import { createLogger } from "@/lib/logger";
import { normalizePhone } from "@/lib/phone";
import { getClientIp, getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("guest.actions");

const branchCode = z.string().regex(/^[a-z0-9]{6,20}$/);
const guestName = z
  .string()
  .trim()
  .max(40, "Keep your name under 40 characters")
  .regex(/^[\p{L}\p{M} .'-]*$/u, "Letters only, please");

async function reqLog(action: string, branch: string) {
  return log.child({ action, branch, requestId: await getRequestId() });
}

/** Step 1: send a code to the guest's phone. */
export async function requestGuestCode(input: { branch: string; phone: string }): Promise<ActionResult<{ phone: string; codeLength: number; devCode?: string }>> {
  const l = await reqLog("request_code", input.branch);
  if (!branchCode.safeParse(input.branch).success) return fail("This QR code isn't valid.");
  const phone = normalizePhone(input.phone);
  if (!phone) return fail("Enter a valid mobile number, e.g. 0300 1234567", { fieldErrors: { phone: "Invalid number" } });

  try {
    const sent = await sendGuestCode(phone, await getClientIp());
    l.info("guest code sent", { phone });
    return ok({ phone, ...sent });
  } catch (err) {
    if (err instanceof GuestOtpError) return fail(err.message, { code: err.code });
    l.error("could not send guest code", { phone, error: err });
    return fail("We couldn't send your code. Please try again.");
  }
}

/**
 * "I'm a regular": the number must already be on this restaurant's card. On the phone that
 * confirmed it before (remembered-device cookie for that same number) they're in at once with
 * a fresh check-in code; on any other phone the 4-digit code is sent once, as for new guests.
 */
export async function signInRegular(input: {
  branch: string;
  phone: string;
}): Promise<ActionResult<{ kind: "in"; card: GuestCard } | { kind: "code"; phone: string; codeLength: number; devCode?: string }>> {
  const l = await reqLog("sign_in_regular", input.branch);
  if (!branchCode.safeParse(input.branch).success) return fail("This QR code isn't valid.");
  const phone = normalizePhone(input.phone);
  if (!phone) return fail("Enter a valid mobile number, e.g. 0300 1234567", { fieldErrors: { phone: "Invalid number" } });

  try {
    const admin = createAdminClient();
    const { data: branch } = await admin.from("branches").select("organization_id").eq("public_code", input.branch).eq("is_active", true).maybeSingle();
    if (!branch) return fail("This QR code isn't valid.");
    const { data: diner } = await admin.from("diners").select("id").eq("phone_e164", phone).maybeSingle();
    const { data: member } = diner
      ? await admin.from("customers").select("id").eq("organization_id", branch.organization_id).eq("diner_id", diner.id).maybeSingle()
      : { data: null };
    if (!diner || !member) {
      l.info("regular sign-in: number not on this card", { phone });
      return fail("We don't have this number.", { code: "unknown_number" });
    }

    if ((await getGuestDinerId()) === diner.id) {
      const checkIn = await checkInFor(input.branch, diner.id, l, undefined, true);
      l.info("regular signed in on their own phone", { dinerId: diner.id, limitReached: checkIn.limitReached });
      return ok({ kind: "in" as const, card: (await getGuestCard(input.branch, diner.id))! });
    }

    const sent = await sendGuestCode(phone, await getClientIp());
    l.info("regular on a new phone: code sent", { phone });
    return ok({ kind: "code" as const, phone, ...sent });
  } catch (err) {
    if (err instanceof GuestOtpError) return fail(err.message, { code: err.code });
    l.error("regular sign-in failed", { phone, error: err });
    return fail("Something went wrong. Please try again.");
  }
}

/** Step 2: verify, remember the device, join the restaurant and get a check-in code. */
export async function verifyGuest(input: {
  branch: string;
  phone: string;
  code: string;
  marketingOptIn: boolean;
  ref?: string;
  /** New guests can tell us their name so staff can greet them. */
  name?: string;
}): Promise<ActionResult<{ card: GuestCard; limitReached?: boolean }>> {
  const l = await reqLog("verify", input.branch);
  const phone = normalizePhone(input.phone);
  if (!phone || !/^\d{4}$/.test(input.code) || !branchCode.safeParse(input.branch).success) {
    return fail("Enter the 4-digit code.");
  }
  const name = guestName.safeParse(input.name ?? "");
  if (!name.success) return fail(name.error.issues[0]!.message, { fieldErrors: { name: name.error.issues[0]!.message } });

  try {
    await verifyGuestCode(phone, input.code);
  } catch (err) {
    if (err instanceof GuestOtpError) return fail(err.message, { code: err.code });
    l.error("verify failed", { phone, error: err });
    return fail("Something went wrong. Please try again.");
  }

  try {
    const admin = createAdminClient();
    const { data: diner, error } = await admin
      .from("diners")
      .upsert({ phone_e164: phone, last_verified_at: new Date().toISOString() }, { onConflict: "phone_e164" })
      .select("id")
      .single();
    if (error) throw error;

    await startGuestSession(diner.id, (await headers()).get("user-agent"));

    const checkIn = await checkInFor(input.branch, diner.id, l, input.ref, true);
    if (checkIn.limitReached) {
      return ok({ card: (await getGuestCard(input.branch, diner.id))!, limitReached: true });
    }

    // PRD CI-03: consent captured separately, unticked by default.
    if (input.marketingOptIn && checkIn.customerId) {
      await admin
        .from("customers")
        .update({ marketing_opt_in: true, marketing_opt_in_at: new Date().toISOString(), marketing_opt_out_at: null })
        .eq("id", checkIn.customerId);
    }

    // Only fills a blank name: staff may already have corrected it at the till.
    if (name.data && checkIn.customerId) {
      await admin.from("customers").update({ display_name: name.data }).eq("id", checkIn.customerId).is("display_name", null);
    }

    l.info("guest verified and checked in", { dinerId: diner.id, named: !!name.data });
    return ok({ card: (await getGuestCard(input.branch, diner.id))! });
  } catch (err) {
    l.error("guest join failed", { phone, error: err });
    return fail("We couldn't add you to this card. Please try again.");
  }
}

/** Returning guest (remembered device): get today's check-in code. */
export async function checkInAgain(input: { branch: string; ref?: string }): Promise<ActionResult<{ card: GuestCard; limitReached?: boolean }>> {
  const l = await reqLog("check_in", input.branch);
  const dinerId = await getGuestDinerId();
  if (!dinerId) return fail("Please verify your number again.", { code: "signed_out" });
  try {
    const { limitReached } = await checkInFor(input.branch, dinerId, l, input.ref);
    return ok({ card: (await getGuestCard(input.branch, dinerId))!, limitReached });
  } catch (err) {
    l.error("check-in failed", { dinerId, error: err });
    return fail("We couldn't create a code. Please try again.");
  }
}

/** Polled by the guest page while a code is waiting for the cashier. */
export async function refreshGuestCard(input: { branch: string }): Promise<ActionResult<GuestCard | null>> {
  if (!branchCode.safeParse(input.branch).success) return fail("Invalid branch");
  const dinerId = await getGuestDinerId();
  try {
    return ok(await getGuestCard(input.branch, dinerId));
  } catch {
    return fail("Could not refresh.");
  }
}

export async function guestSignOut() {
  await endGuestSession();
}

/** `fresh`: the guest just confirmed their number, so they get a new check-in code (0023). */
async function checkInFor(branch: string, dinerId: string, l: ReturnType<typeof log.child>, ref?: string, fresh = false) {
  const { data, error } = await createAdminClient().rpc("guest_check_in", {
    p_branch_code: branch,
    p_diner: dinerId,
    p_ref: isRefCode(ref) ? ref : undefined,
    p_fresh: fresh,
  });
  if (error) throw error;
  const result = data as { error?: string; customer_id?: string; check_in?: { code: string } };
  if (result.error === "member_limit_reached") {
    l.warn("restaurant member limit reached", { dinerId });
    return { limitReached: true as const, customerId: null };
  }
  l.debug("check-in issued", { dinerId, customerId: result.customer_id });
  return { limitReached: false as const, customerId: result.customer_id ?? null };
}

// -----------------------------------------------------------------------------
// Ordering from the table
// -----------------------------------------------------------------------------

const orderSchema = z.object({
  branch: branchCode,
  table: z.string().refine(isTableCode),
  note: z.string().trim().max(300).optional(),
  items: z
    .array(z.object({ id: z.uuid(), qty: z.number().int().min(1).max(20) }))
    .min(1)
    .max(30),
});

/** Prices, availability and limits are enforced by guest_place_order, never trusted from here. */
export async function placeOrder(input: z.input<typeof orderSchema>): Promise<ActionResult<{ number: number; orders: GuestOrder[] }>> {
  const l = await reqLog("place_order", input.branch);
  const parsed = orderSchema.safeParse(input);
  if (!parsed.success) return fail("Please check your order.");
  const dinerId = await getGuestDinerId();
  if (!dinerId) return fail("Please verify your number first.", { code: "signed_out" });

  const { data, error } = await createAdminClient().rpc("guest_place_order", {
    p_branch_code: parsed.data.branch,
    p_table_code: parsed.data.table,
    p_diner: dinerId,
    p_items: parsed.data.items,
    p_note: parsed.data.note || undefined,
  });
  if (error) {
    l.warn("order rejected", { dinerId, error });
    if (error.hint === "item_unavailable") return fail("Something in your order is no longer available. Please check the menu again.", { code: "item_unavailable" });
    if (error.hint === "ordering_disabled") return fail("Ordering from the table is off right now. Please order with the staff.");
    if (error.hint === "table_not_found") return fail("This table's QR isn't active. Please ask the staff.");
    if (error.hint === "rate_limited") return fail("You've placed several orders just now. Please ask the staff if you need more.");
    return fail("We couldn't send your order. Please try again.");
  }
  const placed = data as { id: string; number: number; total_minor: number };
  l.info("order placed", { dinerId, orderId: placed.id, number: placed.number, totalMinor: placed.total_minor });
  return ok({ number: placed.number, orders: await getGuestOrders(parsed.data.branch, dinerId, parsed.data.table) });
}

/** Re-read after the cashier stamps a bill, so "My orders" shows it straight away. */
export async function refreshVisits(input: { branch: string }): Promise<ActionResult<GuestVisit[]>> {
  if (!branchCode.safeParse(input.branch).success) return fail("Invalid branch");
  return ok(await getGuestVisits(input.branch, await getGuestDinerId()));
}

/** Polled while the guest has an open order; at a table, only that table's sitting. */
export async function refreshOrders(input: { branch: string; table?: string | null }): Promise<ActionResult<GuestOrder[]>> {
  if (!branchCode.safeParse(input.branch).success) return fail("Invalid branch");
  if (input.table != null && !isTableCode(input.table)) return fail("Invalid table");
  return ok(await getGuestOrders(input.branch, await getGuestDinerId(), input.table));
}

// -----------------------------------------------------------------------------
// Birthday and feedback
// -----------------------------------------------------------------------------

export async function saveBirthday(input: { branch: string; month: number; day: number }): Promise<ActionResult<{ card: GuestCard; rewardIssued: boolean }>> {
  const l = await reqLog("birthday", input.branch);
  const parsed = z.object({ branch: branchCode, month: z.number().int().min(1).max(12), day: z.number().int().min(1).max(31) }).safeParse(input);
  if (!parsed.success) return fail("Please choose a valid date.");
  const dinerId = await getGuestDinerId();
  if (!dinerId) return fail("Please verify your number again.", { code: "signed_out" });

  const { data, error } = await createAdminClient().rpc("guest_set_birthday", {
    p_branch_code: parsed.data.branch,
    p_diner: dinerId,
    p_month: parsed.data.month,
    p_day: parsed.data.day,
  });
  if (error) {
    l.warn("birthday rejected", { dinerId, error });
    if (error.hint === "birthday_locked") return fail("Your birthday is already saved.", { code: "birthday_locked" });
    if (error.hint === "invalid_date") return fail("Please choose a valid date.");
    return fail("We couldn't save your birthday.");
  }
  l.info("birthday saved", { dinerId });
  return ok({ card: (await getGuestCard(parsed.data.branch, dinerId))!, rewardIssued: !!(data as { reward_issued: boolean }).reward_issued });
}

export async function sendFeedback(input: { branch: string; visitId: string; rating: number; comment: string }): Promise<ActionResult<null>> {
  const l = await reqLog("feedback", input.branch);
  const parsed = z
    .object({ branch: branchCode, visitId: z.uuid(), rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500) })
    .safeParse(input);
  if (!parsed.success) return fail("Please choose a rating.");
  const dinerId = await getGuestDinerId();
  if (!dinerId) return fail("Please verify your number again.", { code: "signed_out" });

  const { error } = await createAdminClient().rpc("guest_leave_feedback", {
    p_branch_code: parsed.data.branch,
    p_diner: dinerId,
    p_visit: parsed.data.visitId,
    p_rating: parsed.data.rating,
    p_comment: parsed.data.comment,
  });
  if (error) {
    l.warn("feedback rejected", { dinerId, error });
    return fail("We couldn't save your feedback.");
  }
  l.info("feedback received", { dinerId, rating: parsed.data.rating });
  return ok(null);
}
