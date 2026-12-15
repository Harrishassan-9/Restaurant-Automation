"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getBoard, type BoardOrder } from "@/lib/orders/queries";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";

const baseLog = createLogger("orders.actions");
const STATUSES = ["accepted", "ready", "served", "cancelled"] as const;
const METHODS = ["cash", "card", "raast", "easypaisa", "jazzcash"] as const;

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const log = baseLog.child({ action, slug, branchId: ctx.branch.id, userId: ctx.user.id, requestId: await getRequestId() });
  return { ctx, log, supabase: await createClient() };
}

/** Polled by the board every few seconds. */
export async function refreshBoard(slug: string): Promise<ActionResult<BoardOrder[]>> {
  const ctx = await requireRestaurant(slug);
  try {
    return ok(await getBoard(ctx.restaurant.organization_id, ctx.branch.id));
  } catch {
    return fail("Couldn't refresh orders.");
  }
}

export async function setOrderStatus(slug: string, input: { orderId: string; status: (typeof STATUSES)[number]; reason?: string }): Promise<ActionResult<null>> {
  const { log, supabase } = await context(slug, "status");
  const parsed = z.object({ orderId: z.uuid(), status: z.enum(STATUSES), reason: z.string().trim().max(200).optional() }).safeParse(input);
  if (!parsed.success) return fail("Invalid request.");
  const { error } = await supabase.rpc("staff_set_order_status", {
    p_order: parsed.data.orderId,
    p_status: parsed.data.status,
    p_reason: parsed.data.reason ?? undefined,
  });
  if (error) {
    log.warn("status change rejected", { ...parsed.data, error });
    if (error.hint === "reason_required") return fail("Add a short reason to cancel.", { fieldErrors: { reason: "Say briefly why" } });
    if (error.hint === "order_finished") return fail("This order is already finished.");
    return fail("Couldn't update the order.");
  }
  log.info("order status changed", parsed.data);
  revalidatePath(`/app/${slug}/orders`);
  return ok(null);
}

export async function closeOrder(
  slug: string,
  input: { orderId: string; method: (typeof METHODS)[number]; stamp: boolean },
): Promise<ActionResult<{ invoiceNo: string; totalMinor: number; stamped: string | null }>> {
  const { log, supabase } = await context(slug, "close");
  const parsed = z.object({ orderId: z.uuid(), method: z.enum(METHODS), stamp: z.boolean() }).safeParse(input);
  if (!parsed.success) return fail("Invalid request.");
  const done = log.time("staff_close_order", parsed.data);
  const { data, error } = await supabase.rpc("staff_close_order", { p_order: parsed.data.orderId, p_method: parsed.data.method, p_stamp: parsed.data.stamp });
  if (error) {
    log.warn("close rejected", { ...parsed.data, error });
    if (error.hint === "order_finished") return fail("This order is already closed.");
    return fail("Couldn't close the bill. Please try again.");
  }
  const res = data as { invoice_no: string; total_minor: number; visit: { result: string } | null };
  done({ invoiceNo: res.invoice_no });
  revalidatePath(`/app/${slug}`, "layout");
  return ok({ invoiceNo: res.invoice_no, totalMinor: res.total_minor, stamped: res.visit?.result ?? null });
}
