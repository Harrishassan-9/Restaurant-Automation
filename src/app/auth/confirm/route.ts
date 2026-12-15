import { NextResponse, type NextRequest } from "next/server";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/utils";

const log = createLogger("auth.confirm");

/**
 * One-click sign-in from the button in the code email (fallback when typing
 * the code doesn't work). The link carries Supabase's hashed token; verifying
 * it here sets the session cookie on our own domain, then we continue to `next`.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const next = safeNextPath(url.searchParams.get("next"));
  const requestId = request.headers.get("x-request-id") ?? undefined;

  if (!tokenHash || !/^[a-f0-9]{20,128}$/i.test(tokenHash)) {
    log.warn("confirm link without a valid token", { requestId });
    return NextResponse.redirect(new URL("/login?error=link_invalid", request.url));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (error || !data.user) {
    log.info("confirm link rejected", { requestId, error });
    return NextResponse.redirect(new URL("/login?error=link_expired", request.url));
  }

  log.info("signed in from email link", { requestId, userId: data.user.id, next });
  return NextResponse.redirect(new URL(next, request.url));
}
