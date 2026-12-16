import { ArrowRight, CircleDollarSign, HeartHandshake, Store } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/misc";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { getAdminDaily, getRevenueMonthly } from "@/lib/admin/queries";
import { formatMoney } from "@/lib/format";
import { VisitsTrend } from "./admin-charts";
import { ActivityFeed, PipelineCard, TaskList } from "@/components/dashboard/dashboard";
import { Greeting, LocalTime, SetupStrip } from "@/components/dashboard/dashboard-client";
import { PageSkeleton } from "./page-skeleton";
import { RestaurantTable } from "./restaurant-table";

export const metadata: Metadata = { title: "Overview" };

const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const compactUsd = (minor: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(minor / 100);
const num = (n: number) => n.toLocaleString("en-US");
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminOverview() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminOverviewContent />
    </Suspense>
  );
}

async function AdminOverviewContent() {
  // The snapshot runs the admin check; service-role reads only start after it.
  const snap = await getAdminSnapshot();
  const [daily, revenue] = await Promise.all([getAdminDaily(30), getRevenueMonthly(6)]);
  const { stats, rows, tasks, setup, feed } = snap;

  const setUp = rows.filter((r) => r.onboarding_completed).length;
  const visits30 = sum(daily.map((d) => d.visits));
  const newGuests30 = sum(daily.map((d) => d.new_guests));
  const today = daily.at(-1);
  const thisMonth = Number(revenue.at(-1)?.revenue_minor ?? 0);
  const paying = Math.max(0, stats.live - stats.past_due);

  const summary =
    tasks.length === 0
      ? `Nothing needs you right now, and ${pluralLive(stats.live)}.`
      : `${tasks.length} ${tasks.length === 1 ? "thing needs" : "things need"} you, and ${pluralLive(stats.live)}.`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Greeting name={snap.admin.name} />
          <p className="mt-1 text-[15px] text-muted">{summary}</p>
        </div>
        <LocalTime />
      </div>

      <SetupStrip items={setup} />

      <div className="grid gap-4 lg:grid-cols-3">
        <PipelineCard
          icon={Store}
          color="var(--brand)"
          label="Acquire"
          info="Restaurants that registered, finished the guided setup, and went live on Pro."
          link={{ href: "/admin/restaurants", label: "All restaurants" }}
          value={num(stats.restaurants)}
          sub={`registered, ${stats.restaurants_7d > 0 ? `+${stats.restaurants_7d}` : "none"} this week`}
          spark={daily.map((d) => rows.filter((r) => r.created_at.slice(0, 10) <= d.day).length)}
          sparkEmpty="No restaurants yet"
          rows={[
            { label: "Registered", value: stats.restaurants, hint: "Every restaurant that signed up, paid or not." },
            { label: "Finished setup", value: setUp, hint: "Completed the guided setup: card design, rewards and first branch." },
            { label: "Live on Pro", value: stats.live, hint: "Paying $199 a month, so guests can join their card." },
            { label: "Suspended", value: stats.suspended, hint: "Turned off by a platform admin. Guests and staff can't use them." },
          ]}
        />
        <PipelineCard
          icon={HeartHandshake}
          color="var(--accent)"
          label="Engage"
          info="Guests coming back: bills stamped on loyalty cards across every restaurant."
          link={{ href: "/admin/restaurants?filter=live", label: "Live restaurants" }}
          value={num(visits30)}
          sub="visits stamped in 30 days"
          spark={daily.map((d) => d.visits)}
          sparkEmpty="No visits yet"
          rows={[
            { label: "Guests on cards", value: stats.guests, hint: "Diners who joined a loyalty card at any restaurant." },
            { label: "New guests, 30d", value: newGuests30, hint: "Joined a card in the last 30 days." },
            { label: "Visits, 7d", value: stats.visits_7d, hint: "Bills stamped in the last 7 days." },
            { label: "Rewards, 30d", value: stats.rewards_30d, hint: "Rewards earned in the last 30 days." },
          ]}
        />
        <PipelineCard
          icon={CircleDollarSign}
          color="var(--success)"
          label="Revenue"
          info="Monthly recurring revenue from Pro subscriptions ($199 per restaurant) and what Stripe collected."
          link={{ href: "/admin/revenue", label: "Invoices" }}
          value={usd(stats.mrr_minor)}
          sub={`MRR · ${compactUsd(stats.mrr_minor * 12)} ARR · ${usd(thisMonth)} collected this month`}
          spark={revenue.map((m) => Number(m.revenue_minor))}
          sparkEmpty="No payments yet"
          rows={[
            { label: "Paying", value: paying, hint: "Live on Pro with payments up to date." },
            { label: "Past due", value: stats.past_due, hint: "Stripe couldn't collect the last payment. Shown in Needs you." },
            { label: "Not live yet", value: Math.max(0, stats.restaurants - stats.live), hint: "Registered but not paying yet, so guests can't join." },
          ]}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="flex flex-col xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div className="flex items-baseline gap-2">
              <p className="font-semibold">Activity</p>
              <span className="text-[13px] text-muted">Bills stamped across every restaurant</span>
            </div>
            <div className="flex items-center gap-4 text-[13px] text-muted">
              <span className="font-medium text-ink">Today</span>
              <span>
                <span className="font-semibold tabular-nums text-ink">{num(today?.visits ?? 0)}</span> visits
              </span>
              <span>
                <span className="font-semibold tabular-nums text-ink">{num(today?.new_guests ?? 0)}</span> new guests
              </span>
              <span>
                <span className="font-semibold tabular-nums text-ink">{num(today?.rewards ?? 0)}</span> rewards
              </span>
            </div>
          </div>
          <ActivityFeed
              items={feed.map((f) => ({ id: f.id, at: f.at, who: f.guest, what: `at ${f.restaurant}`, amount: f.billMinor > 0 ? formatMoney(f.billMinor) : "Stamped", reward: f.reward }))}
              empty="No bills stamped yet. They appear here the moment a cashier stamps one."
            />
        </Card>

        <TaskList
          tasks={tasks}
          className="xl:col-span-2"
          info="Past-due payments, unanswered messages, restaurants stuck before going live and live restaurants with no visits for a week."
          allClear="No overdue payments, stalled sign-ups, quiet restaurants or unanswered messages."
        />
      </div>

      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="font-semibold">Visits, last 30 days</p>
            <p className="mt-0.5 text-[13px] text-muted">Bills stamped across every restaurant, the clearest sign the product is used.</p>
          </div>
          <p className="text-2xl font-semibold tabular-nums">{num(visits30)}</p>
        </div>
        <VisitsTrend days={daily} />
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="font-semibold">Newest restaurants</p>
          <Link href="/admin/restaurants" className="inline-flex items-center gap-1 text-[13px] font-medium text-muted hover:text-ink">
            All restaurants <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <RestaurantTable rows={rows.slice(0, 6)} />
      </Card>
    </div>
  );
}

const pluralLive = (n: number) => `${n} ${n === 1 ? "restaurant is" : "restaurants are"} live`;
