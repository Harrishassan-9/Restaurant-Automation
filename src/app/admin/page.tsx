import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/misc";
import { getPlatformStats, listRestaurants } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { RestaurantTable } from "./restaurant-table";

export const metadata: Metadata = { title: "Overview" };

export default async function AdminOverview() {
  await requirePlatformAdmin();
  const [stats, recent] = await Promise.all([getPlatformStats(), listRestaurants(null, 1, 8)]);
  const mrr = `$${(stats.mrr_minor / 100).toLocaleString("en-US")}`;

  const cards = [
    { label: "Restaurants", value: stats.restaurants, sub: `+${stats.restaurants_7d} this week` },
    { label: "Live (paying)", value: stats.live, sub: `${stats.past_due} past due · ${stats.suspended} suspended` },
    { label: "MRR", value: mrr, sub: `ARR $${((stats.mrr_minor * 12) / 100).toLocaleString("en-US")}` },
    { label: "Guests", value: stats.guests, sub: `${stats.visits_7d} visits this week` },
    { label: "Rewards (30d)", value: stats.rewards_30d, sub: "unlocked across all restaurants" },
    { label: "Open messages", value: stats.open_messages, sub: "contact & support", href: "/admin/messages" },
  ];

  return (
    <div className="grid gap-8 animate-fade-up">
      <PageHeader title="Platform overview" description="Every restaurant on Regulars, at a glance." />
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
