import { Gift, Stamp, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFeed, PipelineCard, TaskList, type DashboardTask } from "@/components/dashboard/dashboard";
import { Greeting } from "@/components/dashboard/dashboard-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { getOnboarding } from "@/lib/dashboard/onboarding";
import { getAlmostThere, getAttention, getOverview } from "@/lib/dashboard/queries";
import { formatMoney, pluralize } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { OnboardingChecklist } from "./onboarding-checklist";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage({ params }: PageProps<"/app/[org]">) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview params={params} />
    </Suspense>
  );
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const guestName = (c: { display_name: string | null; phone_e164: string } | null) => c?.display_name ?? (c ? formatPkMobile(c.phone_e164) : "A guest");

async function Overview({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();
  const [program, stats, usage, onboarding, almost, attention, profile] = await Promise.all([
    getCurrentProgram(orgId),
    getOverview(orgId),
    getPlanUsage(orgId),
    ctx.restaurant.role === "owner" ? getOnboarding(orgId, ctx.branch.id) : Promise.resolve(null),
    getAlmostThere(orgId),
    getAttention(orgId),
    supabase.from("profiles").select("full_name").eq("id", ctx.user.id).maybeSingle(),
  ]);
  const base = `/app/${org}`;
  const isLive = usage.plan === "pro";
  const { daily } = attention;
  const visits30 = sum(daily.map((d) => d.visits));
  const visitsToday = daily.at(-1)?.visits ?? 0;

  // What the team should act on, most urgent first.
  const tasks: DashboardTask[] = [];
  if (!isLive && ctx.can.manageBilling) {
    tasks.push({
      key: "live",
      title: "Go live so guests can join your card",
      subject: ctx.restaurant.name,
      tag: usage.blockedJoins > 0 ? { label: `${pluralize(usage.blockedJoins, "guest")} turned away this month`, tone: "danger" } : { label: "Not live", tone: "warning" },
      href: `${base}/billing`,
      cta: "Go live",
    });
  }
  if (attention.newOrders > 0) {
    tasks.push({
      key: "orders",
      title: `Accept ${pluralize(attention.newOrders, "new order")}`,
      subject: "Orders board",
      tag: { label: "Waiting", tone: "danger" },
      href: `${base}/orders`,
      cta: "Open",
    });
  }
  if (ctx.can.exportCustomers) {
    for (const f of attention.unhappy) {
      tasks.push({
        key: `fb-${f.id}`,
        title: `${guestName(f.customer)} rated you ${f.rating} of 5`,
        subject: f.comment ?? "No comment left",
        tag: { label: "Unhappy guest", tone: "warning" },
        href: `${base}/feedback`,
        cta: "Read",
      });
    }
    if (almost.total > 0) {
      tasks.push({
        key: "almost",
        title: `Nudge ${pluralize(almost.total, "guest")} one visit from a reward`,
        subject: almost.rows
          .map((g) => g.display_name ?? formatPkMobile(g.phone_e164))
          .slice(0, 3)
          .join(", "),
        tag: { label: "One visit away", tone: "brand" },
        href: isLive ? `${base}/messages` : `${base}/billing`,
        cta: isLive ? "Nudge" : "See Pro",
      });
    }
    if (stats.atRisk > 0) {
      tasks.push({
        key: "lapsed",
        title: `Win back ${pluralize(stats.atRisk, "lapsed guest")}`,
        subject: "No visit in 30+ days",
        tag: { label: "Lapsed", tone: "warning" },
        href: isLive ? `${base}/messages` : `${base}/billing`,
        cta: isLive ? "Message" : "See Pro",
      });
    }
  }

  const summary = `${tasks.length === 0 ? "Nothing needs you right now" : `${tasks.length} ${tasks.length === 1 ? "thing needs" : "things need"} you`}, and ${pluralize(visitsToday, "visit")} stamped today.`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 animate-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Greeting name={profile.data?.full_name ?? null} />
          <p className="mt-1 text-[15px] text-muted">{summary}</p>
        </div>
      </div>

      {onboarding && <OnboardingChecklist slug={org} restaurantName={ctx.restaurant.name} steps={onboarding} />}

      {!program && !onboarding && (
        <Card className="flex items-center gap-4 p-5">
          <Gift className="size-5 text-brand" />
          <p className="text-sm text-muted">The owner hasn&apos;t set up the loyalty card yet. Stamping starts once it&apos;s ready.</p>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <PipelineCard
          icon={Users}
          color="var(--brand)"
          label="Guests"
          info="Diners who joined your loyalty card by scanning your QR."
          link={{ href: `${base}/customers`, label: "Customers" }}
          value={stats.members.toLocaleString("en-US")}
          sub={`on your card, +${stats.newMembers7d} this week`}
          spark={daily.map((d) => d.new_members)}
          sparkEmpty="No sign-ups yet"
          rows={[
            { label: "Members", value: stats.members, hint: "Everyone on your loyalty card." },
            { label: "Joined this week", value: stats.newMembers7d, hint: "New members in the last 7 days." },
            { label: "Came back", value: stats.returningMembers, hint: "Members with two or more stamped visits." },
            { label: "Lapsed", value: stats.atRisk, hint: "No visit in the last 30 days. Worth a WhatsApp nudge." },
          ]}
        />
        <PipelineCard
          icon={Stamp}
          color="var(--accent)"
          label="Visits"
          info="Bills your team stamped on guests' cards."
          link={ctx.can.exportCustomers ? { href: `${base}/analytics`, label: "Analytics" } : undefined}
          value={visits30.toLocaleString("en-US")}
          sub="visits in the last 30 days"
          spark={daily.map((d) => d.visits)}
          sparkEmpty="No visits yet"
          rows={[
            { label: "Today", value: visitsToday, hint: "Bills stamped since midnight." },
            { label: "This week", value: stats.visits7d, hint: "All visits in the last 7 days, stamped or not." },
            { label: "Stamped this week", value: stats.stamped7d, hint: "Visits that earned a stamp: over the minimum spend, one a day." },
          ]}
        />
        <PipelineCard
          icon={Gift}
          color="var(--success)"
          label="Rewards"
          info={program ? `${program.reward_title} after ${program.visits_required} stamped visits.` : "Set up your loyalty card to start giving rewards."}
          link={ctx.can.manageProgram ? { href: `${base}/setup`, label: "Loyalty card" } : undefined}
          value={stats.rewardsUnlocked30d.toLocaleString("en-US")}
          sub={`unlocked in 30 days, ${stats.rewardsRedeemed30d} redeemed`}
          spark={daily.map((d) => d.rewards_unlocked)}
          sparkEmpty="No rewards yet"
          rows={[
            { label: "Unlocked, 30d", value: stats.rewardsUnlocked30d, hint: "Guests who completed their card." },
            { label: "Redeemed, 30d", value: stats.rewardsRedeemed30d, hint: "Rewards claimed at the counter." },
            { label: "One visit away", value: almost.total, hint: "Guests one stamp from a reward." },
          ]}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <Card className="flex flex-col xl:col-span-3">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <p className="font-semibold">Recent visits</p>
            <Link href={`${base}/customers`} className="text-[13px] text-muted transition-colors hover:text-ink">
              All customers
            </Link>
          </div>
          {stats.recentVisits.length === 0 ? (
            <EmptyVisits base={base} />
          ) : (
            <ActivityFeed
              empty="No visits yet."
              items={stats.recentVisits.map((v) => ({
                id: v.id,
                at: v.created_at,
                who: guestName(v.customer),
                amount: formatMoney(v.bill_amount_minor),
                reward: !!v.reward_id,
                note: v.result === "below_minimum_spend" ? "Below minimum" : v.result === "daily_limit_reached" ? "Already today" : undefined,
              }))}
            />
          )}
        </Card>
        <TaskList
          tasks={tasks}
          className="xl:col-span-2"
          info="New orders, unhappy guests from the last week, guests one visit from a reward and guests who stopped coming."
          allClear="No orders waiting, no unhappy guests and nobody slipping away."
        />
      </div>
    </div>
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
    <div className="grid gap-6">
      <Skeleton className="h-9 w-72" />
      <div className="grid gap-4 lg:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-56 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
