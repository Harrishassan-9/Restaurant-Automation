"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { isoDaysAgo } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { createLogger } from "@/lib/logger";
import { getAudience, messageBody } from "@/lib/messaging/campaigns";
import { deliver } from "@/lib/messaging/whatsapp";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("messages.actions");

/** Sends a WhatsApp campaign to the current audience. Pro, owners and managers, once a day per kind. */
export async function sendCampaign(slug: string, kind: "nudge" | "winback"): Promise<ActionResult<{ sent: number; failed: number; dev: number }>> {
  const ctx = await requireRestaurant(slug);
  const l = log.child({ action: "campaign", kind, slug, userId: ctx.user.id, requestId: await getRequestId() });
  if (!z.enum(["nudge", "winback"]).safeParse(kind).success) return fail("Unknown campaign.");
  if (!ctx.can.exportCustomers) return fail("Only owners and managers can send messages.");
  const orgId = ctx.restaurant.organization_id;

  const [usage, program] = await Promise.all([getPlanUsage(orgId), getCurrentProgram(orgId)]);
  if (usage.plan !== "pro") return fail("WhatsApp campaigns come with Pro.", { code: "upgrade" });
  if (!program) return fail("Set up your loyalty card first.");

  const supabase = await createClient();
  const { count: today } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", orgId)
    .eq("kind", kind)
    .gte("created_at", isoDaysAgo(1));
  if ((today ?? 0) > 0) return fail("This campaign already went out in the last 24 hours.", { code: "throttled" });

  const audience = await getAudience(supabase, orgId, kind);
  if (!audience.length) return fail("Nobody to message right now. Only guests who opted in to WhatsApp are included.");

  const done = l.time("deliver", { recipients: audience.length });
  // Written with the service role inside deliver(), after the role, plan and consent checks above.
  const totals = await deliver(
    audience.map((r) => ({
      organizationId: orgId,
      customerId: r.customerId,
      phone: r.phone,
      kind,
      body: messageBody(kind, ctx.restaurant.name, program.reward_title, r),
      params: [ctx.restaurant.name, kind === "nudge" ? program.reward_title : `${r.stamps}/${r.required}`],
      createdBy: ctx.user.id,
    })),
  );
  done(totals);
  revalidatePath(`/app/${slug}/messages`);
  return ok(totals);
}
