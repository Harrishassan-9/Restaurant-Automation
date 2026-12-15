import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export const SEGMENTS = ["all", "regulars", "new", "at-risk", "opted-in"] as const;
export type Segment = (typeof SEGMENTS)[number];

export const LAPSED_DAYS = 30;
export const lapsedCutoff = () => new Date(Date.now() - LAPSED_DAYS * 86_400_000).toISOString();

export interface CustomerFilters {
  q?: string;
  segment?: Segment;
}

const COLUMNS =
  "id, phone_e164, display_name, counted_visits, total_visits, total_spend_minor, last_visit_at, created_at, marketing_opt_in";

/**
 * Builds the filtered customers query (RLS-scoped). Search matches the name
 * or any part of the phone number, typed the way people write it (0300…).
 */
export function customersQuery(supabase: Client, orgId: string, filters: CustomerFilters, opts: { count?: boolean } = {}) {
  let query = supabase
    .from("customers")
    .select(COLUMNS, opts.count ? { count: "exact" } : undefined)
    .eq("organization_id", orgId);

  const q = filters.q?.trim();
  if (q) {
    const digits = q.replace(/\D/g, "").replace(/^0+/, "").replace(/^92/, "");
    // Allow-list for the PostgREST `or` filter: letters, digits, spaces, ' and -.
    // Anything else (, ( ) . : * % " \) could change the filter's meaning.
    const name = q.replace(/[^\p{L}\p{N} '-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    const clauses = [name && `display_name.ilike.*${name}*`, digits.length >= 3 && `phone_e164.like.*${digits}*`].filter(Boolean);
    if (clauses.length) query = query.or(clauses.join(","));
  }

  switch (filters.segment) {
    case "regulars":
      query = query.gte("counted_visits", 2).gte("last_visit_at", lapsedCutoff());
      break;
    case "new":
      query = query.lt("counted_visits", 2).gte("created_at", new Date(Date.now() - LAPSED_DAYS * 86_400_000).toISOString());
      break;
    case "at-risk":
      query = query.lt("last_visit_at", lapsedCutoff());
      break;
    case "opted-in":
      query = query.eq("marketing_opt_in", true);
      break;
  }

  return query.order("last_visit_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false });
}

export function parseFilters(sp: Record<string, string | string[] | undefined>): CustomerFilters & { page: number } {
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const segment = one(sp.segment);
  const page = Number(one(sp.page) ?? 1);
  return {
    q: one(sp.q)?.slice(0, 80),
    segment: SEGMENTS.includes(segment as Segment) ? (segment as Segment) : "all",
    page: Number.isInteger(page) && page > 0 ? Math.min(page, 10_000) : 1,
  };
}
