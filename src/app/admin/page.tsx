import { ArrowRight, Download, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/misc";
import { getAdminDaily, getPlatformStats, getRevenueMonthly, listRestaurants } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { GuestsChart, RevenueChart, SignupsChart, VisitsTrend } from "./admin-charts";
import { RestaurantTable } from "./restaurant-table";

export const metadata: Metadata = { title: "Overview" };

const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export default async function AdminOverview() {
  await requirePlatformAdmin();
  const [stats, recent, daily, revenue] = await Promise.all([getPlatformStats(), listRestaurants(null, 1, 6), getAdminDaily(30), getRevenueMonthly(6)]);
  const thisMonth = Number(revenue.at(-1)?.revenue_minor ?? 0);
  const conversion = stats.restaurants ? Math.round((stats.live / stats.restaurants) * 100) : 0;

  const cards = [
    { label: "MRR", value: usd(stats.mrr_minor), sub: `ARR ${usd(stats.mrr_minor * 12)}`, href: "/admin/revenue" },
    { label: "Collected this month", value: usd(thisMonth), sub: "paid Stripe invoices", href: "/admin/revenue" },
    { label: "Live restaurants", value: stats.live, sub: `${conversion}% of registered · ${stats.past_due} past due`, href: "/admin/restaurants?filter=live" },
    { label: "Registered", value: stats.restaurants, sub: `+${stats.restaurants_7d} this week · ${stats.suspended} suspended`, href: "/admin/restaurants" },
    { label: "Guests", value: stats.guests.toLocaleString("en-US"), sub: `${stats.visits_7d.toLocaleString("en-US")} visits this week` },
    { label: "Open messages", value: stats.open_messages, sub: "contact & support", href: "/admin/messages" },
  ];

  return (
    <div className="grid gap-8 animate-fade-up">
      <PageHeader
        title="Platform overview"
        description="Revenue, growth and usage across every restaurant."
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <a href="/admin/restaurants/export?format=csv" download>
                <Download className="size-3.5" /> Restaurants CSV
              </a>
            </Button>
            <Button asChild size="sm">
              <a href="/admin/restaurants/export?format=pdf" download>
                <FileText className="size-3.5" /> Platform report PDF
              </a>
            </Button>
          </>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {cards.map((c) => {
          const body = (
            <Card className="h-full p-5 transition-colors hover:border-line-strong">
              <p className="text-[13px] text-muted">{c.label}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{c.value}</p>
              <p className="mt-1 text-xs text-subtle">{c.sub}</p>
            </Card>
          );
          return c.href ? (
            <Link key={c.label} href={c.href}>
              {body}
            </Link>
          ) : (
            <div key={c.label}>{body}</div>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="p-5">
          <p className="font-semibold">Visits, last 30 days</p>
          <p className="mb-4 mt-0.5 text-[13px] text-muted">Bills stamped across all restaurants: the clearest sign the product is used.</p>
          <VisitsTrend days={daily} />
        </Card>
        <Card className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">Revenue, last 6 months</p>
              <p className="mb-4 mt-0.5 text-[13px] text-muted">Collected from paid invoices.</p>
            </div>
            <Link href="/admin/revenue" className="text-[13px] font-medium text-brand hover:underline">
              Details
            </Link>
          </div>
          <RevenueChart months={revenue} />
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <p className="mb-4 font-semibold">New restaurants</p>
          <SignupsChart days={daily} />
        </Card>
        <Card className="p-5">
          <p className="mb-4 font-semibold">New guests</p>
          <GuestsChart days={daily} />
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="font-semibold">Newest restaurants</p>
          <Link href="/admin/restaurants" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand hover:underline">
            All restaurants <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <RestaurantTable rows={recent.rows} />
      </Card>
    </div>
  );
}
