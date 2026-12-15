import { NextResponse, type NextRequest } from "next/server";
import { getPlatformStats, getRevenueMonthly, listRestaurants, type PlanFilter, type RestaurantRow } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { toCsv } from "@/lib/csv";
import { createLogger } from "@/lib/logger";
import { BarChartPdf, KpiGrid, ReportDocument, Section, TablePdf, pdfResponse } from "@/lib/pdf/report";
import { formatPkMobile } from "@/lib/phone";

const log = createLogger("admin.export");

const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const date = (iso: string | null) => (iso ? iso.slice(0, 10) : "");
const status = (r: RestaurantRow) =>
  r.status === "suspended" ? "Suspended" : r.plan === "pro" && r.subscription_status !== "canceled" ? (r.subscription_status === "past_due" ? "Past due" : "Live") : "Not paid";

/** All restaurants (respecting the list's search/filter) as CSV or a PDF platform report. */
export async function GET(request: NextRequest) {
  const admin = await requirePlatformAdmin();
  const sp = request.nextUrl.searchParams;
  const format = sp.get("format") === "pdf" ? "pdf" : "csv";
  const q = sp.get("q")?.trim().slice(0, 80) || null;
  const filter = (["all", "live", "unpaid"].includes(sp.get("filter") ?? "") ? sp.get("filter") : "all") as PlanFilter;
  const requestId = request.headers.get("x-request-id") ?? undefined;
  const done = log.time("export", { format, q, filter, adminId: admin.id, requestId });

  try {
    const { rows } = await listRestaurants(q, 1, 1000, filter);
    const stamp = new Date().toISOString().slice(0, 10);

    if (format === "csv") {
      const csv = toCsv(
        ["Restaurant", "Slug", "City", "Status", "Owner", "Owner email", "Owner phone", "Restaurant phone", "Branches", "Team", "Guests", "Visits 30d", "Rewards 30d", "Revenue (USD)", "Last visit", "Registered"],
        rows.map((r) => [
          r.name,
          r.slug,
          r.city,
          status(r),
          r.owner_name,
          r.owner_email,
          r.owner_phone ? formatPkMobile(r.owner_phone) : "",
          r.phone ? formatPkMobile(r.phone) : "",
          r.branches,
          r.team,
          r.members,
          r.visits_30d,
          r.rewards_30d,
          (Number(r.revenue_minor) / 100).toFixed(2),
          date(r.last_visit_at),
          date(r.created_at),
        ]),
      );
      done({ rows: rows.length });
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="regulars-restaurants-${stamp}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const [stats, revenue] = await Promise.all([getPlatformStats(), getRevenueMonthly(12)]);
    const monthLabel = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
    const res = await pdfResponse(
      <ReportDocument
        landscape
        title="Platform report"
        subtitle={`${stats.restaurants} restaurants · ${stats.live} live${q ? ` · search "${q}"` : ""}${filter !== "all" ? ` · ${filter}` : ""}`}
        meta={[`Prepared for ${admin.email}`]}
      >
        <Section title="Key numbers">
          <KpiGrid
            items={[
              { label: "MRR", value: usd(stats.mrr_minor), sub: `ARR ${usd(stats.mrr_minor * 12)}` },
              { label: "Live restaurants", value: String(stats.live), sub: `${stats.past_due} past due` },
              { label: "Guests", value: stats.guests.toLocaleString("en-US"), sub: `${stats.visits_7d} visits this week` },
              { label: "Registered", value: String(stats.restaurants), sub: `+${stats.restaurants_7d} this week` },
            ]}
          />
        </Section>
        <Section title="Collected revenue, last 12 months (USD)">
          <BarChartPdf labels={revenue.map((m) => monthLabel(m.month))} series={[{ label: "Revenue", values: revenue.map((m) => Number(m.revenue_minor) / 100) }]} />
        </Section>
        <Section title="Restaurants">
          <TablePdf
            columns={[
              { header: "Restaurant", width: "17%", value: (r: RestaurantRow) => `${r.name}${r.city ? `, ${r.city}` : ""}` },
              { header: "Contact", width: "22%", value: (r) => [r.owner_name, r.owner_email].filter(Boolean).join(" · ") },
              { header: "Phone", width: "10%", value: (r) => (r.owner_phone ?? r.phone ? formatPkMobile((r.owner_phone ?? r.phone)!) : "—") },
              { header: "Status", width: "8%", value: status },
              { header: "Guests", width: "7%", align: "right", value: (r) => String(r.members) },
              { header: "Visits 30d", width: "8%", align: "right", value: (r) => String(r.visits_30d) },
              { header: "Rewards 30d", width: "9%", align: "right", value: (r) => String(r.rewards_30d) },
              { header: "Revenue", width: "8%", align: "right", value: (r) => usd(Number(r.revenue_minor)) },
              { header: "Registered", width: "11%", align: "right", value: (r) => date(r.created_at) },
            ]}
            rows={rows}
            empty="No restaurants match these filters."
          />
        </Section>
      </ReportDocument>,
      `regulars-platform-report-${stamp}.pdf`,
    );
    done({ rows: rows.length });
    return res;
  } catch (err) {
    log.error("admin export failed", { format, requestId, error: err });
    return new NextResponse("Export failed", { status: 500 });
  }
}
