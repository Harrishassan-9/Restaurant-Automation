import "server-only";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("guest.card");

/** Shape returned by public.guest_card() (see migration 0017). */
export interface GuestCard {
  restaurant: { name: string; brand_color: string; logo_path: string | null; currency: string; status: string; ordering_enabled: boolean };
  branch: { id: string; name: string; google_maps_url: string | null; google_review_url: string | null };
  extras: { birthday_enabled: boolean; birthday_title: string | null; referral_enabled: boolean; referral_title: string | null };
  program: {
    visits_required: number;
    window_days: number;
    min_spend_minor: number;
    reward_title: string;
    reward_description: string | null;
    reward_validity_days: number;
  } | null;
  member: {
    customer_id: string;
    display_name: string | null;
    marketing_opt_in: boolean;
    has_birthday: boolean;
    referral_code: string;
    referrals_qualified: number;
    progress: {
      program_id: string;
      visits_required: number;
      stamps: number;
      remaining: number;
      oldest_stamp_expires_at: string | null;
    } | null;
    rewards: { id: string; title: string; kind: "stamps" | "birthday" | "referral"; expires_at: string }[];
    pending_check_in: { id: string; code: string; expires_at: string } | null;
    last_visit: {
      id: string;
      result: "counted" | "below_minimum_spend" | "daily_limit_reached";
      created_at: string;
      reward_id: string | null;
      has_feedback: boolean;
    } | null;
  } | null;
}

export async function getGuestCard(branchCode: string, dinerId: string | null): Promise<GuestCard | null> {
  const { data, error } = await createAdminClient().rpc("guest_card", {
    p_branch_code: branchCode,
    p_diner: dinerId ?? undefined,
  });
  if (error) {
    log.error("guest_card failed", { branchCode, error });
    throw error;
  }
  return (data as unknown as GuestCard | null) ?? null;
}
