"use client";

import { Check, CreditCard, Download, ExternalLink, FileText, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import type { PlanUsage } from "@/lib/billing/usage";
import { formatDate, pluralize } from "@/lib/format";
import { openBillingPortal, startCheckout } from "./actions";

interface Plan {
  tier: string;
  name: string;
  tagline: string;
  price_minor: number;
}

export interface Invoice {
  id: string;
  number: string | null;
  status: string;
  amount_paid_minor: number;
  amount_due_minor: number;
  currency: string;
  period_start: string | null;
  period_end: string | null;
  paid_at: string | null;
  hosted_invoice_url: string | null;
  invoice_pdf: string | null;
  created_at: string;
}

const money = (minor: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: minor % 100 ? 2 : 0 }).format(minor / 100);

interface Props {
  slug: string;
  usage: PlanUsage;
  subscription: { plan: string; status: string; current_period_end: string | null; cancel_at_period_end: boolean };
  plans: Plan[];
  invoices: Invoice[];
  checkout: "success" | "cancelled" | null;
}

const INCLUDED = [
  "Guests can join your loyalty card from the QR",
  "Unlimited loyalty members, branches and staff",
  "Cashier stamp screen and reward redemption",
  "WhatsApp reward reminders and win-back messages",
  "Owner dashboard and customer list",
  "Audit log and fraud controls",
];

export function BillingView({ slug, usage, subscription, plans, invoices, checkout }: Props) {
  const [pending, startTransition] = useTransition();
  const isPro = subscription.plan === "pro";
  const pro = plans.find((p) => p.tier === "pro");
  const price = pro ? `$${pro.price_minor / 100}` : "$199";

  const run = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      const result = (await fn()) as { ok?: boolean; error?: string } | undefined;
      if (result && result.ok === false) toast.error(result.error ?? "Something went wrong");
    });

  return (
    <div className="grid gap-8 animate-fade-up">
      <PageHeader title="Plan & billing" description="One plan, everything included. Cancel anytime." />

      {checkout === "success" && isPro && (
        <Notice tone="success">
          <span className="font-medium">You&apos;re live!</span> Guests can now join your loyalty card. Print your QR poster and put it on every table.
        </Notice>
      )}
      {checkout === "cancelled" && <Notice tone="warning">Checkout was cancelled. Nothing was charged.</Notice>}
      {subscription.status === "past_due" && <Notice tone="danger">Your last payment failed. Update your card to keep your loyalty card live.</Notice>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <p className="text-lg font-semibold">{pro?.name ?? "Pro"}</p>
                {isPro ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Not active</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted">{pro?.tagline}</p>
            </div>
            <p className="flex items-baseline gap-1">
              <span className="text-4xl font-semibold tracking-tight">{price}</span>
              <span className="text-sm text-muted">/ month</span>
            </p>
          </div>

          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {INCLUDED.map((f) => (
              <li key={f} className="flex gap-2.5 text-sm">
                <Check className="mt-0.5 size-4 shrink-0 text-success" /> {f}
              </li>
            ))}
          </ul>

          <div className="mt-8 border-t border-line pt-6">
            {isPro ? (
              <div className="flex flex-wrap items-center justify-between gap-4">
                {subscription.current_period_end && (
                  <p className="text-sm text-muted">
                    {subscription.cancel_at_period_end ? "Ends" : "Renews"} on{" "}
                    <span className="font-medium text-ink">
                      {formatDate(subscription.current_period_end, { day: "numeric", month: "long", year: "numeric" })}
                    </span>
                  </p>
                )}
                <Button variant="secondary" loading={pending} onClick={() => run(() => openBillingPortal(slug))}>
                  <CreditCard className="size-4" /> Manage billing
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="flex items-center gap-2 text-sm text-muted">
                  <ShieldCheck className="size-4 text-success" /> 7-day full refund on your first payment
                </p>
                <Button size="lg" loading={pending} onClick={() => run(() => startCheckout(slug))}>
                  <Sparkles className="size-4" /> Go live for {price}/month
                </Button>
              </div>
            )}
          </div>
        </Card>

        <div className="grid content-start gap-4">
          {!isPro && (
            <Card className="p-5">
              <div className="flex items-center gap-2">
                <Lock className="size-4 text-warning" />
                <p className="font-semibold">Your card isn&apos;t live yet</p>
              </div>
              <p className="mt-2 text-sm text-muted">
                Guests who scan your QR see your reward but can&apos;t join until you activate Pro.
                {usage.blockedJoins > 0 && (
                  <>
                    {" "}
                    <span className="font-medium text-danger">{pluralize(usage.blockedJoins, "guest")} already tried</span> in the last 30 days.
                  </>
                )}
              </p>
            </Card>
          )}
          <Card className="p-5">
            <p className="text-sm font-medium">Loyalty members</p>
            <p className="mt-1 text-3xl font-semibold tabular-nums">{usage.members}</p>
            <p className="mt-1 text-xs text-subtle">Unlimited on Pro</p>
          </Card>
          {!isPro && (
            <p className="px-1 text-xs leading-relaxed text-subtle">
              Test mode: pay with card <span className="font-mono">4242 4242 4242 4242</span>, any future expiry date and any CVC.
            </p>
          )}
        </div>
      </div>
      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-5 py-4">
          <FileText className="size-4 text-brand" />
          <p className="font-semibold">Invoices</p>
        </div>
        {invoices.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">Your invoices appear here after your first payment, ready to download as PDF.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-xs text-muted">
                  <th className="px-5 py-3 font-medium">Invoice</th>
                  <th className="px-3 py-3 font-medium">Period</th>
                  <th className="px-3 py-3 text-right font-medium">Amount</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 text-right font-medium">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="px-5 py-3 font-medium">{inv.number ?? inv.id.slice(-8)}</td>
                    <td className="px-3 py-3 text-muted">
                      {inv.period_start && inv.period_end
                        ? `${formatDate(inv.period_start)} – ${formatDate(inv.period_end, { day: "numeric", month: "short", year: "numeric" })}`
                        : formatDate(inv.created_at)}
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums">{money(inv.status === "paid" ? inv.amount_paid_minor : inv.amount_due_minor, inv.currency)}</td>
                    <td className="px-3 py-3">
                      <Badge tone={inv.status === "paid" ? "success" : inv.status === "open" ? "warning" : "neutral"} className="capitalize">
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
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
                            <a href={inv.hosted_invoice_url} target="_blank" rel="noreferrer" aria-label="View invoice online">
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
