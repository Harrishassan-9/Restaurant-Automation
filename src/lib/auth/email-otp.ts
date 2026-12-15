import "server-only";
import { sendEmail } from "@/lib/email/send";
import { signInCodeEmail } from "@/lib/email/templates";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createLogger, type Logger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("auth.email-otp");

export type OtpPurpose = "register" | "login";

const LIMITS = {
  sendsPerEmail: { count: 5, minutes: 15 },
  sendsPerIp: { count: 20, minutes: 60 },
  failuresPerEmail: { count: 8, minutes: 15 },
} as const;

/** Supabase Auth email OTP lifetime (Auth settings → Email OTP expiration). */
const CODE_TTL_MINUTES = 60;

export class RateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RateLimitError";
  }
}

async function countEvents(filter: { email?: string; ip?: string | null }, kind: "send" | "verify_failed", minutes: number) {
  const admin = createAdminClient();
  let query = admin
    .from("auth_otp_events")
    .select("id", { count: "exact", head: true })
    .eq("kind", kind)
    .gte("created_at", new Date(Date.now() - minutes * 60_000).toISOString());
  if (filter.email) query = query.eq("email", filter.email);
  if (filter.ip) query = query.eq("ip_address", filter.ip);
  const { count, error } = await query;
  if (error) throw error;
  return count ?? 0;
}

async function recordEvent(email: string, ip: string | null, kind: "send" | "verify_failed", purpose: OtpPurpose) {
  const { error } = await createAdminClient()
    .from("auth_otp_events")
    .insert({ email, ip_address: ip, kind, purpose });
  if (error) log.warn("could not record otp event", { error, kind });
}

/** Looks up an existing restaurant user by email (profiles mirrors auth.users). */
export async function findAccountByEmail(email: string) {
  const admin = createAdminClient();
  const { data: profile, error } = await admin.from("profiles").select("id, full_name").eq("email", email).maybeSingle();
  if (error) throw error;
  if (!profile) return null;

  const { count, error: memberError } = await admin
    .from("organization_members")
    .select("id", { count: "exact", head: true })
    .eq("user_id", profile.id);
  if (memberError) throw memberError;

  return { userId: profile.id, fullName: profile.full_name, restaurantCount: count ?? 0 };
}

/**
 * Generates a one-time code with Supabase Auth (creating the user on first
 * use) and delivers it with a one-click fallback link. Returns the code only
 * in dev delivery mode or for the shared demo account, so the UI can show it.
 */
export async function sendEmailCode(params: {
  email: string;
  purpose: OtpPurpose;
  ip: string | null;
  restaurantName?: string;
  /** Where the one-click fallback link in the email lands after signing in. */
  next?: string;
  logger?: Logger;
}): Promise<{ codeLength: number; devCode?: string }> {
  const l = params.logger ?? log;
  const { email, purpose, ip } = params;

  const [byEmail, byIp] = await Promise.all([
    countEvents({ email }, "send", LIMITS.sendsPerEmail.minutes),
    ip ? countEvents({ ip }, "send", LIMITS.sendsPerIp.minutes) : Promise.resolve(0),
  ]);
  if (byEmail >= LIMITS.sendsPerEmail.count || byIp >= LIMITS.sendsPerIp.count) {
    l.warn("email otp rate limited", { email, ip, byEmail, byIp });
    throw new RateLimitError("Too many codes requested. Please wait a few minutes and try again.");
  }

  const done = l.time("generateLink", { email, purpose });
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.email_otp) {
    l.error("generateLink failed", { email, error });
    throw error ?? new Error("Supabase did not return an email OTP");
  }
  const code = data.properties.email_otp;
  done({ userId: data.user.id });

  await recordEvent(email, ip, "send", purpose);

  const env = serverEnv();
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  const link = new URL("/auth/confirm", appUrl);
  link.searchParams.set("token_hash", data.properties.hashed_token);
  link.searchParams.set("next", params.next ?? (purpose === "register" ? "/onboarding/restaurant" : "/app"));

  // The shared reviewer account has no real inbox: its code is shown on screen.
  const isDemoAccount = !!env.DEMO_ACCOUNT_EMAIL && env.DEMO_ACCOUNT_EMAIL.toLowerCase() === email.toLowerCase();
  const showCode = env.EMAIL_DELIVERY_MODE === "dev" || isDemoAccount;

  if (!isDemoAccount) {
    const { delivered } = await sendEmail(
      signInCodeEmail({
        to: email,
        code,
        purpose,
        restaurantName: params.restaurantName,
        link: link.toString(),
        appUrl,
        expiresInMinutes: CODE_TTL_MINUTES,
      }),
    );
    if (!delivered && showCode) {
      // Intentionally visible in the terminal for local development and demos.
      console.log(`\n  ✉  Email code for ${email}: \x1b[1m${code}\x1b[0m\n`);
    }
  } else {
    l.info("demo account sign-in, code shown on screen", { email });
  }

  return { codeLength: code.length, ...(showCode && { devCode: code }) };
}

export async function assertCanVerify(email: string) {
  const failures = await countEvents({ email }, "verify_failed", LIMITS.failuresPerEmail.minutes);
  if (failures >= LIMITS.failuresPerEmail.count) {
    throw new RateLimitError("Too many incorrect codes. Request a new code in a few minutes.");
  }
}

export async function recordVerifyFailure(email: string, ip: string | null, purpose: OtpPurpose) {
  await recordEvent(email, ip, "verify_failed", purpose);
}
