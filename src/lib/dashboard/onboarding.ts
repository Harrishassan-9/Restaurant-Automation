import "server-only";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("dashboard.onboarding");

export type StepId = "registered" | "card" | "details" | "live" | "qr" | "first-stamp" | "team" | "menu";

export interface OnboardingStep {
  id: StepId;
  done: boolean;
}

/**
 * Setup checklist for a new restaurant. Every step is derived from real data
 * (nothing to keep in sync): a step is done when the thing exists.
 */
export async function getOnboarding(orgId: string, branchId: string): Promise<OnboardingStep[]> {
  const supabase = await createClient();
  const head = { count: "exact", head: true } as const;

  const [branch, program, sub, members, visits, team, invites, menu, tables] = await Promise.all([
    supabase.from("branches").select("address").eq("id", branchId).single(),
    supabase.from("loyalty_programs").select("id", head).eq("organization_id", orgId),
    supabase.from("subscriptions").select("plan").eq("organization_id", orgId).single(),
    supabase.from("customers").select("id", head).eq("organization_id", orgId),
    supabase.from("visits").select("id", head).eq("organization_id", orgId),
    supabase.from("organization_members").select("id", head).eq("organization_id", orgId),
    supabase.from("invitations").select("id", head).eq("organization_id", orgId).is("revoked_at", null),
    supabase.from("menu_items").select("id", head).eq("organization_id", orgId),
    supabase.from("restaurant_tables").select("id", head).eq("organization_id", orgId),
  ]);
  const failed = [branch, program, sub, members, visits, team, invites, menu, tables].find((r) => r.error)?.error;
  if (failed) log.warn("onboarding query failed", { orgId, error: failed });

  return [
    { id: "registered", done: true },
    { id: "card", done: (program.count ?? 0) > 0 },
    { id: "details", done: !!branch.data?.address },
    { id: "live", done: sub.data?.plan === "pro" },
    { id: "qr", done: (tables.count ?? 0) > 0 || (members.count ?? 0) > 0 },
    { id: "first-stamp", done: (visits.count ?? 0) > 0 },
    { id: "team", done: (team.count ?? 0) > 1 || (invites.count ?? 0) > 0 },
    { id: "menu", done: (menu.count ?? 0) > 0 },
  ];
}
