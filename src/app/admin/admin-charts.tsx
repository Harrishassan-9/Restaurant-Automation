"use client";

import { BarChart, TrendChart, type Datum } from "@/components/charts/charts";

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

export function SignupsChart({ days }: { days: { day: string; new_restaurants: number }[] }) {
  const data: Datum[] = days.map((d) => ({ label: dayLong(d.day), short: dayShort(d.day), values: { r: d.new_restaurants } }));
  return <BarChart title="New restaurants per day" data={data} series={[{ key: "r", label: "New restaurants", color: "var(--brand)" }]} height={180} />;
}

export function GuestsChart({ days }: { days: { day: string; new_guests: number }[] }) {
  const data: Datum[] = days.map((d) => ({ label: dayLong(d.day), short: dayShort(d.day), values: { g: d.new_guests } }));
  return <BarChart title="New guests per day" data={data} series={[{ key: "g", label: "New guests", color: "var(--accent)" }]} height={180} />;
}

export function RevenueChart({ months, height = 240 }: { months: { month: string; revenue_minor: number }[]; height?: number }) {
  const data: Datum[] = months.map((m) => ({ label: monthLong(m.month), short: monthShort(m.month), values: { rev: Number(m.revenue_minor) } }));
  return <BarChart title="Collected revenue per month" data={data} series={[{ key: "rev", label: "Revenue", color: "var(--brand)" }]} height={height} format={usd} />;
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
