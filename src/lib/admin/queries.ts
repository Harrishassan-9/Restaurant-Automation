import "server-only";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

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

export async function listRestaurants(search: string | null, page: number, pageSize = 25) {
  const { data, error } = await createAdminClient().rpc("admin_restaurants", {
    p_search: search || undefined,
    p_limit: pageSize,
    p_offset: (page - 1) * pageSize,
  });
  if (error) {
    log.error("admin_restaurants failed", { search, page, error });
    throw error;
  }
  return { rows: data ?? [], total: Number(data?.[0]?.total_count ?? 0) };
}

export type RestaurantRow = Awaited<ReturnType<typeof listRestaurants>>["rows"][number];
