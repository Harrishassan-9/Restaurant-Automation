import { NextResponse, type NextRequest } from "next/server";
import { createLogger } from "@/lib/logger";
import { updateSession } from "@/lib/supabase/proxy";

const log = createLogger("proxy");

/** Routes that need a signed-in restaurant user. */
const PROTECTED_PREFIXES = ["/app", "/onboarding", "/start", "/admin"];
/** Sign-in pages a signed-in user should skip. */
const AUTH_PAGES = ["/login"];

const matches = (path: string, prefixes: string[]) =>
  prefixes.some((p) => path === p || path.startsWith(`${p}/`));

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Correlation id: every server log line for this request can include it.
  const requestId = request.headers.get("x-request-id") ?? crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    log.warn("Supabase env missing — skipping session refresh", { pathname });
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  const { response, userId } = await updateSession(request, requestHeaders);
  response.headers.set("x-request-id", requestId);

  if (!userId && matches(pathname, PROTECTED_PREFIXES)) {
    log.info("unauthenticated access, redirecting to login", { pathname, requestId });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }

  if (userId && matches(pathname, AUTH_PAGES)) {
    log.debug("signed-in user on auth page, redirecting to app", { pathname, requestId });
    return NextResponse.redirect(new URL("/app", request.url));
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except static assets, images and the Stripe webhook (which
    // must receive the raw, unmodified request).
    "/((?!_next/static|_next/image|favicon.ico|api/webhooks|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)",
  ],
};
