import { createClient } from "@supabase/supabase-js";
import { cacheLife } from "next/cache";
import { publicEnv } from "@/lib/env";
import { createLogger } from "@/lib/logger";
import type { Database } from "@/types/database";

const log = createLogger("plans");

export type PublicPlan = Pick<
  Database["public"]["Tables"]["plans"]["Row"],
  "tier" | "name" | "tagline" | "price_minor" | "currency" | "max_loyalty_members" | "max_branches"
>;

/**
 * Public pricing from the plans table (single source of truth), cached for
 * marketing pages. Uses the anon key: `plans` is readable by everyone via RLS.
 */
export async function getPublicPlans(): Promise<PublicPlan[]> {
  "use cache";
  cacheLife("hours");

  const env = publicEnv();
  const supabase = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
  const { data, error } = await supabase
    .from("plans")
    .select("tier, name, tagline, price_minor, currency, max_loyalty_members, max_branches")
    .eq("is_public", true)
    .order("sort_order");
  if (error) {
    log.error("could not load public plans", { error });
    return [];
  }
  return data;
}
