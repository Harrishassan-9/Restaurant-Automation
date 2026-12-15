import { NextResponse, type NextRequest } from "next/server";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { InvoiceDocument, loadInvoice } from "@/lib/pdf/invoice";
import { pdfResponse } from "@/lib/pdf/report";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("orders.invoice");

/** Staff download of a closed order's tax invoice (RLS: staff of that branch). */
export async function GET(request: NextRequest, { params }: RouteContext<"/app/[org]/orders/[id]/invoice">) {
  const { org, id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found", { status: 404 });
  const ctx = await requireRestaurant(org);
  const requestId = request.headers.get("x-request-id") ?? undefined;
  try {
    const data = await loadInvoice(await createClient(), id);
    if (!data) return new NextResponse("Not found", { status: 404 });
    log.info("invoice downloaded", { orderId: id, invoiceNo: data.order.invoiceNo, userId: ctx.user.id, requestId });
    return await pdfResponse(<InvoiceDocument d={data} />, `${data.order.invoiceNo}.pdf`);
  } catch (err) {
    log.error("invoice render failed", { orderId: id, requestId, error: err });
    return new NextResponse("Couldn't create the invoice", { status: 500 });
  }
}
