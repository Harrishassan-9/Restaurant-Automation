import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleDollarSign, Download, Hourglass, Info, Repeat, TrendingUp, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Sparkline } from "@/components/dashboard/dashboard-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/tooltip";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { getRevenueMonthly } from "@/lib/admin/queries";
import { formatDate, isoDaysAgo } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { CollectionSplit, RevenueChart } from "../admin-charts";
import { PageSkeleton } from "../page-skeleton";

export const metadata: Metadata = { title: "Revenue" };

const PRO_MINOR = 19_900;
const usd = (minor: number) => `$${Math.round(minor / 100).toLocaleString("en-US")}`;
const compactUsd = (minor: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(minor / 100);

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminRevenue() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminRevenueContent />
    </Suspense>
  );
}

async function AdminRevenueContent() {
  // The snapshot runs the admin check; service-role reads only start after it.
  const snap = await getAdminSnapshot();
  const [months, invoicesRes] = await Promise.all([
    getRevenueMonthly(12),
    createAdminClient()
      .from("invoices")
      .select("id, organization_id, number, status, amount_due_minor, amount_paid_minor, paid_at, created_at")
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);
  if (invoicesRes.error) throw invoicesRes.error;
  const invoices = invoicesRes.data ?? [];
  const { stats, rows } = snap;

  // Month-to-date compared with the same days of last month, so mid-month isn't read as a drop.
  const today = isoDaysAgo(0);
  const monthStart = `${today.slice(0, 7)}-01`;
  const dayOfMonth = Number(today.slice(8, 10));
  const lastMonthDate = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1));
  const lastMonthStart = lastMonthDate.toISOString().slice(0, 10);
  const lastMonthSameDay = new Date(lastMonthDate.getTime() + dayOfMonth * 86_400_000).toISOString();
  const paid = invoices.filter((i) => i.status === "paid" && i.paid_at);
  const mtd = paid.filter((i) => i.paid_at! >= monthStart).reduce((s, i) => s + i.amount_paid_minor, 0);
  const lastMtd = paid.filter((i) => i.paid_at! >= lastMonthStart && i.paid_at! < lastMonthSameDay).reduce((s, i) => s + i.amount_paid_minor, 0);
  const mtdChange = lastMtd > 0 ? Math.round(((mtd - lastMtd) / lastMtd) * 100) : null;

  const open = invoices.filter((i) => i.status === "open");
  const outstanding = open.reduce((s, i) => s + i.amount_due_minor - i.amount_paid_minor, 0);
  const collected12 = months.reduce((s, m) => s + Number(m.revenue_minor), 0);

  // MRR movement this month: restaurants whose first payment landed this month, and those at risk.
  const firstPaid = new Map<string, string>();
  for (const i of [...paid].reverse()) if (!firstPaid.has(i.organization_id)) firstPaid.set(i.organization_id, i.paid_at!);
  const newThisMonth = [...firstPaid.values()].filter((d) => d >= monthStart).length;
  const atRisk = stats.past_due;

  // Lifetime collected per restaurant.
  const byOrg = new Map<string, number>();
  for (const i of paid) byOrg.set(i.organization_id, (byOrg.get(i.organization_id) ?? 0) + i.amount_paid_minor);
  const orgName = new Map(rows.map((r) => [r.id, r.name]));
  const leaders = [...byOrg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const top = Math.max(1, ...leaders.map(([, v]) => v));
  const totalCollected = [...byOrg.values()].reduce((a, b) => a + b, 0);
  const latest = invoices.slice(0, 6);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Revenue</h1>
          <p className="mt-1 text-sm text-muted">Pro subscriptions at $199 a month per restaurant, billed through Stripe (test mode).</p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="secondary" size="sm">
            <a href="/admin/revenue/export" download>
              <Download className="size-3.5" /> Invoices CSV
            </a>
          </Button>
          <Button asChild size="sm">
            <Link href="/admin/invoices">
              All invoices <ArrowRight className="size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi icon={Repeat} color="var(--brand)" label="MRR" info="Monthly recurring revenue: paying restaurants × $199." value={usd(stats.mrr_minor)} foot={`${stats.live} paying restaurants`} spark={months.map((m) => Number(m.revenue_minor))} />
        <Kpi icon={TrendingUp} color="var(--accent)" label="ARR run-rate" info="MRR × 12: what a year looks like at today's size." value={compactUsd(stats.mrr_minor * 12)} foot={`${compactUsd(collected12)} collected in 12 months`} />
        <Kpi
          icon={CircleDollarSign}
          color="var(--success)"
          label={`Collected in ${formatDate(today, { month: "long" })}`}
          info={`Paid invoices from the 1st to today, compared with the 1st to the ${dayOfMonth}th of last month.`}
          value={usd(mtd)}
          foot={
            mtdChange === null ? (
              "First month with payments"
            ) : (
              <span className={cn("inline-flex items-center gap-1 font-medium", mtdChange >= 0 ? "text-success" : "text-danger")}>
                {mtdChange >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                {Math.abs(mtdChange)}% vs same days last month
              </span>
            )
          }
        />
        <Kpi
          icon={Hourglass}
          color={outstanding > 0 ? "var(--danger)" : "var(--success)"}
          label="Outstanding"
          info="Open invoices Stripe hasn't collected yet."
          value={usd(outstanding)}
          foot={
            outstanding > 0 ? (
              <Link href="/admin/invoices?tab=open" className="font-medium text-danger hover:underline">
                {open.length} unpaid {open.length === 1 ? "invoice" : "invoices"}
              </Link>
            ) : (
              "Nothing unpaid"
            )
          }
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-semibold">Collected by month</p>
              <p className="mt-0.5 text-[13px] text-muted">Paid invoices, last 12 months. {formatDate(today, { month: "long" })} is month to date.</p>
            </div>
            <p className="text-2xl font-semibold tabular-nums">{usd(collected12)}</p>
          </div>
          <RevenueChart months={months} height={260} />
        </Card>

        <Card className="flex flex-col">
          <div className="border-b border-line px-5 py-4">
            <p className="font-semibold">MRR this month</p>
            <p className="mt-0.5 text-[13px] text-muted">How recurring revenue moved since the 1st</p>
          </div>
          <dl className="grid gap-0 divide-y divide-line text-sm">
            <Movement label="Starting MRR" hint="Paying restaurants before this month" value={usd((stats.live - newThisMonth) * PRO_MINOR)} />
            <Movement label="New" hint={`${newThisMonth} ${newThisMonth === 1 ? "restaurant" : "restaurants"} went live`} value={`+${usd(newThisMonth * PRO_MINOR)}`} tone="success" />
            <Movement label="At risk" hint={`${atRisk} past due, still counted in MRR`} value={atRisk ? `−${usd(atRisk * PRO_MINOR)}` : usd(0)} tone={atRisk ? "danger" : undefined} />
            <Movement label="Current MRR" hint={`${stats.live} × $199`} value={usd(stats.mrr_minor)} strong />
          </dl>
          <div className="mt-auto border-t border-line px-5 py-4">
            <p className="mb-3 text-[13px] text-muted">Collection health, all invoices</p>
            <CollectionSplit paid={totalCollected} unpaid={outstanding} />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <div className="border-b border-line px-5 py-4">
            <p className="font-semibold">Revenue by restaurant</p>
            <p className="mt-0.5 text-[13px] text-muted">Everything each restaurant has paid so far</p>
          </div>
          {leaders.length === 0 ? (
            <p className="px-5 py-10 text-sm text-muted">No payments yet.</p>
          ) : (
            <ol className="divide-y divide-line">
              {leaders.map(([id, v], i) => {
                const name = orgName.get(id) ?? "Restaurant";
                return (
                  <li key={id}>
                    <Link href={`/admin/restaurants/${id}`} className="group flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-surface-2/40">
                      <span className="w-4 shrink-0 text-right text-xs font-medium tabular-nums text-subtle">{i + 1}</span>
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">{name.trim()[0]?.toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="truncate font-medium group-hover:text-brand">{name}</span>
                          <span className="shrink-0 font-semibold tabular-nums">{usd(v)}</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <div className="h-full rounded-full bg-success" style={{ width: `${Math.max(3, (v / top) * 100)}%` }} />
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <div>
              <p className="font-semibold">Latest invoices</p>
              <p className="mt-0.5 text-[13px] text-muted">Newest first</p>
            </div>
            <Link href="/admin/invoices" className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-ink">
              All invoices <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {latest.length === 0 ? (
            <p className="px-5 py-10 text-sm text-muted">No invoices yet. They appear when a restaurant goes live on Pro.</p>
          ) : (
            <ul className="divide-y divide-line">
              {latest.map((i) => {
                const name = orgName.get(i.organization_id) ?? "Restaurant";
                const state = i.status === "open" ? "Unpaid" : i.status === "paid" ? "Paid" : i.status;
                return (
                  <li key={i.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{name.trim()[0]?.toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{name}</p>
                      <p className="truncate text-xs text-muted">
                        {i.number ?? i.id} · {formatDate(i.paid_at ?? i.created_at, { day: "numeric", month: "short" })}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums">{usd(i.amount_due_minor)}</span>
                    <span
                      className={cn(
                        "inline-flex w-20 items-center justify-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium capitalize",
                        i.status === "paid" ? "bg-success-soft text-success" : i.status === "open" ? "bg-danger-soft text-danger" : "bg-surface-2 text-muted",
                      )}
                    >
                      {state}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Kpi({ icon: Icon, color, label, info, value, foot, spark }: { icon: LucideIcon; color: string; label: string; info: string; value: string; foot: ReactNode; spark?: number[] }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md" style={{ background: color, color: "var(--surface)" }}>
          <Icon className="size-3.5" />
        </span>
        <p className="text-sm font-medium">{label}</p>
        <Tooltip content={info} side="top">
          <Info className="size-3.5 text-subtle" aria-label={`About ${label}`} />
        </Tooltip>
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[32px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
          <p className="mt-2 text-[13px] text-muted">{foot}</p>
        </div>
        {spark && <Sparkline values={spark} color={color} emptyLabel="" />}
      </div>
    </Card>
  );
}

function Movement({ label, hint, value, tone, strong }: { label: string; hint: string; value: string; tone?: "success" | "danger"; strong?: boolean }) {
  return (
    <div className={cn("flex items-center justify-between gap-3 px-5 py-3", strong && "bg-surface-2/40")}>
      <div>
        <dt className={cn(strong ? "font-semibold" : "font-medium")}>{label}</dt>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <dd className={cn("font-semibold tabular-nums", tone === "success" && "text-success", tone === "danger" && "text-danger", strong && "text-lg")}>{value}</dd>
    </div>
  );
}
