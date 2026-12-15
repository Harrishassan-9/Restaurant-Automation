import { cookies } from "next/headers";
import { getMyRestaurants, requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { SIDEBAR_COOKIE } from "@/lib/ui-prefs";
import { SidebarView } from "./sidebar-view";

/** Server part of the shell: resolves the tenant, then hands plain data to the client view. */
export async function AppSidebar({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const [restaurants, usage, cookieStore] = await Promise.all([getMyRestaurants(), getPlanUsage(ctx.restaurant.organization_id), cookies()]);

  return (
    <SidebarView
      slug={org}
      restaurant={{ name: ctx.restaurant.name, role: ctx.restaurant.role, plan: ctx.restaurant.plan ?? "starter" }}
      restaurants={restaurants.map((r) => ({ slug: r.slug, name: r.name, role: r.role }))}
      user={{ email: ctx.user.email }}
      branches={ctx.branches.map((b) => ({ id: b.id, name: b.name }))}
      activeBranchId={ctx.branch.id}
      usage={usage}
      can={ctx.can}
      initialCollapsed={cookieStore.get(SIDEBAR_COOKIE)?.value === "1"}
    />
  );
}
