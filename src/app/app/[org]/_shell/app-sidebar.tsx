import { cookies } from "next/headers";
import { getMyRestaurants, requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { getRestaurantBrand } from "@/lib/restaurant-brand";
import { createClient } from "@/lib/supabase/server";
import { SIDEBAR_COOKIE } from "@/lib/ui-prefs";
import { SidebarView } from "./sidebar-view";

/** Server part of the shell: resolves the tenant, then hands plain data to the client view. */
export async function AppSidebar({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const supabase = await createClient();
  const [restaurants, usage, cookieStore, profile, orders, brand] = await Promise.all([
    getMyRestaurants(),
    getPlanUsage(ctx.restaurant.organization_id),
    cookies(),
    supabase.from("profiles").select("full_name").eq("id", ctx.user.id).maybeSingle(),
    // Open orders at this branch (not closed or cancelled): the same total as the Orders board.
    supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ctx.restaurant.organization_id)
      .eq("branch_id", ctx.branch.id)
      .in("status", ["placed", "accepted", "ready", "served"]),
    getRestaurantBrand(ctx.restaurant.organization_id),
  ]);

  return (
    <SidebarView
      slug={org}
      restaurant={{ name: ctx.restaurant.name, role: ctx.restaurant.role, plan: ctx.restaurant.plan ?? "starter", logoUrl: brand.logoUrl }}
      restaurants={restaurants.map((r) => ({ slug: r.slug, name: r.name, role: r.role }))}
      user={{ email: ctx.user.email, name: profile.data?.full_name ?? null }}
      branches={ctx.branches.map((b) => ({ id: b.id, name: b.name }))}
      activeBranchId={ctx.branch.id}
      usage={usage}
      can={ctx.can}
      counts={{ openOrders: orders.count ?? 0 }}
      initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "1"}
    />
  );
}
