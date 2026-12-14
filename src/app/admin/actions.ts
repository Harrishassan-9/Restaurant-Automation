"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

const log = createLogger("admin.actions");
const uuid = z.uuid();

async function audit(orgId: string | null, actorId: string, action: string, newValues: Record<string, Json>) {
  await createAdminClient().from("audit_logs").insert({
    organization_id: orgId,
    actor_user_id: actorId,
    actor_type: "platform_admin",
    action,
    entity_type: orgId ? "organization" : "contact_message",
    entity_id: orgId ?? (typeof newValues.id === "string" ? newValues.id : null),
    new_values: newValues,
  });
}

/** Comp or revoke Pro without Stripe (pilots, support). Stripe-managed subscriptions should be changed in Stripe. */
export async function setRestaurantPlan(orgId: string, plan: "pro" | "starter"): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "set_plan", orgId, plan, adminId: admin.id, requestId: await getRequestId() });
  if (!uuid.safeParse(orgId).success) return fail("Invalid restaurant");

  const { error } = await createAdminClient()
    .from("subscriptions")
    .update({ plan, status: plan === "pro" ? "active" : "canceled" })
    .eq("organization_id", orgId);
  if (error) {
    l.error("could not change plan", { error });
    return fail("Couldn't change the plan.");
  }
  await audit(orgId, admin.id, plan === "pro" ? "admin.plan.granted" : "admin.plan.revoked", { plan });
  l.info("plan changed by admin");
  revalidatePath("/admin", "layout");
  return ok(null);
}

export async function setRestaurantStatus(orgId: string, status: "active" | "suspended"): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  const l = log.child({ action: "set_status", orgId, status, adminId: admin.id, requestId: await getRequestId() });
  if (!uuid.safeParse(orgId).success) return fail("Invalid restaurant");

  const { error } = await createAdminClient().from("organizations").update({ status }).eq("id", orgId);
  if (error) {
    l.error("could not change status", { error });
    return fail("Couldn't change the status.");
  }
  await audit(orgId, admin.id, status === "suspended" ? "admin.restaurant.suspended" : "admin.restaurant.reactivated", { status });
  l.info("status changed by admin");
  revalidatePath("/admin", "layout");
  return ok(null);
}

export async function resolveMessage(id: string): Promise<ActionResult<null>> {
  const admin = await requirePlatformAdmin();
  if (!uuid.safeParse(id).success) return fail("Invalid message");
  const { error } = await createAdminClient()
    .from("contact_messages")
    .update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: admin.id })
    .eq("id", id);
  if (error) {
    log.error("could not resolve message", { id, error });
    return fail("Couldn't update the message.");
  }
  await audit(null, admin.id, "admin.message.resolved", { id });
  revalidatePath("/admin/messages");
  return ok(null);
}
