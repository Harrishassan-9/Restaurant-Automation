import { ClipboardList, Gift, Hourglass, Repeat, Stamp, UserPlus, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFeed, TaskList, type DashboardTask } from "@/components/dashboard/dashboard";
import { StampCard } from "@/components/loyalty/stamp-card";
import { Greeting } from "@/components/dashboard/dashboard-client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { getAlmostThere, getAttention, getOverview } from "@/lib/dashboard/queries";
import { formatMoney, isoDaysAgo, pluralize } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { formatPkMobile } from "@/lib/phone";
import { getRestaurantBrand } from "@/lib/restaurant-brand";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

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
  const [program, stats, usage, almost, attention, profile, brand, ratings] = await Promise.all([
    getCurrentProgram(orgId),
    getOverview(orgId),
    getPlanUsage(orgId),
    getAlmostThere(orgId),
    getAttention(orgId, ctx.branch.id),
    supabase.from("profiles").select("full_name").eq("id", ctx.user.id).maybeSingle(),
    getRestaurantBrand(orgId),
    // Feedback is owner/manager only (RLS); others get no rows and don't see the card.
    supabase.from("feedback").select("rating").eq("organization_id", orgId).gte("created_at", isoDaysAgo(30)),
  ]);
  const base = `/app/${org}`;
  const ratingList = (ratings.data ?? []).map((r) => r.rating);
  const ratingCount = ratingList.length;
  const ratingAvg = ratingCount ? sum(ratingList) / ratingCount : null;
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
        href: `${base}/customers`,
        cta: "View",
      });
    }
    if (stats.atRisk > 0) {
      tasks.push({
        key: "lapsed",
        title: `Win back ${pluralize(stats.atRisk, "lapsed guest")}`,
        subject: "No visit in 30+ days",
        tag: { label: "Lapsed", tone: "warning" },
        href: `${base}/customers?segment=at-risk`,
        cta: "View",
      });
    }
  }

  const summary = `${tasks.length === 0 ? "Nothing needs you right now" : `${tasks.length} ${tasks.length === 1 ? "thing needs" : "things need"} you`}, and ${pluralize(visitsToday, "visit")} stamped today.`;

  // Today first: what the counter cares about, then the longer view.
  const tiles = [
    { label: "Visits today", value: visitsToday, sub: `${stats.stamped7d.toLocaleString("en-US")} stamped this week`, icon: Stamp, tone: "accent" },
    { label: "Guests on your card", value: stats.members, sub: `+${stats.newMembers7d} joined this week`, icon: Users, tone: "brand" },
    { label: "Came back", value: stats.returningMembers, sub: "two or more visits", icon: Repeat, tone: "brand" },
    { label: "Slipping away", value: stats.atRisk, sub: "no visit in 30+ days", icon: Hourglass, tone: "warning" },
  ] as const;

  return (
    // Laptop and up: exactly one screen (viewport minus the 56px top bar and the content padding).
    // The bottom row takes the height that's left; the two lists scroll inside their cards and the
    // loyalty card stays whole. Below ~670px of height the page scrolls rather than squash it.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 animate-fade-up xl:flex xl:h-[calc(100dvh-110px)] xl:min-h-[560px] xl:flex-col">
      {/* Greeting + the counter's shortcuts */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Greeting name={profile.data?.full_name ?? null} />
          <p className="mt-1 text-[15px] text-muted">{summary}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href={`${base}/orders`}>
              <ClipboardList className="size-4" /> Orders
              {attention.openOrders > 0 && <span className="rounded-full bg-accent px-1.5 text-xs font-semibold tabular-nums text-white">{attention.openOrders}</span>}
            </Link>
          </Button>
        </div>
      </div>

      {!program && (
        <Card className="flex items-center gap-4 p-5">
          <Gift className="size-5 text-brand" />
          <p className="text-sm text-muted">
            {ctx.can.manageProgram ? "Your loyalty card isn't set up yet. Stamping starts once it's ready." : "The owner hasn't set up the loyalty card yet. Stamping starts once it's ready."}
          </p>
          {ctx.can.manageProgram && (
            <Button asChild size="sm" className="ml-auto">
              <Link href={`${base}/setup`}>Design your card</Link>
            </Button>
          )}
        </Card>
      )}

      {/* Today strip */}
      <Card className="grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
        {tiles.map(({ label, value, sub, icon: Icon, tone }) => (
          <div key={label} className="flex items-start gap-3 bg-surface p-4 sm:p-5 xl:py-4 [@media(max-height:820px)]:xl:py-3">
            <span
              className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                tone === "accent" && "bg-accent/15 text-accent",
                tone === "brand" && "bg-brand-soft text-brand",
                tone === "warning" && "bg-warning-soft text-warning",
              )}
            >
              <Icon className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] text-muted">{label}</p>
              <p className="mt-0.5 text-2xl font-semibold tabular-nums tracking-tight">{value.toLocaleString("en-US")}</p>
              <p className="mt-0.5 truncate text-xs text-subtle">{sub}</p>
            </div>
          </div>
        ))}
      </Card>

      <div className="grid gap-4 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_340px]">
        {/* Who came in */}
        {/* contain:size: the lists don't set the row height, the loyalty card column does */}
        <Card className="flex flex-col xl:[contain:size]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <p className="font-semibold">Recent visits</p>
              <p className="text-[13px] text-muted">{pluralize(visits30, "visit")} in the last 30 days</p>
            </div>
            <Link href={`${base}/customers`} className="text-[13px] text-muted transition-colors hover:text-ink">
              All customers
            </Link>
          </div>
          {stats.recentVisits.length === 0 ? (
            <EmptyVisits base={base} />
          ) : (
            <ActivityFeed
              className="xl:mb-2 xl:max-h-none xl:min-h-0 xl:flex-1"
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
          className="xl:[contain:size] xl:[&_ul]:mb-2 xl:[&_ul]:max-h-none xl:[&_ul]:min-h-0 xl:[&_ul]:flex-1"
          tasks={tasks}
          info="New orders, unhappy guests from the last week, guests one visit from a reward and guests who stopped coming."
          allClear="No orders waiting, no unhappy guests and nobody slipping away."
        />

        {/* Your card and what it's earning */}
        <Card className="flex flex-col overflow-hidden xl:[contain:size]">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
            <p className="font-semibold">Your loyalty card</p>
            {ctx.can.manageProgram && (
              <Link href={`${base}/setup`} className="text-[13px] text-muted transition-colors hover:text-ink">
                Edit
              </Link>
            )}
          </div>
          {/* The card sits centred in whatever room the row leaves (my-auto: never pushed upward). */}
          <div className="flex min-h-0 flex-1 flex-col bg-surface-2/60 px-5 py-3">
            {program ? (
              <StampCard
                restaurantName={ctx.restaurant.name}
                logoUrl={brand.logoUrl}
                brandColor={brand.brandColor}
                rewardTitle={program.reward_title}
                visitsRequired={program.visits_required}
                stamps={Math.min(2, program.visits_required - 1)}
                minSpendLabel={program.min_spend_minor > 0 ? `Stamps on bills of ${formatMoney(program.min_spend_minor)} or more` : "Every visit earns a stamp"}
                className="w-full shrink-0 !p-4 xl:my-auto [@media(max-height:720px)]:xl:[zoom:0.88]"
              />
            ) : (
              <p className="py-8 text-center text-sm text-muted">Your card shows here once it&apos;s designed.</p>
            )}
          </div>
          <dl className="grid shrink-0 grid-cols-2 gap-px border-t border-line bg-line xl:grid-cols-4">
            {[
              { label: "Unlocked", value: stats.rewardsUnlocked30d.toLocaleString("en-US"), hint: "Rewards unlocked in the last 30 days" },
              { label: "Redeemed", value: stats.rewardsRedeemed30d.toLocaleString("en-US"), hint: "Rewards redeemed in the last 30 days" },
              { label: "1 visit away", value: almost.total.toLocaleString("en-US"), hint: "Guests one visit from a reward, ready for a nudge" },
              ...(ctx.can.exportCustomers
                ? [{ label: "Rating", value: ratingAvg === null ? "None" : `${ratingAvg.toFixed(1)} ★`, hint: ratingCount ? `Average of ${pluralize(ratingCount, "rating")} in the last 30 days` : "No ratings in the last 30 days", href: `${base}/feedback` }]
                : []),
            ].map((r) => (
              <div key={r.label} className="bg-surface px-3 py-2">
                <dt className="truncate text-xs text-muted" title={r.hint}>
                  {r.label}
                </dt>
                <dd className="font-semibold tabular-nums">
                  {"href" in r && r.href ? (
                    <Link href={r.href} className="hover:underline">
                      {r.value}
                    </Link>
                  ) : (
                    r.value
                  )}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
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
      <Skeleton className="h-24 rounded-xl" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="h-80 rounded-xl" />
        <Skeleton className="h-80 rounded-xl" />
      </div>
    </div>
  );
}
