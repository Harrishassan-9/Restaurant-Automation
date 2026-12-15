import { NextResponse, type NextRequest } from "next/server";
import { listInvoices } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { toCsv } from "@/lib/csv";
import { createLogger } from "@/lib/logger";

const log = createLogger("admin.revenue.export");

export async function GET(request: NextRequest) {
  const admin = await requirePlatformAdmin();
  const requestId = request.headers.get("x-request-id") ?? undefined;
  try {
    const invoices = await listInvoices(1000);
    const csv = toCsv(
      ["Invoice", "Restaurant", "Status", "Amount due", "Amount paid", "Currency", "Paid at", "Created", "PDF"],
      invoices.map((i) => [
        i.number ?? i.id,
        i.organizations?.name,
        i.status,
        (i.amount_due_minor / 100).toFixed(2),
        (i.amount_paid_minor / 100).toFixed(2),
        i.currency,
        i.paid_at?.slice(0, 10),
        i.created_at.slice(0, 10),
        i.invoice_pdf,
      ]),
    );
    log.info("invoices exported", { rows: invoices.length, adminId: admin.id, requestId });
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="regulars-invoices-${new Date().toISOString().slice(0, 10)}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    log.error("invoice export failed", { requestId, error: err });
    return new NextResponse("Export failed", { status: 500 });
  }
}
