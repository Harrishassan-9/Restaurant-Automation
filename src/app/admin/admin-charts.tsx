"use client";

import { BarChart, SplitBar, TrendChart, type Datum } from "@/components/charts/charts";

const dayShort = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
const dayLong = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
const monthShort = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short" }).format(new Date(`${iso}T00:00:00Z`));
const monthLong = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${iso}T00:00:00Z`));
const usd = (minor: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: minor >= 1_000_000 ? "compact" : "standard", maximumFractionDigits: 0 }).format(minor / 100);

export function VisitsTrend({ days }: { days: { day: string; visits: number }[] }) {
  const data: Datum[] = days.map((d) => ({ label: dayLong(d.day), short: dayShort(d.day), values: { visits: d.visits } }));
  return <TrendChart title="Visits per day across all restaurants" data={data} series={[{ key: "visits", label: "Visits", color: "var(--brand)" }]} />;
}

export function RevenueChart({ months, height = 240 }: { months: { month: string; revenue_minor: number }[]; height?: number }) {
  const data: Datum[] = months.map((m) => ({ label: monthLong(m.month), short: monthShort(m.month), values: { rev: Number(m.revenue_minor) } }));
  return <BarChart title="Collected revenue per month" data={data} series={[{ key: "rev", label: "Revenue", color: "var(--brand)" }]} height={height} format={usd} empty="No paid invoices yet. Revenue appears here once Stripe collects a payment." />;
}

export function RestaurantActivity({ days }: { days: { day: string; returning_guests: number; new_members: number }[] }) {
  const data: Datum[] = days.map((d) => ({ label: dayLong(d.day), short: dayShort(d.day), values: { returning: d.returning_guests, new: d.new_members } }));
  return (
    <BarChart
      title="Returning guests and new members per day"
      data={data}
      series={[
        { key: "returning", label: "Returning guests", color: "var(--brand)" },
        { key: "new", label: "New members", color: "var(--accent)" },
      ]}
      height={200}
    />
  );
}

/** One measure per day as bars (new guests, rewards…). Colour is the measure's identity token. */
export function DailyBars({ days, label, color, title, empty, height = 200 }: { days: { day: string; value: number }[]; label: string; color: string; title: string; empty: string; height?: number }) {
  const data: Datum[] = days.map((d) => ({ label: dayLong(d.day), short: dayShort(d.day), values: { v: d.value } }));
  return <BarChart title={title} data={data} series={[{ key: "v", label, color }]} height={height} empty={empty} />;
}

/** Average visits per weekday over the selected range: when the platform is busiest. */
export function WeekdayBars({ days }: { days: { day: string; visits: number }[] }) {
  const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const totals = names.map(() => ({ sum: 0, n: 0 }));
  for (const d of days) {
    const i = (new Date(`${d.day}T00:00:00Z`).getUTCDay() + 6) % 7;
    totals[i]!.sum += d.visits;
    totals[i]!.n++;
  }
  const data: Datum[] = names.map((n, i) => ({ label: `${n}, average`, short: n, values: { v: totals[i]!.n ? Math.round(totals[i]!.sum / totals[i]!.n) : 0 } }));
  return <BarChart title="Average visits by weekday" data={data} series={[{ key: "v", label: "Average visits", color: "var(--brand)" }]} height={200} empty="No visits in this period yet." />;
}

export function PlanSplit({ live, pastDue, notLive }: { live: number; pastDue: number; notLive: number }) {
  return (
    <SplitBar
      parts={[
        { label: "Paying", value: live, color: "var(--brand)" },
        { label: "Past due", value: pastDue, color: "var(--danger)" },
        { label: "Not live yet", value: notLive, color: "var(--line-strong)" },
      ]}
    />
  );
}

/** Paid vs unpaid invoice totals (dollars). */
export function CollectionSplit({ paid, unpaid }: { paid: number; unpaid: number }) {
  const usd = (minor: number) => `$${Math.round(minor / 100).toLocaleString("en-US")}`;
  return (
    <SplitBar
      format={usd}
      parts={[
        { label: "Paid", value: paid, color: "var(--success)" },
        { label: "Unpaid", value: unpaid, color: "var(--danger)" },
      ]}
    />
  );
}
