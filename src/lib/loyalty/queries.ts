import "server-only";
import { cache } from "react";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("loyalty.queries");

export const getCurrentProgram = cache(async (organizationId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("loyalty_programs")
    .select("id, version, visits_required, window_days, min_spend_minor, reward_title, reward_description, reward_validity_days, created_at")
    .eq("organization_id", organizationId)
    .eq("is_current", true)
    .maybeSingle();
  if (error) {
    log.error("could not load program", { organizationId, error });
    throw error;
  }
  return data;
});

export type Program = NonNullable<Awaited<ReturnType<typeof getCurrentProgram>>>;
