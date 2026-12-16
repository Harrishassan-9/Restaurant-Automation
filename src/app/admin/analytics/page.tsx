import { ArrowDownRight, ArrowUpRight, CircleDollarSign, Gift, Stamp, UserPlus, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card } from "@/components/ui/misc";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { getAdminDaily, getRevenueMonthly } from "@/lib/admin/queries";
import { cn } from "@/lib/utils";
import { DailyBars, PlanSplit, RevenueChart, VisitsTrend, WeekdayBars } from "../admin-charts";
import { PageSkeleton } from "../page-skeleton";

export const metadata: Metadata = { title: "Analytics" };

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const num = (n: number) => n.toLocaleString("en-US");
const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
/** % change vs the previous period of the same length; null when there's nothing to compare. */
const delta = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 100) : null);

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminAnalytics(props: PageProps<"/admin/analytics">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminAnalyticsContent {...props} />
    </Suspense>
  );
}

async function AdminAnalyticsContent({ searchParams }: PageProps<"/admin/analytics">) {
  // The snapshot runs the admin check; service-role reads only start after it.
  const snap = await getAdminSnapshot();
  const sp = await searchParams;
  const range: Range = RANGES.includes(Number(sp.range) as Range) ? (Number(sp.range) as Range) : 30;
  const [both, revenue] = await Promise.all([getAdminDaily(range * 2), getRevenueMonthly(12)]);

  const prev = both.slice(0, both.length - range);
  const cur = both.slice(-range);
  const total = (rows: typeof both, key: "visits" | "new_guests" | "rewards" | "new_restaurants") => sum(rows.map((d) => d[key]));
  const visits = total(cur, "visits");
  const guests = total(cur, "new_guests");
  const rewards = total(cur, "rewards");
  const signups = total(cur, "new_restaurants");
  const collected = sum(revenue.slice(-Math.max(1, Math.round(range / 30))).map((m) => Number(m.revenue_minor)));

  const { stats, rows } = snap;
  const leaders = [...rows].sort((a, b) => b.visits_30d - a.visits_30d).slice(0, 8);
  const topVisits = Math.max(1, ...leaders.map((r) => r.visits_30d));
  const perRestaurant = stats.live > 0 ? Math.round(stats.guests / stats.live) : 0;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
          <p className="mt-1 text-sm text-muted">How the platform is growing and how much guests use it, compared with the previous {range} days.</p>
        </div>
        <nav aria-label="Time range" className="flex gap-1 rounded-lg border border-line bg-surface p-1">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin/analytics?range=${r}`}
              aria-current={r === range ? "page" : undefined}
              className={cn("rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors", r === range ? "bg-surface-2 text-ink" : "text-muted hover:text-ink")}
            >
              {r} days
            </Link>
          ))}
        </nav>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={Stamp} color="var(--brand)" label="Visits stamped" value={num(visits)} change={delta(visits, total(prev, "visits"))} />
        <Kpi icon={UserPlus} color="var(--accent)" label="New guests" value={num(guests)} change={delta(guests, total(prev, "new_guests"))} />
        <Kpi icon={Gift} color="var(--success)" label="Rewards granted" value={num(rewards)} change={delta(rewards, total(prev, "rewards"))} />
        <Kpi icon={CircleDollarSign} color="var(--brand)" label="MRR" value={usd(stats.mrr_minor)} note={`${usd(collected)} collected`} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Visits per day" sub="Bills stamped across every restaurant" value={num(visits)}>
          <VisitsTrend days={cur} />
        </ChartCard>
        <ChartCard title="Busiest days" sub="Average visits by weekday">
          <WeekdayBars days={cur} />
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="New guests per day" sub="Diners joining a loyalty card" value={num(guests)}>
          <DailyBars days={cur.map((d) => ({ day: d.day, value: d.new_guests }))} label="New guests" color="var(--accent)" title="New guests per day" empty="No new guests in this period yet." />
        </ChartCard>
        <ChartCard title="Rewards granted per day" sub="Guests completing a card" value={num(rewards)}>
          <DailyBars days={cur.map((d) => ({ day: d.day, value: d.rewards }))} label="Rewards" color="var(--success)" title="Rewards granted per day" empty="No rewards in this period yet." />
        </ChartCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard title="Revenue collected" sub="Paid Stripe invoices, last 12 months" value={usd(sum(revenue.map((m) => Number(m.revenue_minor))))}>
          <RevenueChart months={revenue} height={220} />
        </ChartCard>
        <Card className="flex flex-col">
          <div className="border-b border-line px-5 py-4">
            <p className="font-semibold">Busiest restaurants</p>
            <p className="mt-0.5 text-[13px] text-muted">Visits in the last 30 days</p>
          </div>
          {leaders.length === 0 ? (
            <p className="px-5 py-10 text-sm text-muted">No restaurants yet.</p>
          ) : (
            <ol className="divide-y divide-line">
              {leaders.map((r, i) => (
                <li key={r.id}>
                  <Link href={`/admin/restaurants/${r.id}`} className="group flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-surface-2/40">
                    <span className="w-4 shrink-0 text-right text-xs font-medium tabular-nums text-subtle">{i + 1}</span>
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">{r.name.trim()[0]?.toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="truncate font-medium group-hover:text-brand">{r.name}</span>
                        <span className="shrink-0 tabular-nums">
                          <span className="font-semibold">{num(r.visits_30d)}</span> <span className="text-xs text-muted">visits</span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full rounded-full bg-brand" style={{ width: `${r.visits_30d > 0 ? Math.max(3, (r.visits_30d / topVisits) * 100) : 0}%` }} />
                      </div>
                    </div>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="p-5">
          <p className="font-semibold">Restaurants by plan</p>
          <p className="mb-4 mt-0.5 text-[13px] text-muted">{num(stats.restaurants)} registered</p>
          <PlanSplit live={Math.max(0, stats.live - stats.past_due)} pastDue={stats.past_due} notLive={Math.max(0, stats.restaurants - stats.live)} />
        </Card>
        <Card className="p-5">
          <p className="font-semibold">Guests per live restaurant</p>
          <p className="mt-0.5 text-[13px] text-muted">Average loyalty members</p>
          <p className="mt-6 text-[40px] font-semibold leading-none tracking-tight tabular-nums">{num(perRestaurant)}</p>
          <p className="mt-2 text-[13px] text-muted">
            {num(stats.guests)} guests across {stats.live} live {stats.live === 1 ? "restaurant" : "restaurants"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="font-semibold">Sign-ups</p>
          <p className="mt-0.5 text-[13px] text-muted">Restaurants registered in the last {range} days</p>
          <p className="mt-6 text-[40px] font-semibold leading-none tracking-tight tabular-nums">{num(signups)}</p>
          <p className="mt-2 text-[13px] text-muted">
            {stats.restaurants > 0 ? `${Math.round((stats.live / stats.restaurants) * 100)}% of all registered restaurants are live` : "No restaurants yet"}
          </p>
        </Card>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, color, label, value, change, note }: { icon: LucideIcon; color: string; label: string; value: string; change?: number | null; note?: string }) {
  const up = (change ?? 0) >= 0;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md" style={{ background: color, color: "var(--surface)" }}>
          <Icon className="size-3.5" />
        </span>
        <p className="text-sm font-medium">{label}</p>
      </div>
      <p className="mt-4 text-[32px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
      <p className="mt-2 flex items-center gap-1 text-[13px] text-muted">
        {change === undefined ? (
          note
        ) : change === null ? (
          "No earlier data to compare"
        ) : (
          <>
            <span className={cn("inline-flex items-center font-medium", up ? "text-success" : "text-danger")}>
              {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
              {Math.abs(change)}%
            </span>
            vs previous period
          </>
        )}
      </p>
    </Card>
  );
}

function ChartCard({ title, sub, value, className, children }: { title: string; sub: string; value?: string; className?: string; children: React.ReactNode }) {
  return (
    <Card className={cn("p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="mt-0.5 text-[13px] text-muted">{sub}</p>
        </div>
        {value && <p className="text-2xl font-semibold tabular-nums">{value}</p>}
      </div>
      {children}
    </Card>
  );
}
