import "server-only";
import { headers } from "next/headers";

/** Request id set by proxy.ts, for correlating log lines. */
export async function getRequestId(): Promise<string | undefined> {
  return (await headers()).get("x-request-id") ?? undefined;
}

/** Best-effort client IP (Vercel sets x-forwarded-for). */
export async function getClientIp(): Promise<string | null> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip") || null;
  // inet column: reject anything that is not a plain IPv4/IPv6 literal
  return ip && /^[0-9a-f:.]+$/i.test(ip) ? ip : null;
}
