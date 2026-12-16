import { ArrowDownRight, ArrowUpRight, Calendar, CircleDollarSign, Clock, Download, Hash, Info, Receipt, Store, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Sparkline } from "@/components/dashboard/dashboard-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/tooltip";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { getRevenueMonthly } from "@/lib/admin/queries";
import { formatDate, isoDaysAgo } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { PageSkeleton } from "../page-skeleton";
import { InvoiceActions } from "./invoice-actions";

export const metadata: Metadata = { title: "Invoices" };

/** Stripe retries a failed card for a few days; after that we treat the invoice as late. */
const LATE_AFTER_DAYS = 3;

const TABS = [
  { id: "all", label: "All" },
  { id: "open", label: "Open" },
  { id: "late", label: "Late" },
  { id: "paid", label: "Paid" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: minor % 100 ? 2 : 0 })}`;
const compactUsd = (minor: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(minor / 100);

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminInvoices(props: PageProps<"/admin/invoices">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminInvoicesContent {...props} />
    </Suspense>
  );
}

async function AdminInvoicesContent({ searchParams }: PageProps<"/admin/invoices">) {
  // The snapshot runs the admin check; service-role reads only start after it.
  const snap = await getAdminSnapshot();
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "all";
  const [{ data, error }, revenue] = await Promise.all([
    createAdminClient()
      .from("invoices")
      .select("id, organization_id, number, status, amount_due_minor, amount_paid_minor, currency, period_start, period_end, paid_at, created_at, hosted_invoice_url, invoice_pdf")
      .order("created_at", { ascending: false })
      .limit(500),
    getRevenueMonthly(6),
  ]);
  if (error) throw error;

  const now = Date.parse(isoDaysAgo(0));
  const lateCutoff = isoDaysAgo(LATE_AFTER_DAYS);
  const invoices = (data ?? []).map((i) => ({
    ...i,
    state: i.status === "paid" ? "paid" : i.status === "open" ? (i.created_at < lateCutoff ? "late" : "open") : i.status,
  }));
  const counts: Record<Tab, number> = {
    all: invoices.length,
    open: invoices.filter((i) => i.state === "open").length,
    late: invoices.filter((i) => i.state === "late").length,
    paid: invoices.filter((i) => i.state === "paid").length,
  };
  const shown = tab === "all" ? invoices : invoices.filter((i) => i.state === tab);

  const unpaid = invoices.filter((i) => i.state === "open" || i.state === "late");
  const late = invoices.filter((i) => i.state === "late");
  const thisMonth = Number(revenue.at(-1)?.revenue_minor ?? 0);
  const lastMonth = Number(revenue.at(-2)?.revenue_minor ?? 0);
  const monthChange = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;
  const paidTimes = invoices.filter((i) => i.paid_at).map((i) => (Date.parse(i.paid_at!) - Date.parse(i.created_at)) / 86_400_000);
  const daysToPay = paidTimes.length ? Math.round((paidTimes.reduce((a, b) => a + b, 0) / paidTimes.length) * 10) / 10 : 0;
  const monthName = formatDate(isoDaysAgo(0), { month: "long" });
  const prevMonthName = formatDate(isoDaysAgo(31), { month: "short" });
  const orgName = new Map(snap.rows.map((r) => [r.id, { name: r.name, city: r.city }]));
  const lastSent = invoices[0]?.created_at;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Invoices</h1>
          <p className="mt-1 text-sm text-muted">
            {invoices.length} Pro subscription invoices
            {lastSent ? `, the latest on ${formatDate(lastSent, { day: "numeric", month: "short" })}` : ""}. Stripe bills restaurants monthly.
          </p>
        </div>
        <Button asChild variant="secondary" size="sm">
          <a href="/admin/revenue/export" download>
            <Download className="size-3.5" /> Export CSV
          </a>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Kpi
          label="Waiting to be paid"
          info="Open invoices Stripe hasn't collected yet."
          value={compactUsd(unpaid.reduce((s, i) => s + i.amount_due_minor - i.amount_paid_minor, 0))}
          foot={<span className="text-muted">{unpaid.length} open</span>}
        />
        <Kpi
          label="Late"
          info={`Open for more than ${LATE_AFTER_DAYS} days: Stripe's card retries didn't work. The restaurant also shows in Needs you.`}
          value={compactUsd(late.reduce((s, i) => s + i.amount_due_minor - i.amount_paid_minor, 0))}
          foot={late.length > 0 ? <span className="inline-flex items-center gap-1 font-medium text-danger"><TriangleAlert className="size-3.5" />{late.length} {late.length === 1 ? "invoice" : "invoices"}</span> : <span className="text-muted">None late</span>}
        />
        <Kpi
          label={`Collected in ${monthName}`}
          info="Paid invoices this calendar month."
          value={compactUsd(thisMonth)}
          foot={
            monthChange === null ? (
              <span className="text-muted">First month of payments</span>
            ) : (
              <span className={cn("inline-flex items-center gap-1 font-medium", monthChange >= 0 ? "text-success" : "text-danger")}>
                {monthChange >= 0 ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}
                {Math.abs(monthChange)}% vs {prevMonthName}
              </span>
            )
          }
          spark={revenue.map((m) => Number(m.revenue_minor))}
        />
        <Kpi
          label="Days to get paid"
          info="Average time from invoice to payment. Cards are charged automatically, so this is usually 0."
          value={String(daysToPay)}
          foot={<span className="text-muted">across {paidTimes.length} paid invoices</span>}
        />
      </div>

      <Card className="overflow-hidden">
        <nav aria-label="Invoice status" className="flex flex-wrap gap-1 border-b border-line px-3 py-2">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={t.id === "all" ? "/admin/invoices" : `/admin/invoices?tab=${t.id}`}
              aria-current={tab === t.id ? "page" : undefined}
              className={cn("inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors", tab === t.id ? "bg-surface-2 text-ink" : "text-muted hover:text-ink")}
            >
              {t.label}
              <span className="text-xs tabular-nums text-subtle">{counts[t.id]}</span>
            </Link>
          ))}
        </nav>
        {shown.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
            <Receipt className="size-7 text-subtle" />
            <p className="font-medium">No invoices here</p>
            <p className="max-w-xs text-sm text-muted">{tab === "late" ? "Nobody is behind on payments." : "Invoices appear when restaurants go live on Pro."}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-subtle">
                  <Th icon={Store} className="px-4">Restaurant</Th>
                  <Th icon={Hash}>Invoice</Th>
                  <Th icon={Clock}>Status</Th>
                  <Th icon={CircleDollarSign} className="text-right">Amount</Th>
                  <Th icon={Calendar}>Due</Th>
                  <th className="w-56 px-3 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((i) => {
                  const org = orgName.get(i.organization_id);
                  const name = org?.name ?? "Restaurant";
                  const number = i.number ?? i.id;
                  const daysOpen = Math.floor((now - Date.parse(i.created_at)) / 86_400_000);
                  return (
                    <tr key={i.id} className="transition-colors hover:bg-surface-2/40">
                      <td className="px-4 py-2.5">
                        <Link href={`/admin/restaurants/${i.organization_id}`} className="flex items-center gap-3 hover:text-brand">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">{initials(name)}</span>
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{name}</span>
                            <span className="block truncate text-xs text-muted">{org?.city ?? "Pakistan"}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span className="block font-medium">Pro subscription</span>
                        <span className="block text-xs text-muted">{number}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusPill state={i.state} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums">{usd(i.amount_due_minor)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-[13px]">
                        {i.state === "paid" && i.paid_at ? (
                          <span className="text-muted">Paid {formatDate(i.paid_at, { day: "numeric", month: "short" })}</span>
                        ) : i.state === "late" ? (
                          <span className="font-medium text-danger">{daysOpen} days overdue</span>
                        ) : i.state === "open" ? (
                          <span className="font-medium">Charging card now</span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5">
                        <InvoiceActions
                          id={i.id}
                          number={number}
                          restaurant={name}
                          amount={usd(i.amount_due_minor)}
                          open={i.state === "open" || i.state === "late"}
                          hostedUrl={i.hosted_invoice_url}
                          pdfUrl={i.invoice_pdf}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

const PILL: Record<string, { label: string; className: string; dot: string }> = {
  paid: { label: "Paid", className: "bg-success-soft text-success", dot: "bg-success" },
  open: { label: "Open", className: "bg-brand-soft text-brand", dot: "bg-brand" },
  late: { label: "Late", className: "bg-danger-soft text-danger", dot: "bg-danger" },
  void: { label: "Void", className: "bg-surface-2 text-muted", dot: "bg-line-strong" },
  uncollectible: { label: "Written off", className: "bg-surface-2 text-muted", dot: "bg-line-strong" },
  draft: { label: "Draft", className: "bg-surface-2 text-muted", dot: "bg-line-strong" },
};

function StatusPill({ state }: { state: string }) {
  const p = PILL[state] ?? PILL.draft!;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium", p.className)}>
      <span className={cn("size-1.5 rounded-full", p.dot)} />
      {p.label}
    </span>
  );
}

function Th({ icon: Icon, className, children }: { icon: LucideIcon; className?: string; children: React.ReactNode }) {
  return (
    <th className={cn("whitespace-nowrap px-3 py-2.5 font-medium", className)}>
      <span className={cn("inline-flex items-center gap-1.5", className?.includes("text-right") && "justify-end")}>
        <Icon className="size-3.5" />
        {children}
      </span>
    </th>
  );
}

const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

function Kpi({ label, info, value, foot, spark }: { label: string; info: string; value: string; foot: React.ReactNode; spark?: number[] }) {
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center gap-1.5 text-sm text-muted">
        {label}
        <Tooltip content={info} side="top">
          <Info className="size-3.5 text-subtle" aria-label={`About ${label}`} />
        </Tooltip>
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div>
          <p className="text-[32px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
          <p className="mt-2 text-[13px]">{foot}</p>
        </div>
        {spark && spark.some((v) => v > 0) && <Sparkline values={spark} color="var(--brand)" emptyLabel="" />}
      </div>
    </Card>
  );
}
