import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env.server";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("guest.phone-otp");

// 4 digits so it's quick to type at the table (owner's call; the PRD said 6). Guessing stays impractical:
// 5 wrong attempts per code and 3 codes per number per 10 minutes is 15 tries in 10,000. Valid 5 minutes.
const CODE_LENGTH = 4;
const TTL_MINUTES = 5;
const MAX_SENDS = 3;
const SEND_WINDOW_MINUTES = 10;
const MAX_ATTEMPTS = 5;

export class GuestOtpError extends Error {
  constructor(
    message: string,
    public code: "rate_limited" | "invalid" | "expired" | "too_many_attempts",
  ) {
    super(message);
    this.name = "GuestOtpError";
  }
}

const hash = (phone: string, code: string) =>
  createHmac("sha256", serverEnv().GUEST_SESSION_SECRET).update(`${phone}:${code}`).digest("hex");

export async function sendGuestCode(phone: string, ip: string | null): Promise<{ codeLength: number; devCode?: string }> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - SEND_WINDOW_MINUTES * 60_000).toISOString();
  const { count, error: countError } = await admin
    .from("otp_challenges")
    .select("id", { count: "exact", head: true })
    .eq("phone_e164", phone)
    .gte("created_at", since);
  if (countError) throw countError;
  if ((count ?? 0) >= MAX_SENDS) {
    log.warn("guest otp rate limited", { phone, count });
    throw new GuestOtpError("Too many codes requested. Try again in a few minutes.", "rate_limited");
  }

  const code = String(randomInt(0, 10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
  const mode = serverEnv().OTP_DELIVERY_MODE;

  const { error } = await admin.from("otp_challenges").insert({
    phone_e164: phone,
    code_hash: hash(phone, code),
    channel: mode === "dev" ? "dev" : mode,
    ip_address: ip,
    expires_at: new Date(Date.now() + TTL_MINUTES * 60_000).toISOString(),
  });
  if (error) throw error;

  if (mode === "dev") {
    console.log(`\n  📱 Guest code for ${phone}: \x1b[1m${code}\x1b[0m\n`);
    log.info("guest code issued (dev mode)", { phone });
    return { codeLength: CODE_LENGTH, devCode: code };
  }

  // WhatsApp Business / SMS gateway integration lands with the messaging milestone.
  log.error("no guest OTP provider configured", { mode });
  throw new Error(`OTP delivery mode "${mode}" is not implemented yet`);
}

/** Verifies the latest live code for the number. Consumes it on success. */
export async function verifyGuestCode(phone: string, code: string): Promise<void> {
  const admin = createAdminClient();
  const { data: challenge, error } = await admin
    .from("otp_challenges")
    .select("id, code_hash, attempts, expires_at")
    .eq("phone_e164", phone)
    .is("consumed_at", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  if (!challenge || new Date(challenge.expires_at) < new Date()) {
    throw new GuestOtpError("This code has expired. Request a new one.", "expired");
  }
  if (challenge.attempts >= MAX_ATTEMPTS) {
    throw new GuestOtpError("Too many wrong attempts. Request a new code.", "too_many_attempts");
  }

  const expected = Buffer.from(challenge.code_hash, "hex");
  const actual = Buffer.from(hash(phone, code), "hex");
  const matches = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!matches) {
    await admin.from("otp_challenges").update({ attempts: challenge.attempts + 1 }).eq("id", challenge.id);
    log.info("guest code rejected", { phone, attempts: challenge.attempts + 1 });
    throw new GuestOtpError("That code is incorrect.", "invalid");
  }

  await admin.from("otp_challenges").update({ consumed_at: new Date().toISOString() }).eq("id", challenge.id);
}
