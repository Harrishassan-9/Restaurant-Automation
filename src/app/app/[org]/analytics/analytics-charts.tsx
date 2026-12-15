"use client";

import { BarChart, SplitBar, TrendChart, type Datum } from "@/components/charts/charts";
import { Card } from "@/components/ui/misc";
import type { Analytics } from "@/lib/dashboard/analytics";

const short = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
const long = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));

const rupeesCompact = (minor: number) => {
  const r = minor / 100;
  return r >= 100_000 ? `Rs ${(r / 100_000).toFixed(r >= 1_000_000 ? 0 : 1)}L` : r >= 1000 ? `Rs ${Math.round(r / 1000)}k` : `Rs ${Math.round(r)}`;
};

export function AnalyticsCharts({ analytics }: { analytics: Analytics }) {
  const { days, weekday, mix } = analytics;

  const guests: Datum[] = days.map((d) => ({
    label: long(d.day),
    short: short(d.day),
    values: { returning: d.returning_guests, new: d.new_members },
  }));
  const spend: Datum[] = days.map((d) => ({ label: long(d.day), short: short(d.day), values: { spend: Number(d.spend_minor) } }));
  const rewards: Datum[] = days.map((d) => ({ label: long(d.day), short: short(d.day), values: { redeemed: d.rewards_redeemed } }));
  const busiest = weekday.reduce((a, b) => (b.avgVisits > a.avgVisits ? b : a), weekday[0]!);
  const week: Datum[] = weekday.map((w) => ({ label: w.day, values: { visits: Math.round(w.avgVisits * 10) / 10 } }));

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Who's coming in"
          caption="Returning guests are members who'd been before. New are first-time joins from your QR."
        >
          <BarChart
            title={`Returning and new guests per day, last ${analytics.range} days`}
            data={guests}
            series={[
              { key: "returning", label: "Returning guests", color: "var(--brand)" },
              { key: "new", label: "New members", color: "var(--accent)" },
            ]}
          />
        </ChartCard>
        <ChartCard title="Bills recorded on the card" caption="Total of every bill your cashiers stamped, per day.">
          <TrendChart
            title={`Bill totals per day, last ${analytics.range} days`}
            data={spend}
            series={[{ key: "spend", label: "Bills", color: "var(--brand)" }]}
            format={rupeesCompact}
          />
        </ChartCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <ChartCard title="Busiest days" caption={busiest.avgVisits > 0 ? `${busiest.day} is your busiest day on average.` : "Average visits by weekday."}>
          <BarChart
            title="Average visits by day of the week"
            data={week}
            series={[{ key: "visits", label: "Average visits", color: "var(--brand)" }]}
            height={180}
            format={(n) => (Number.isInteger(n) ? String(n) : n.toFixed(1))}
          />
        </ChartCard>
        <ChartCard title="Rewards redeemed" caption="Each one is a guest who came back for their reward.">
          <BarChart title="Rewards redeemed per day" data={rewards} series={[{ key: "redeemed", label: "Redeemed", color: "var(--brand)" }]} height={180} />
        </ChartCard>
        <ChartCard title="Your guest mix" caption="Every loyalty member, by where they are today.">
          <SplitBar
            parts={[
              { label: "Regulars (2+ visits, active)", value: mix.regulars, color: "var(--brand)" },
              { label: "New (1 visit this month)", value: mix.newGuests, color: "var(--accent)" },
              { label: "At risk (30+ days away)", value: mix.atRisk, color: "var(--warning)" },
              { label: "Joined, no visit yet", value: mix.notYet, color: "var(--line-strong)" },
            ]}
          />
        </ChartCard>
      </div>
    </div>
  );
}

function ChartCard({ title, caption, children }: { title: string; caption: string; children: React.ReactNode }) {
  return (
    <Card className="p-5">
      <p className="font-semibold">{title}</p>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{caption}</p>
      {children}
    </Card>
  );
}
