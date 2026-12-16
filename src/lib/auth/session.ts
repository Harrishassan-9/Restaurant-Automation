import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const log = createLogger("auth.session");

/** Remembers which restaurant the user last opened (multi-restaurant accounts). */
export const LAST_RESTAURANT_COOKIE = "last_restaurant";

export type Restaurant = Database["public"]["Functions"]["my_restaurants"]["Returns"][number];
export type Role = Database["public"]["Enums"]["org_role"];

/** Cookie (per restaurant) holding the branch an all-branch user is working at. */
export const activeBranchCookie = (organizationId: string) => `branch_${organizationId.slice(0, 8)}`;

export interface BranchSummary {
  id: string;
  name: string;
  public_code: string;
}

export interface SessionUser {
  id: string;
  email: string;
}

/** The signed-in restaurant user, or null. Deduplicated per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // getClaims() checks token expiry with Date.now(): io() keeps it out of prerendering.
  await io();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error) log.warn("getClaims failed", { error });
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? "" };
});

export async function requireUser(next?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

/** Restaurants the signed-in user belongs to (RLS-scoped RPC). */
export const getMyRestaurants = cache(async (): Promise<Restaurant[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_restaurants");
  if (error) {
    log.error("my_restaurants failed", { error });
    throw error;
  }
  return data ?? [];
});

export interface RestaurantContext {
  user: SessionUser;
  restaurant: Restaurant;
  /** Branch the user works at: their own (scoped roles), else the one picked in the switcher. */
  branch: BranchSummary;
  /** Active branches this user can work at (one for scoped roles). */
  branches: BranchSummary[];
  can: {
    manageBranches: boolean;
    exportCustomers: boolean;
    manageProgram: boolean;
    manageBilling: boolean;
    manageTeam: boolean;
    voidVisits: boolean;
  };
}

/**
 * Resolves `/app/[org]` for the signed-in user. Not a member → 404 (we never
 * reveal whether another tenant's slug exists).
 */
export const requireRestaurant = cache(async (slug: string): Promise<RestaurantContext> => {
  const user = await requireUser(`/app/${slug}`);
  const restaurants = await getMyRestaurants();
  const restaurant = restaurants.find((r) => r.slug === slug);
  if (!restaurant) {
    log.warn("restaurant not found for user", { slug, userId: user.id });
    notFound();
  }

  const supabase = await createClient();
  let query = supabase
    .from("branches")
    .select("id, name, public_code")
    .eq("organization_id", restaurant.organization_id)
    .eq("is_active", true)
    .order("created_at");
  if (restaurant.branch_id) query = query.eq("id", restaurant.branch_id);
  const [{ data: branches, error }, cookieStore] = await Promise.all([query, cookies()]);
  if (error || !branches?.length) {
    log.error("no active branch for restaurant", { slug, error });
    throw error ?? new Error("Restaurant has no active branch");
  }
  const picked = cookieStore.get(activeBranchCookie(restaurant.organization_id))?.value;
  const branch = branches.find((b) => b.id === picked) ?? branches[0]!;

  const isOwner = restaurant.role === "owner";
  const isManager = restaurant.role === "manager";
  return {
    user,
    restaurant,
    branch,
    branches,
    can: {
      manageBranches: isOwner,
      exportCustomers: isOwner || isManager,
      manageProgram: isOwner,
      manageBilling: isOwner,
      manageTeam: isOwner || isManager,
      voidVisits: isOwner || isManager,
    },
  };
});
