"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { getGuestCard, type GuestCard } from "@/lib/guest/card";
import { GuestOtpError, sendGuestCode, verifyGuestCode } from "@/lib/guest/phone-otp";
import { endGuestSession, getGuestDinerId, startGuestSession } from "@/lib/guest/session";
import { createLogger } from "@/lib/logger";
import { normalizePkMobile } from "@/lib/phone";
import { getClientIp, getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("guest.actions");

const branchCode = z.string().regex(/^[a-z0-9]{6,20}$/);

async function reqLog(action: string, branch: string) {
  return log.child({ action, branch, requestId: await getRequestId() });
}

/** Step 1: send a code to the guest's phone. */
export async function requestGuestCode(input: { branch: string; phone: string }): Promise<ActionResult<{ phone: string; codeLength: number; devCode?: string }>> {
  const l = await reqLog("request_code", input.branch);
  if (!branchCode.safeParse(input.branch).success) return fail("This QR code isn't valid.");
  const phone = normalizePkMobile(input.phone);
  if (!phone) return fail("Enter a Pakistani mobile number, e.g. 0300 1234567", { fieldErrors: { phone: "Invalid number" } });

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

/** Step 2: verify, remember the device, join the restaurant and get a check-in code. */
export async function verifyGuest(input: {
  branch: string;
  phone: string;
  code: string;
  marketingOptIn: boolean;
}): Promise<ActionResult<{ card: GuestCard; limitReached?: boolean }>> {
  const l = await reqLog("verify", input.branch);
  const phone = normalizePkMobile(input.phone);
  if (!phone || !/^\d{6}$/.test(input.code) || !branchCode.safeParse(input.branch).success) {
    return fail("Enter the 6-digit code.");
  }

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

    const checkIn = await checkInFor(input.branch, diner.id, l);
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

    l.info("guest verified and checked in", { dinerId: diner.id });
    return ok({ card: (await getGuestCard(input.branch, diner.id))! });
  } catch (err) {
    l.error("guest join failed", { phone, error: err });
    return fail("We couldn't add you to this card. Please try again.");
  }
}

/** Returning guest (remembered device): get today's check-in code. */
export async function checkInAgain(input: { branch: string }): Promise<ActionResult<{ card: GuestCard; limitReached?: boolean }>> {
  const l = await reqLog("check_in", input.branch);
  const dinerId = await getGuestDinerId();
  if (!dinerId) return fail("Please verify your number again.", { code: "signed_out" });
  try {
    const { limitReached } = await checkInFor(input.branch, dinerId, l);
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

async function checkInFor(branch: string, dinerId: string, l: ReturnType<typeof log.child>) {
  const { data, error } = await createAdminClient().rpc("guest_check_in", { p_branch_code: branch, p_diner: dinerId });
  if (error) throw error;
  const result = data as { error?: string; customer_id?: string; check_in?: { code: string } };
  if (result.error === "member_limit_reached") {
    l.warn("restaurant member limit reached", { dinerId });
    return { limitReached: true as const, customerId: null };
  }
  l.debug("check-in issued", { dinerId, customerId: result.customer_id });
  return { limitReached: false as const, customerId: result.customer_id ?? null };
}
