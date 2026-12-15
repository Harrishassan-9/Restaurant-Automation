import { NextResponse, type NextRequest } from "next/server";
import { getGuestDinerId } from "@/lib/guest/session";
import { createLogger } from "@/lib/logger";
import { InvoiceDocument, loadInvoice } from "@/lib/pdf/invoice";
import { pdfResponse } from "@/lib/pdf/report";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("guest.invoice");

/**
 * A guest's own invoice. The device cookie identifies the diner; the order
 * must be theirs and belong to this branch, otherwise it's a plain 404
 * (no hint that the order exists).
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/r/[code]/invoice/[id]">) {
  const { code, id } = await params;
  const notFound = () => new NextResponse("Not found", { status: 404 });
  if (!/^[a-z0-9]{6,20}$/.test(code) || !/^[0-9a-f-]{36}$/i.test(id)) return notFound();

  const dinerId = await getGuestDinerId();
  if (!dinerId) return notFound();

  const admin = createAdminClient();
  const { data: owned } = await admin
    .from("orders")
    .select("id, branches!inner(public_code)")
    .eq("id", id)
    .eq("diner_id", dinerId)
    .eq("branches.public_code", code)
    .maybeSingle();
  if (!owned) {
    log.warn("guest invoice denied", { orderId: id, requestId: request.headers.get("x-request-id") ?? undefined });
    return notFound();
  }

  try {
    const data = await loadInvoice(admin, id);
    if (!data) return notFound();
    return await pdfResponse(<InvoiceDocument d={data} />, `${data.order.invoiceNo}.pdf`);
  } catch (err) {
    log.error("guest invoice render failed", { orderId: id, error: err });
    return new NextResponse("Couldn't create the invoice", { status: 500 });
  }
}
