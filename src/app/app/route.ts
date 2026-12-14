import { NextResponse, type NextRequest } from "next/server";
import { LAST_RESTAURANT_COOKIE, getMyRestaurants, getSessionUser } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";

const log = createLogger("app.resolve");

/**
 * /app → the right place for the signed-in user:
 *   no session          → /login
 *   no restaurant yet   → /onboarding/restaurant
 *   restaurant(s)       → last used one, else the first; /setup if onboarding is unfinished
 */
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  const user = await getSessionUser();
  if (!user) return to("/login");

  const restaurants = await getMyRestaurants();
  if (restaurants.length === 0) {
    log.info("user has no restaurant, sending to onboarding", { userId: user.id });
    return to("/onboarding/restaurant");
  }

  const last = request.cookies.get(LAST_RESTAURANT_COOKIE)?.value;
  const target = restaurants.find((r) => r.slug === last) ?? restaurants[0]!;
  const path = target.onboarding_completed || target.role !== "owner" ? `/app/${target.slug}` : `/app/${target.slug}/setup`;
  log.debug("resolved restaurant", { userId: user.id, slug: target.slug, path });
  return to(path);
}
