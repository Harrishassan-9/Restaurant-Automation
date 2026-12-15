import "server-only";
import { isoDaysAgo } from "@/lib/format";
import type { createClient } from "@/lib/supabase/server";
import type { CampaignKind } from "./whatsapp";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Days before the same guest can get the same kind of message again. */
export const COOLDOWN_DAYS: Record<CampaignKind, number> = { nudge: 7, winback: 30 };

export interface Recipient {
  customerId: string;
  phone: string;
  name: string | null;
  stamps: number;
  required: number;
}

/**
 * Who a campaign would reach right now: guests who opted in to WhatsApp
 * (PRD CI-03), minus anyone messaged with the same kind recently.
 */
export async function getAudience(supabase: Client, orgId: string, kind: CampaignKind): Promise<Recipient[]> {
  let candidates: Recipient[] = [];
  if (kind === "nudge") {
    const { data } = await supabase.rpc("almost_there", { p_org: orgId, p_limit: 100 });
    candidates = (data ?? [])
      .filter((r) => r.marketing_opt_in)
      .map((r) => ({ customerId: r.customer_id, phone: r.phone_e164, name: r.display_name, stamps: r.stamps, required: r.visits_required }));
  } else {
    const { data } = await supabase
      .from("customers")
      .select("id, phone_e164, display_name, counted_visits")
      .eq("organization_id", orgId)
      .eq("marketing_opt_in", true)
      .lt("last_visit_at", isoDaysAgo(30))
      .order("last_visit_at", { ascending: false })
      .limit(200);
    candidates = (data ?? []).map((c) => ({ customerId: c.id, phone: c.phone_e164, name: c.display_name, stamps: 0, required: 0 }));
  }
  if (!candidates.length) return [];

  const { data: recent } = await supabase
    .from("messages")
    .select("customer_id")
    .eq("organization_id", orgId)
    .eq("kind", kind)
    .gte("created_at", isoDaysAgo(COOLDOWN_DAYS[kind]))
    .in(
      "customer_id",
      candidates.map((c) => c.customerId),
    );
  const skip = new Set((recent ?? []).map((m) => m.customer_id));
  return candidates.filter((c) => !skip.has(c.customerId));
}

export function messageBody(kind: CampaignKind, restaurant: string, reward: string, r: Recipient) {
  return kind === "nudge"
    ? `Assalam o alaikum${r.name ? ` ${r.name}` : ""}! You're one visit away from a ${reward.toLowerCase()} at ${restaurant}. See you soon!`
    : `Assalam o alaikum${r.name ? ` ${r.name}` : ""}! We miss you at ${restaurant}. Your stamp card is waiting, come back this week.`;
}
