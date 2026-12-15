import { NextResponse, type NextRequest } from "next/server";
import { requireRestaurant } from "@/lib/auth/session";
import { dayLabel, delta, getAnalytics, parseRange } from "@/lib/dashboard/analytics";
import { toCsv } from "@/lib/csv";
import { formatDate, formatMoney } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { BarChartPdf, KpiGrid, Note, ReportDocument, Section, TablePdf, pdfResponse } from "@/lib/pdf/report";
import { formatPkMobile } from "@/lib/phone";

const log = createLogger("analytics.export");

const pct = (n: number | null) => (n === null ? "new" : `${n > 0 ? "+" : ""}${n}% vs previous`);

/** Analytics as CSV (one row per day) or a branded PDF report. */
export async function GET(request: NextRequest, { params }: RouteContext<"/app/[org]/analytics/export">) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.exportCustomers) return new NextResponse("Not allowed", { status: 403 });

  const range = parseRange(request.nextUrl.searchParams.get("days"));
  const format = request.nextUrl.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  const requestId = request.headers.get("x-request-id") ?? undefined;
  const done = log.time("export", { org, range, format, userId: ctx.user.id, requestId });

  try {
    const a = await getAnalytics(ctx.restaurant.organization_id, range);
    const date = new Date().toISOString().slice(0, 10);
    const filename = `${org}-analytics-${range}d-${date}`;

    if (format === "csv") {
      const csv = toCsv(
        ["Date", "Visits", "Stamped visits", "New members", "Returning guests", "Bill total (PKR)", "Rewards unlocked", "Rewards redeemed"],
        a.days.map((d) => [d.day, d.visits, d.stamped, d.new_members, d.returning_guests, (Number(d.spend_minor) / 100).toFixed(2), d.rewards_unlocked, d.rewards_redeemed]),
      );
      done({ rows: a.days.length });
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const c = a.current;
    const p = a.previous;
    const first = a.days[0]?.day;
    const last = a.days.at(-1)?.day;
    // Compact dd/mm so narrow chart columns never wrap.
    const labels = a.days.map((d) => `${d.day.slice(8, 10)}/${d.day.slice(5, 7)}`);

    const res = await pdfResponse(
      <ReportDocument
        title="Loyalty performance report"
        subtitle={`${ctx.restaurant.name} · last ${range} days`}
        meta={[first && last ? `${dayLabel(first, { day: "numeric", month: "short", year: "numeric" })} – ${dayLabel(last, { day: "numeric", month: "short", year: "numeric" })}` : ""]}
      >
        <Section title="Summary">
          <KpiGrid
            items={[
              { label: "Visits", value: c.visits.toLocaleString("en-PK"), sub: pct(delta(c.visits, p.visits)) },
              { label: "New members", value: c.newMembers.toLocaleString("en-PK"), sub: pct(delta(c.newMembers, p.newMembers)) },
              { label: "Bills on the card", value: formatMoney(c.spendMinor), sub: pct(delta(c.spendMinor, p.spendMinor)) },
              { label: "Rewards redeemed", value: String(c.rewardsRedeemed), sub: `${c.rewardsUnlocked} unlocked` },
            ]}
          />
        </Section>
        <Section title="Returning guests and new members per day">
          <BarChartPdf
            labels={labels}
            series={[
              { label: "Returning guests", values: a.days.map((d) => d.returning_guests) },
              { label: "New members", values: a.days.map((d) => d.new_members) },
            ]}
          />
        </Section>
        <Section title="Guest mix today">
          <KpiGrid
            items={[
              { label: "Regulars", value: String(a.mix.regulars), sub: "2+ visits, active" },
              { label: "New", value: String(a.mix.newGuests), sub: "1 visit this month" },
              { label: "At risk", value: String(a.mix.atRisk), sub: "30+ days away" },
              { label: "No visit yet", value: String(a.mix.notYet), sub: "joined only" },
            ]}
          />
        </Section>
        <Section title="Top regulars">
          <TablePdf
            columns={[
              { header: "#", width: "6%", value: (g: (typeof a.topGuests)[number]) => String(a.topGuests.indexOf(g) + 1) },
              { header: "Guest", width: "34%", value: (g) => g.name ?? formatPkMobile(g.phone) },
              { header: "Stamps", width: "15%", align: "right", value: (g) => String(g.visits) },
              { header: "Total spend", width: "22%", align: "right", value: (g) => formatMoney(g.spendMinor) },
              { header: "Last visit", width: "23%", align: "right", value: (g) => (g.lastVisitAt ? formatDate(g.lastVisitAt) : "—") },
            ]}
            rows={a.topGuests}
          />
        </Section>
        <Section title="Daily detail">
          <TablePdf
            columns={[
              { header: "Date", width: "22%", value: (d: (typeof a.days)[number]) => dayLabel(d.day, { weekday: "short", day: "numeric", month: "short" }) },
              { header: "Visits", width: "13%", align: "right", value: (d) => String(d.visits) },
              { header: "Stamped", width: "13%", align: "right", value: (d) => String(d.stamped) },
              { header: "New", width: "12%", align: "right", value: (d) => String(d.new_members) },
              { header: "Bills", width: "22%", align: "right", value: (d) => formatMoney(Number(d.spend_minor)) },
              { header: "Redeemed", width: "18%", align: "right", value: (d) => String(d.rewards_redeemed) },
            ]}
            rows={[...a.days].reverse()}
          />
        </Section>
        <Section title="Notes">
          <Note>
            {"Visits are bills your cashiers recorded against a guest's card. Returning guests had joined before that day. Bills on the card only include amounts entered at the stamp screen."}
          </Note>
        </Section>
      </ReportDocument>,
      `${filename}.pdf`,
    );
    done({ bytes: Number(res.headers.get("content-length") ?? 0) });
    return res;
  } catch (err) {
    log.error("analytics export failed", { org, format, requestId, error: err });
    return new NextResponse("Export failed", { status: 500 });
  }
}
