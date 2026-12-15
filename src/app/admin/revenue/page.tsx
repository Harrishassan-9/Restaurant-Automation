import { Download, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { getPlatformStats, getRevenueMonthly, listInvoices } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate } from "@/lib/format";
import { RevenueChart } from "../admin-charts";

export const metadata: Metadata = { title: "Revenue" };

const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export default async function AdminRevenue() {
  await requirePlatformAdmin();
  const [stats, months, invoices] = await Promise.all([getPlatformStats(), getRevenueMonthly(12), listInvoices(50)]);
  const total = months.reduce((s, m) => s + Number(m.revenue_minor), 0);
  const thisMonth = Number(months.at(-1)?.revenue_minor ?? 0);
  const lastMonth = Number(months.at(-2)?.revenue_minor ?? 0);
  const growth = lastMonth ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : null;
  const arpa = stats.live ? stats.mrr_minor / stats.live : 0;

  const cards = [
    { label: "MRR", value: usd(stats.mrr_minor), sub: `${stats.live} paying restaurants` },
    { label: "ARR run-rate", value: usd(stats.mrr_minor * 12), sub: "MRR × 12" },
    { label: "Collected this month", value: usd(thisMonth), sub: growth === null ? "first month with revenue" : `${growth >= 0 ? "+" : ""}${growth}% vs last month` },
    { label: "Last 12 months", value: usd(total), sub: `avg ${usd(arpa)} per paying restaurant / month` },
  ];

  return (
    <div className="grid gap-8 animate-fade-up">
      <PageHeader
        title="Revenue"
        description="Subscription revenue from Stripe invoices (test mode)."
        actions={
          <Button asChild variant="secondary" size="sm">
            <a href="/admin/revenue/export" download>
              <Download className="size-3.5" /> Invoices CSV
            </a>
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Card key={c.label} className="p-5">
            <p className="text-[13px] text-muted">{c.label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl">{c.value}</p>
            <p className="mt-1 text-xs text-subtle">{c.sub}</p>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <p className="font-semibold">Collected revenue by month</p>
        <p className="mb-4 mt-0.5 text-[13px] text-muted">Paid invoices only. Refunds and failed payments are excluded.</p>
        <RevenueChart months={months} height={280} />
      </Card>

      <Card className="overflow-hidden">
        <p className="border-b border-line px-5 py-4 font-semibold">Latest invoices</p>
        {invoices.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">No invoices yet. They appear here when a restaurant pays through Stripe.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-xs text-muted">
                  <th className="px-5 py-3 font-medium">Invoice</th>
                  <th className="px-3 py-3 font-medium">Restaurant</th>
                  <th className="px-3 py-3 font-medium">Date</th>
                  <th className="px-3 py-3 text-right font-medium">Amount</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-5 py-3 font-medium">{inv.number ?? inv.id.slice(-8)}</td>
                    <td className="px-3 py-3">
                      <Link href={`/admin/restaurants/${inv.organization_id}`} className="hover:text-brand">
                        {inv.organizations?.name ?? "—"}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-muted">{formatDate(inv.paid_at ?? inv.created_at, { day: "numeric", month: "short", year: "numeric" })}</td>
                    <td className="px-3 py-3 text-right tabular-nums">{usd(inv.status === "paid" ? inv.amount_paid_minor : inv.amount_due_minor)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={inv.status === "paid" ? "success" : inv.status === "open" ? "warning" : "neutral"} className="capitalize">
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        {inv.invoice_pdf && (
                          <Button asChild variant="ghost" size="sm">
                            <a href={inv.invoice_pdf} target="_blank" rel="noreferrer">
                              <Download className="size-3.5" /> PDF
                            </a>
                          </Button>
                        )}
                        {inv.hosted_invoice_url && (
                          <Button asChild variant="ghost" size="sm">
                            <a href={inv.hosted_invoice_url} target="_blank" rel="noreferrer" aria-label="Open in Stripe">
                              <ExternalLink className="size-3.5" />
                            </a>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
