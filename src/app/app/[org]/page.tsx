import { Gift, Lock, MessageCircle, QrCode, Repeat, Sparkles, Stamp, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { getOnboarding } from "@/lib/dashboard/onboarding";
import { getAlmostThere, getOverview } from "@/lib/dashboard/queries";
import { formatDate, formatMoney, pluralize } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { formatPkMobile } from "@/lib/phone";
import { OnboardingChecklist } from "./onboarding-checklist";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage({ params }: PageProps<"/app/[org]">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
}

async function Overview({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const [program, stats, usage, onboarding, almost] = await Promise.all([
    getCurrentProgram(orgId),
    getOverview(orgId),
    getPlanUsage(orgId),
    ctx.restaurant.role === "owner" ? getOnboarding(orgId, ctx.branch.id) : Promise.resolve(null),
    getAlmostThere(orgId),
  ]);
  const base = `/app/${org}`;
  const repeatRate = stats.members ? Math.round((stats.returningMembers / stats.members) * 100) : 0;

  return (
    <div className="grid gap-8 animate-fade-up">
      <PageHeader
        title={`Good to see you`}
        description={`Here's how ${ctx.restaurant.name} is doing.`}
        actions={
          <Button asChild>
            <Link href={`${base}/stamp`}>
              <Stamp className="size-4" /> Stamp a visit
            </Link>
          </Button>
        }
      />

      {onboarding && <OnboardingChecklist slug={org} restaurantName={ctx.restaurant.name} steps={onboarding} />}

      {!program && !onboarding && (
        <Card className="flex items-center gap-4 p-5">
          <Gift className="size-5 text-brand" />
          <p className="text-sm text-muted">The owner hasn&apos;t set up the loyalty card yet. Stamping starts once it&apos;s ready.</p>
        </Card>
      )}

      {usage.plan !== "pro" && (
        <Card className="flex flex-col gap-4 border-warning/30 bg-warning-soft/40 p-5 sm:flex-row sm:items-center">
          <div className="flex-1">
            <p className="font-semibold">Your loyalty card isn&apos;t live yet</p>
            <p className="mt-0.5 text-sm text-muted">
              {usage.blockedJoins > 0
                ? `${pluralize(usage.blockedJoins, "guest")} scanned your QR this month but couldn't join.`
                : "Guests can see your reward, but they can't join until you go live."}
            </p>
          </div>
          {ctx.can.manageBilling && (
            <Button asChild>
              <Link href={`${base}/billing`}>Go live · $199/month</Link>
            </Button>
          )}
        </Card>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Users} label="Loyalty members" value={stats.members} sub={`+${stats.newMembers7d} this week`} />
        <Stat icon={Repeat} label="Repeat guests" value={`${repeatRate}%`} sub={`${stats.returningMembers} came back`} />
        <Stat icon={Stamp} label="Visits this week" value={stats.visits7d} sub={`${stats.stamped7d} stamped`} />
        <Stat icon={Gift} label="Rewards (30 days)" value={stats.rewardsUnlocked30d} sub={`${stats.rewardsRedeemed30d} redeemed`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <p className="font-semibold">Recent visits</p>
            <Link href={`${base}/customers`} className="text-[13px] font-medium text-brand hover:underline">
              All customers
            </Link>
          </div>
          {stats.recentVisits.length === 0 ? (
            <EmptyVisits base={base} />
          ) : (
            <ul className="divide-y divide-line">
              {stats.recentVisits.map((v) => (
                <li key={v.id} className="flex items-center gap-3 px-5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {v.customer?.display_name ?? (v.customer ? formatPkMobile(v.customer.phone_e164) : "Guest")}
                    </p>
                    <p className="text-xs text-muted">{formatDate(v.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</p>
                  </div>
                  <span className="text-sm tabular-nums text-muted">{formatMoney(v.bill_amount_minor)}</span>
                  {v.reward_id ? (
                    <Badge tone="success">Reward unlocked</Badge>
                  ) : v.result === "counted" ? (
                    <Badge tone="brand">Stamped</Badge>
                  ) : (
                    <Badge>{v.result === "below_minimum_spend" ? "Below minimum" : "Already today"}</Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="grid content-start gap-4">
          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-5 py-4">
              <Sparkles className="size-4 text-brand" />
              <p className="font-semibold">One visit away</p>
              <span className="ml-auto text-[13px] tabular-nums text-muted">{almost.total}</span>
            </div>
            {almost.rows.length === 0 ? (
              <p className="px-5 py-5 text-sm text-muted">Guests one stamp from a reward show up here, so you can nudge them back.</p>
            ) : (
              <ul className="divide-y divide-line">
                {almost.rows.map((g) => (
                  <li key={g.customer_id}>
                    <Link href={`${base}/customers/${g.customer_id}`} className="flex items-center gap-3 px-5 py-2.5 transition-colors hover:bg-canvas/60">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{g.display_name ?? formatPkMobile(g.phone_e164)}</span>
                      <span className="text-xs tabular-nums text-muted">
                        {g.stamps}/{g.visits_required}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {almost.total > 0 && (
              <div className="border-t border-line p-3">
                {usage.plan === "pro" ? (
                  <Button variant="secondary" size="sm" className="w-full" disabled>
                    <MessageCircle className="size-3.5" /> WhatsApp nudges arrive with messaging
                  </Button>
                ) : (
                  ctx.can.manageBilling && (
                    <Button asChild variant="soft" size="sm" className="w-full">
                      <Link href={`${base}/billing`}>
                        <Lock className="size-3.5" /> Nudge them on WhatsApp · Pro
                      </Link>
                    </Button>
                  )
                )}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <MessageCircle className="size-4 text-brand" />
              <p className="font-semibold">Win back lapsed guests</p>
              {usage.plan !== "pro" && (
                <Badge className="ml-auto">
                  <Lock className="size-3" /> Pro
                </Badge>
              )}
            </div>
            <p className="mt-2 text-sm text-muted">
              <span className="font-semibold text-ink">{pluralize(stats.atRisk, "guest")}</span> haven&apos;t been back in 30+ days. Send them a WhatsApp
              nudge with their progress.
            </p>
            {usage.plan !== "pro" ? (
              ctx.can.manageBilling && (
                <Button asChild variant="soft" size="sm" className="mt-4 w-full">
                  <Link href={`${base}/billing`}>Included with Pro</Link>
                </Button>
              )
            ) : (
              <Button variant="secondary" size="sm" className="mt-4 w-full" disabled>
                WhatsApp sending arrives with the messaging release
              </Button>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2">
              <QrCode className="size-4 text-brand" />
              <p className="font-semibold">Your QR poster</p>
            </div>
            <p className="mt-2 text-sm text-muted">Print it for every table and the counter. Guests join in 20 seconds.</p>
            <Button asChild variant="secondary" size="sm" className="mt-4 w-full">
              <Link href={`${base}/qr`}>Open poster</Link>
            </Button>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub }: { icon: typeof Users; label: string; value: number | string; sub: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" />
        {label}
      </div>
      <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-subtle">{sub}</p>
    </Card>
  );
}

function EmptyVisits({ base }: { base: string }) {
  return (
    <div className="flex flex-col items-center px-6 py-14 text-center">
      <div className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-muted">
        <UserPlus className="size-5" />
      </div>
      <p className="mt-3 font-medium">No visits yet</p>
      <p className="mt-1 max-w-xs text-sm text-muted">Scan your QR poster with your phone to join as a guest, then stamp yourself here.</p>
      <Button asChild variant="secondary" size="sm" className="mt-4">
        <Link href={`${base}/qr`}>Open QR poster</Link>
      </Button>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="grid gap-8">
      <Skeleton className="h-9 w-72" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
