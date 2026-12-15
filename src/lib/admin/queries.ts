import "server-only";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

/*
 * Platform admin reads. Every function uses the service role, so callers must
 * have passed requirePlatformAdmin() first.
 */

const log = createLogger("admin.queries");

export interface PlatformStats {
  restaurants: number;
  restaurants_7d: number;
  live: number;
  past_due: number;
  suspended: number;
  mrr_minor: number;
  guests: number;
  visits_7d: number;
  rewards_30d: number;
  open_messages: number;
}

export async function getPlatformStats(): Promise<PlatformStats> {
  const { data, error } = await createAdminClient().rpc("admin_platform_stats");
  if (error) {
    log.error("admin_platform_stats failed", { error });
    throw error;
  }
  return data as unknown as PlatformStats;
}

export type PlanFilter = "all" | "live" | "unpaid";
type Tier = Database["public"]["Enums"]["plan_tier"];

export async function listRestaurants(search: string | null, page: number, pageSize = 25, filter: PlanFilter = "all") {
  const plan: Tier | undefined = filter === "live" ? "pro" : filter === "unpaid" ? "starter" : undefined;
  const { data, error } = await createAdminClient().rpc("admin_restaurants", {
    p_search: search || undefined,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
    p_plan: plan,
  });
  if (error) {
    log.error("admin_restaurants failed", { search, page, filter, error });
    throw error;
  }
  return { rows: data ?? [], total: Number(data?.[0]?.total_count ?? 0) };
}

export type RestaurantRow = Awaited<ReturnType<typeof listRestaurants>>["rows"][number];

export async function getAdminDaily(days: number) {
  const { data, error } = await createAdminClient().rpc("admin_daily_stats", { p_days: days });
  if (error) {
    log.error("admin_daily_stats failed", { days, error });
    throw error;
  }
  return data ?? [];
}

export async function getRevenueMonthly(months: number) {
  const { data, error } = await createAdminClient().rpc("admin_revenue_monthly", { p_months: months });
  if (error) {
    log.error("admin_revenue_monthly failed", { months, error });
    throw error;
  }
  return data ?? [];
}

export async function listInvoices(limit = 50) {
  const { data, error } = await createAdminClient()
    .from("invoices")
    .select("id, number, status, amount_paid_minor, amount_due_minor, currency, paid_at, created_at, invoice_pdf, hosted_invoice_url, organization_id, organizations(name, slug)")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    log.error("invoices list failed", { error });
    throw error;
  }
  return data ?? [];
}

export async function listUsers(search: string | null, page: number, pageSize = 25) {
  const { data, error } = await createAdminClient().rpc("admin_users", {
    p_search: search || undefined,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  if (error) {
    log.error("admin_users failed", { search, page, error });
    throw error;
  }
  return { rows: data ?? [], total: Number(data?.[0]?.total_count ?? 0) };
}

export type UserRow = Awaited<ReturnType<typeof listUsers>>["rows"][number];

export async function getRestaurantDaily(orgId: string, days: number) {
  const { data, error } = await createAdminClient().rpc("restaurant_daily_stats", { p_org: orgId, p_days: days });
  if (error) {
    log.error("restaurant_daily_stats failed", { orgId, error });
    return [];
  }
  return data ?? [];
}
