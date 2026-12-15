"use server";

import { redirect, unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import {
  RateLimitError,
  assertCanVerify,
  findAccountByEmail,
  recordVerifyFailure,
  sendEmailCode,
  type OtpPurpose,
} from "@/lib/auth/email-otp";
import { createLogger } from "@/lib/logger";
import { getClientIp, getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { getInvitationByToken, hashInviteToken } from "@/lib/team/invitations";
import { safeNextPath } from "@/lib/utils";
import {
  emailSchema,
  otpCodeSchema,
  provinceForCity,
  registerSchema,
  restaurantDetailsSchema,
  type RegisterInput,
} from "@/lib/validation/auth";

const baseLog = createLogger("auth.actions");

async function requestLogger(action: string) {
  return baseLog.child({ action, requestId: await getRequestId() });
}

export interface CodeSent {
  email: string;
  codeLength: number;
  /** Present only in dev delivery mode (no email provider configured). */
  devCode?: string;
}

function rateLimitOr(err: unknown, fallback: string) {
  return err instanceof RateLimitError ? fail(err.message, { code: "rate_limited" }) : fail(fallback);
}

/** Verifies the email code and sets the session cookie. */
async function verifyCode(email: string, code: string, purpose: OtpPurpose) {
  const log = await requestLogger(`verify.${purpose}`);
  const ip = await getClientIp();
  await assertCanVerify(email);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: code, type: "email" });
  if (error || !data.user) {
    log.info("code rejected", { email, error });
    await recordVerifyFailure(email, ip, purpose);
    return null;
  }
  log.info("code verified", { email, userId: data.user.id });
  return { supabase, user: data.user };
}

// -----------------------------------------------------------------------------
// Register your restaurant
// -----------------------------------------------------------------------------

export async function startRegistration(input: RegisterInput): Promise<ActionResult<CodeSent>> {
  const log = await requestLogger("register.start");
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  }
  const { email, restaurantName } = parsed.data;

  try {
    const existing = await findAccountByEmail(email);
    if (existing && existing.restaurantCount > 0) {
      log.info("email already owns a restaurant", { email });
      return fail("This email already has a restaurant on Regulars. Sign in instead.", { code: "already_registered" });
    }

    const sent = await sendEmailCode({ email, purpose: "register", ip: await getClientIp(), restaurantName, logger: log });
    log.info("registration code sent", { email, restaurantName });
    return ok({ email, ...sent });
  } catch (err) {
    log.error("could not start registration", { email, error: err });
    return rateLimitOr(err, "We couldn't send your code. Please try again.");
  }
}

export async function completeRegistration(input: RegisterInput & { code: string }): Promise<ActionResult<never>> {
  const log = await requestLogger("register.complete");
  const parsed = registerSchema.extend({ code: otpCodeSchema }).safeParse(input);
  if (!parsed.success) return fail("Enter the code from your email.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const { email, code, fullName, phone, restaurantName, city } = parsed.data;

  let slug: string;
  try {
    const verified = await verifyCode(email, code, "register");
    if (!verified) return fail("That code is incorrect or has expired.", { code: "invalid_code" });
    const { supabase, user } = verified;

    const { error: profileError } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone })
      .eq("id", user.id);
    if (profileError) log.warn("profile update failed", { userId: user.id, error: profileError });

    const done = log.time("register_restaurant", { userId: user.id, restaurantName, city });
    const { data: orgId, error } = await supabase.rpc("register_restaurant", {
      p_name: restaurantName,
      p_city: city,
      p_phone: phone ?? undefined,
      p_province: provinceForCity(city) ?? undefined,
    });

    if (error) {
      if (error.hint === "already_owner") {
        log.info("user already owns a restaurant, sending to app", { userId: user.id });
        redirect("/app");
      }
      log.error("register_restaurant failed", { userId: user.id, error });
      return fail("We couldn't create your restaurant. Please try again.");
    }

    const { data: org, error: orgError } = await supabase.from("organizations").select("slug").eq("id", orgId).single();
    if (orgError) throw orgError;
    slug = org.slug;
    done({ orgId, slug });
  } catch (err) {
    unstable_rethrow(err);
    log.error("registration failed", { email, error: err });
    return rateLimitOr(err, "Something went wrong. Please try again.");
  }

  // First run: paywall, then welcome and the guided setup.
  redirect(`/start/${slug}`);
}

// -----------------------------------------------------------------------------
// Sign in to your restaurant
// -----------------------------------------------------------------------------

export async function startSignIn(input: { email: string; next?: string }): Promise<ActionResult<CodeSent>> {
  const log = await requestLogger("signin.start");
  const parsed = z.object({ email: emailSchema }).safeParse(input);
  if (!parsed.success) return fail("Enter a valid email address.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const { email } = parsed.data;

  try {
    const account = await findAccountByEmail(email);
    if (!account) {
      log.info("sign-in for unknown email", { email });
      return fail("No restaurant is registered with this email.", { code: "not_registered" });
    }
    const sent = await sendEmailCode({ email, purpose: "login", ip: await getClientIp(), next: safeNextPath(input.next), logger: log });
    return ok({ email, ...sent });
  } catch (err) {
    log.error("could not start sign-in", { email, error: err });
    return rateLimitOr(err, "We couldn't send your code. Please try again.");
  }
}

export async function completeSignIn(input: { email: string; code: string; next?: string }): Promise<ActionResult<never>> {
  const log = await requestLogger("signin.complete");
  const parsed = z.object({ email: emailSchema, code: otpCodeSchema }).safeParse(input);
  if (!parsed.success) return fail("Enter the code from your email.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  try {
    const verified = await verifyCode(parsed.data.email, parsed.data.code, "login");
    if (!verified) return fail("That code is incorrect or has expired.", { code: "invalid_code" });
  } catch (err) {
    log.error("sign-in failed", { email: parsed.data.email, error: err });
    return rateLimitOr(err, "Something went wrong. Please try again.");
  }

  redirect(safeNextPath(input.next));
}

// -----------------------------------------------------------------------------
// Finish setup for an account without a restaurant (abandoned registration)
// -----------------------------------------------------------------------------

export async function createRestaurantForCurrentUser(input: { restaurantName: string; city: string }): Promise<ActionResult<never>> {
  const log = await requestLogger("onboarding.create_restaurant");
  const parsed = restaurantDetailsSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const supabase = await createClient();
  const { data: orgId, error } = await supabase.rpc("register_restaurant", {
    p_name: parsed.data.restaurantName,
    p_city: parsed.data.city,
    p_province: provinceForCity(parsed.data.city) ?? undefined,
  });
  if (error) {
    if (error.hint === "already_owner") redirect("/app");
    log.error("register_restaurant failed", { error });
    return fail("We couldn't create your restaurant. Please try again.");
  }
  const { data: org } = await supabase.from("organizations").select("slug").eq("id", orgId).single();
  log.info("restaurant created", { orgId, slug: org?.slug });
  redirect(org ? `/start/${org.slug}` : "/app");
}

// -----------------------------------------------------------------------------
// Join a restaurant from an invitation link
// -----------------------------------------------------------------------------

/** Accepts as the signed-in user and opens the restaurant. Returns only on failure. */
async function acceptAndOpen(supabase: Awaited<ReturnType<typeof createClient>>, token: string, log: Awaited<ReturnType<typeof requestLogger>>) {
  const { data: slug, error } = await supabase.rpc("accept_invitation", { p_token_hash: hashInviteToken(token) });
  if (error) {
    log.warn("accept_invitation rejected", { error });
    if (error.hint === "invite_wrong_email") return fail("This invitation was sent to a different email address.");
    if (error.hint === "invite_expired") return fail("This invitation has expired. Ask for a new one.");
    return fail("This invitation is no longer valid.");
  }
  log.info("invitation accepted", { slug });
  redirect(`/app/${slug}`);
}

export async function startInviteSignIn(input: { token: string }): Promise<ActionResult<CodeSent>> {
  const log = await requestLogger("invite.start");
  try {
    const invitation = await getInvitationByToken(input.token);
    if (!invitation || invitation.state !== "open") return fail("This invitation is no longer valid.");
    // The code always goes to the invited address, never one typed in the browser.
    const sent = await sendEmailCode({
      email: invitation.email,
      purpose: "login",
      ip: await getClientIp(),
      next: `/invite/${encodeURIComponent(input.token)}`,
      logger: log,
    });
    return ok({ email: invitation.email, ...sent });
  } catch (err) {
    log.error("could not start invite sign-in", { error: err });
    return rateLimitOr(err, "We couldn't send your code. Please try again.");
  }
}

export async function completeInviteSignIn(input: { token: string; code: string; fullName: string }): Promise<ActionResult<never>> {
  const log = await requestLogger("invite.complete");
  const parsed = z
    .object({ code: otpCodeSchema, fullName: z.string().trim().min(2, "Enter your full name").max(120) })
    .safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  try {
    const invitation = await getInvitationByToken(input.token);
    if (!invitation || invitation.state !== "open") return fail("This invitation is no longer valid.");
    const verified = await verifyCode(invitation.email, parsed.data.code, "login");
    if (!verified) return fail("That code is incorrect or has expired.", { code: "invalid_code" });

    const { error: profileError } = await verified.supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName })
      .eq("id", verified.user.id);
    if (profileError) log.warn("profile update failed", { userId: verified.user.id, error: profileError });

    return await acceptAndOpen(verified.supabase, input.token, log);
  } catch (err) {
    unstable_rethrow(err);
    log.error("invite sign-in failed", { error: err });
    return rateLimitOr(err, "Something went wrong. Please try again.");
  }
}

export async function acceptInvitationAsCurrentUser(input: { token: string }): Promise<ActionResult<never>> {
  const log = await requestLogger("invite.accept");
  try {
    return await acceptAndOpen(await createClient(), input.token, log);
  } catch (err) {
    unstable_rethrow(err);
    log.error("accept failed", { error: err });
    return fail("Something went wrong. Please try again.");
  }
}

/** Signed in with the wrong account: sign out and come back to the same invitation. */
export async function signOutForInvite(token: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/invite/${encodeURIComponent(token)}`);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  baseLog.info("signed out", { requestId: await getRequestId() });
  redirect("/login");
}

