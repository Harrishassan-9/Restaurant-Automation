import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import type { Database } from "@/types/database";

/**
 * Service-role client — BYPASSES Row Level Security.
 *
 * Only for flows with no restaurant user session, after the caller has been
 * authorised by our own code:
 *   - guest (diner) flows, after phone OTP verification
 *   - the Stripe webhook, after signature verification
 *   - the platform admin console, after the platform_admins check
 */
export function createAdminClient() {
  return createClient<Database>(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
