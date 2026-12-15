import { BarChart3, Check, CreditCard, Gift, LockKeyhole, QrCode, RotateCcw, Stamp, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { StampCard } from "@/components/loyalty/stamp-card";
import { Card, Notice } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { pluralize } from "@/lib/format";
import { GoLiveButton } from "./go-live-button";

export const metadata: Metadata = { title: "Go live" };

export default function PaywallPage({ params, searchParams }: PageProps<"/start/[org]">) {
  return (
    <Suspense fallback={<PaywallSkeleton />}>
      <Paywall params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const BENEFITS = [
  { icon: QrCode, title: "Guests join in 20 seconds", body: "They scan the QR on the table and enter their number. No app, no forms." },
  { icon: Stamp, title: "Stamp at the till in 5 seconds", body: "Your cashier types a 4-digit code and the bill. Works with any till, even cash." },
  { icon: BarChart3, title: "Know who your regulars are", body: "See who comes back, who's one visit from a reward, and who's slipping away." },
];

const INCLUDED = [
  "Unlimited loyalty members",
  "Unlimited branches, each with its own QR",
  "Unlimited cashier and manager seats",
  "Menu with categories and photos",
  "Analytics with PDF and CSV reports",
  "Customer list and export",
  "Fraud controls: one stamp a day, minimum bill",
  "WhatsApp reminders (rolling out)",
];

async function Paywall({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ org }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireRestaurant(org);
  if (ctx.restaurant.role !== "owner") redirect(`/app/${org}`);
  const usage = await getPlanUsage(ctx.restaurant.organization_id);
  if (usage.plan === "pro") redirect(`/start/${org}/welcome`);

  const price = `$${Math.round((usage.priceMinor || 19900) / 100)}`;
  const proPrice = usage.priceMinor || 19900;

  return (
    <div className="animate-fade-up">
      {/* Band 1: the offer */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_400px] lg:py-16">
          <div>
            <p className="text-sm font-medium text-brand">{ctx.restaurant.name} is registered</p>
            <h1 className="mt-3 max-w-xl text-4xl font-semibold leading-[1.1] tracking-tight sm:text-5xl">Turn today&apos;s first-timers into next month&apos;s regulars</h1>
            <p className="mt-4 max-w-lg text-lg text-muted">
              Go live and every table gets a digital stamp card. Guests come back for the reward, and you finally see who your regulars are.
            </p>
            {sp.checkout === "cancelled" && (
              <Notice tone="warning" className="mt-6 max-w-lg">
                Checkout was cancelled and nothing was charged. You can go live whenever you&apos;re ready.
              </Notice>
            )}
            {usage.blockedJoins > 0 && (
              <Notice tone="danger" className="mt-6 max-w-lg">
                {pluralize(usage.blockedJoins, "guest")} already scanned your QR this month and couldn&apos;t join.
              </Notice>
            )}
            <div className="mt-8 hidden max-w-sm rotate-[-2deg] lg:block">
              <StampCard
                restaurantName={ctx.restaurant.name}
                brandColor="#0B8A5E"
                rewardTitle="Free dessert"
                visitsRequired={5}
                stamps={3}
                minSpendLabel="Your card, on every table"
              />
            </div>
          </div>

          <Card className="p-6 shadow-pop sm:p-8">
            <p className="text-sm font-semibold">Regulars Pro</p>
            <p className="mt-3 flex items-baseline gap-1.5">
              <span className="text-5xl font-semibold tracking-tight">{price}</span>
              <span className="text-muted">/ month</span>
            </p>
            <p className="mt-1 text-sm text-muted">Per restaurant. Every branch included.</p>
            <GoLiveButton slug={org} label={`Go live for ${price}/month`} />
            <ul className="mt-6 grid gap-2.5 text-sm">
              <li className="flex items-center gap-2.5">
                <RotateCcw className="size-4 text-brand" /> Cancel anytime from your dashboard
              </li>
              <li className="flex items-center gap-2.5">
                <Gift className="size-4 text-brand" /> 7-day full refund on your first payment
              </li>
              <li className="flex items-center gap-2.5">
                <LockKeyhole className="size-4 text-brand" /> Secure payment by Stripe
              </li>
            </ul>
            <p className="mt-6 rounded-md bg-surface-2 px-3 py-2 text-xs leading-relaxed text-muted">
              Test mode: card <span className="font-mono">4242 4242 4242 4242</span>, any future date, any CVC.
            </p>
          </Card>
        </div>
      </section>

      {/* Band 2: benefits */}
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-8 md:grid-cols-3">
          {BENEFITS.map(({ icon: Icon, title, body }) => (
            <div key={title}>
              <div className="flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand">
                <Icon className="size-5" />
              </div>
              <p className="mt-4 font-semibold">{title}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Band 3: what's included + the maths */}
      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-8 lg:grid-cols-2">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">Everything included</h2>
            <ul className="mt-5 grid gap-3 sm:grid-cols-2">
              {INCLUDED.map((f) => (
                <li key={f} className="flex gap-2.5 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" /> {f}
                </li>
              ))}
            </ul>
          </div>
          <Card className="p-6">
            <div className="flex items-center gap-2">
              <Users className="size-4 text-brand" />
              <h2 className="font-semibold">Does it pay for itself?</h2>
            </div>
            <dl className="mt-5 grid gap-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Average table bill</dt>
                <dd className="font-medium tabular-nums">Rs 3,500</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Extra returning tables a week</dt>
                <dd className="font-medium tabular-nums">× 4</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-3">
                <dt className="text-muted">Extra revenue a month</dt>
                <dd className="font-semibold tabular-nums text-success">≈ Rs 60,000</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted">Regulars Pro</dt>
                <dd className="font-medium tabular-nums">{price} ≈ Rs {Math.round((proPrice / 100) * 280).toLocaleString("en-PK")}</dd>
              </div>
            </dl>
            <p className="mt-4 text-xs text-subtle">Illustration at Rs 280 per USD. Your dashboard tracks the real repeat revenue.</p>
          </Card>
        </div>
      </section>

      {/* Band 4: decide */}
      <section>
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-12 text-center sm:px-8">
          <CreditCard className="size-6 text-brand" />
          <p className="text-lg font-semibold">Ready when you are</p>
          <div className="w-full max-w-xs">
            <GoLiveButton slug={org} label="Go live now" />
          </div>
          <Link href={`/app/${org}`} className="text-sm font-medium text-muted underline-offset-4 hover:text-ink hover:underline">
            Look around the dashboard first
          </Link>
        </div>
      </section>
    </div>
  );
}

function PaywallSkeleton() {
  return (
    <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-8 lg:grid-cols-[minmax(0,1fr)_400px]">
      <div className="grid content-start gap-4">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-3/4" />
        <Skeleton className="h-6 w-2/3" />
      </div>
      <Skeleton className="h-[420px] rounded-xl" />
    </div>
  );
}
