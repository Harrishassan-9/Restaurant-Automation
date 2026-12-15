import { ArrowDownRight, ArrowUpRight, Download, FileText, Gift, Repeat, UserPlus, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { RANGES, delta, getAnalytics, parseRange } from "@/lib/dashboard/analytics";
import { formatDate, formatMoney } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { AnalyticsCharts } from "./analytics-charts";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage({ params, searchParams }: PageProps<"/app/[org]/analytics">) {
  return (
    <Suspense fallback={<AnalyticsSkeleton />}>
      <AnalyticsContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AnalyticsContent({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ org }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireRestaurant(org);
  if (!ctx.can.exportCustomers) notFound();
  const range = parseRange(sp.days);
  const a = await getAnalytics(ctx.restaurant.organization_id, range);
  const base = `/app/${org}/analytics`;
  const c = a.current;
  const p = a.previous;
  const repeatShare = c.visits ? Math.round((c.returningGuests / Math.max(1, c.returningGuests + c.newMembers)) * 100) : 0;

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Analytics"
        description={`How ${ctx.restaurant.name} is doing, compared with the ${range} days before.`}
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <a href={`${base}/export?format=csv&days=${range}`} download>
                <Download className="size-3.5" /> CSV
              </a>
            </Button>
            <Button asChild size="sm">
              <a href={`${base}/export?format=pdf&days=${range}`} download>
                <FileText className="size-3.5" /> PDF report
              </a>
            </Button>
          </>
        }
      />

      <nav aria-label="Date range" className="flex w-fit gap-1 rounded-lg border border-line bg-surface p-1">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`${base}?days=${r}`}
            scroll={false}
            aria-current={r === range ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
              r === range ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            Last {r} days
          </Link>
        ))}
      </nav>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi icon={Repeat} label="Visits" value={c.visits.toLocaleString("en-PK")} change={delta(c.visits, p.visits)} sub={`${c.stamped} earned a stamp`} />
        <Kpi icon={UserPlus} label="New members" value={c.newMembers.toLocaleString("en-PK")} change={delta(c.newMembers, p.newMembers)} sub="joined from your QR" />
        <Kpi
          icon={Wallet}
          label="Bills on the card"
          value={formatMoney(c.spendMinor)}
          change={delta(c.spendMinor, p.spendMinor)}
          sub={c.visits ? `avg ${formatMoney(Math.round(c.spendMinor / c.visits))} per visit` : "no bills yet"}
        />
        <Kpi
          icon={Gift}
          label="Rewards redeemed"
          value={c.rewardsRedeemed.toLocaleString("en-PK")}
          change={delta(c.rewardsRedeemed, p.rewardsRedeemed)}
          sub={`${c.rewardsUnlocked} unlocked · ${repeatShare}% of guests returning`}
        />
      </div>

      <AnalyticsCharts analytics={a} />

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="font-semibold">Your top regulars</p>
          <Link href={`/app/${org}/customers?segment=regulars`} className="text-[13px] font-medium text-brand hover:underline">
            All regulars
          </Link>
        </div>
        {a.topGuests.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">Your most loyal guests will show up here after their first stamps.</p>
        ) : (
          <ol className="divide-y divide-line">
            {a.topGuests.map((g, i) => (
              <li key={g.id}>
                <Link href={`/app/${org}/customers/${g.id}`} className="flex items-center gap-4 px-5 py-3 transition-colors hover:bg-canvas/60">
                  <span className="w-5 text-right text-sm font-semibold tabular-nums text-subtle">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{g.name ?? formatPkMobile(g.phone)}</p>
                    <p className="text-xs text-muted">{g.lastVisitAt ? `Last visit ${formatDate(g.lastVisitAt)}` : "No visits yet"}</p>
                  </div>
                  <span className="text-sm tabular-nums">{g.visits} stamps</span>
                  <span className="hidden w-28 text-right text-sm tabular-nums text-muted sm:block">{formatMoney(g.spendMinor)}</span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, change, sub }: { icon: typeof Repeat; label: string; value: string; change: number | null; sub: string }) {
  const up = change !== null && change > 0;
  const down = change !== null && change < 0;
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" /> {label}
      </div>
      <div className="mt-3 flex items-baseline gap-2">
        <p className="text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{value}</p>
        {change !== null && change !== 0 && (
          <span className={cn("inline-flex items-center text-xs font-medium tabular-nums", up ? "text-success" : down ? "text-danger" : "text-muted")}>
            {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
            {Math.abs(change)}%
          </span>
        )}
        {change === null && <span className="text-xs text-subtle">new</span>}
      </div>
      <p className="mt-1 text-xs text-subtle">{sub}</p>
    </Card>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-9 w-80" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-72 rounded-xl" />
      </div>
    </div>
  );
}
