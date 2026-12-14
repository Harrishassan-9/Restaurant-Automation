import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("guest.session");

const COOKIE = "guest_session";
const MAX_AGE_DAYS = 90;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/**
 * Guests have no Supabase Auth account. After phone OTP we issue a random
 * device token (httpOnly cookie) and store only its hash in diner_devices,
 * so a leaked database row cannot be replayed and devices are revocable.
 */
export async function getGuestDinerId(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("diner_devices")
    .select("id, diner_id, expires_at, revoked_at")
    .eq("token_hash", sha256(token))
    .maybeSingle();

  if (error) {
    log.error("device lookup failed", { error });
    return null;
  }
  if (!data || data.revoked_at || new Date(data.expires_at) < new Date()) return null;
  return data.diner_id;
}

export async function startGuestSession(dinerId: string, userAgent: string | null) {
  const token = randomBytes(32).toString("base64url");
  const admin = createAdminClient();
  const { error } = await admin.from("diner_devices").insert({
    diner_id: dinerId,
    token_hash: sha256(token),
    user_agent: userAgent?.slice(0, 300) ?? null,
    expires_at: new Date(Date.now() + MAX_AGE_DAYS * 86_400_000).toISOString(),
  });
  if (error) throw error;

  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_DAYS * 86_400,
  });
  log.info("guest session started", { dinerId });
}

export async function endGuestSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) {
    await createAdminClient()
      .from("diner_devices")
      .update({ revoked_at: new Date().toISOString() })
      .eq("token_hash", sha256(token));
  }
  store.delete(COOKIE);
}
