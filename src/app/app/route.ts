import { NextResponse, type NextRequest } from "next/server";
import { isPlatformAdmin } from "@/lib/auth/admin";
import { LAST_RESTAURANT_COOKIE, getMyRestaurants, getSessionUser } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { setupRedirect, type SetupStatus } from "@/lib/setup/steps";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("app.resolve");

/**
 * /app → the right place for the signed-in user:
 *   no session          → /login
 *   platform admin, no restaurant → /admin
 *   no restaurant yet   → /onboarding/restaurant
 *   restaurant(s)       → last used one, else the first
 *   owner, first run    → paywall → welcome → the guided setup step they left on
 */
export async function GET(request: NextRequest) {
  const to = (path: string) => NextResponse.redirect(new URL(path, request.url));

  const user = await getSessionUser();
  if (!user) return to("/login");

  const restaurants = await getMyRestaurants();
  if (restaurants.length === 0) {
    if (await isPlatformAdmin(user.id)) return to("/admin");
    log.info("user has no restaurant, sending to onboarding", { userId: user.id });
    return to("/onboarding/restaurant");
  }

  const last = request.cookies.get(LAST_RESTAURANT_COOKIE)?.value;
  const target = restaurants.find((r) => r.slug === last) ?? restaurants[0]!;
  let path = `/app/${target.slug}`;
  if (target.role === "owner") {
    const supabase = await createClient();
    const { data: org } = await supabase.from("organizations").select("setup_status, setup_step").eq("id", target.organization_id).single();
    if (org) path = setupRedirect(target.slug, target.plan, org.setup_status as SetupStatus, org.setup_step) ?? path;
  }
  log.debug("resolved restaurant", { userId: user.id, slug: target.slug, path });
  return to(path);
}
