import { NextResponse, type NextRequest } from "next/server";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { customersQuery, parseFilters } from "@/lib/customers/queries";
import { createLogger } from "@/lib/logger";
import { formatPkMobile } from "@/lib/phone";
import { csvCell as cell } from "@/lib/csv";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("customers.export");

const BATCH = 1000;
const MAX_ROWS = 50_000;

/** CSV of the filtered customer list (Pro, owners and managers). */
export async function GET(request: NextRequest, { params }: RouteContext<"/app/[org]/customers/export">) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const requestId = request.headers.get("x-request-id") ?? undefined;

  if (!ctx.can.exportCustomers) return new NextResponse("Not allowed", { status: 403 });
  const usage = await getPlanUsage(orgId);
  if (usage.plan !== "pro") return NextResponse.redirect(new URL(`/app/${org}/billing`, request.url));

  const filters = parseFilters(Object.fromEntries(request.nextUrl.searchParams));
  const done = log.time("export", { orgId, userId: ctx.user.id, requestId, ...filters });

  const supabase = await createClient();
  const lines = [
    ["Name", "Phone", "Stamped visits", "All visits", "Total spend (PKR)", "Last visit", "Joined", "WhatsApp opt-in"].join(","),
  ];
  for (let from = 0; from < MAX_ROWS; from += BATCH) {
    const { data, error } = await customersQuery(supabase, orgId, filters).range(from, from + BATCH - 1);
    if (error) {
      log.error("export query failed", { orgId, requestId, error });
      return new NextResponse("Export failed", { status: 500 });
    }
    for (const c of data) {
      lines.push(
        [
          c.display_name,
          formatPkMobile(c.phone_e164),
          c.counted_visits,
          c.total_visits,
          (c.total_spend_minor / 100).toFixed(2),
          c.last_visit_at?.slice(0, 10),
          c.created_at.slice(0, 10),
          c.marketing_opt_in ? "yes" : "no",
        ]
          .map(cell)
          .join(","),
      );
    }
    if (data.length < BATCH) break;
  }

  const rows = lines.length - 1;
  const { error: auditError } = await supabase.rpc("record_customer_export", { p_org: orgId, p_rows: rows });
  if (auditError) log.warn("could not audit export", { orgId, requestId, error: auditError });
  done({ rows });

  const date = new Date().toISOString().slice(0, 10);
  // BOM so Excel opens UTF-8 (Urdu names) correctly.
  return new NextResponse(`﻿${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${org}-customers-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
