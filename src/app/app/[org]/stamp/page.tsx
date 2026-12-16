import { CalendarClock, Gift, Receipt, Stamp } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActivityFeed } from "@/components/dashboard/dashboard";
import { Card } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { formatMoney, pluralize } from "@/lib/format";
import { getBranchToday, getCurrentProgram, type BranchToday, type Program } from "@/lib/loyalty/queries";
import { formatPkMobile } from "@/lib/phone";
import { StampTerminal } from "./stamp-terminal";

export const metadata: Metadata = { title: "Stamp a visit" };

export default function StampPage({ params }: PageProps<"/app/[org]/stamp">) {
  return (
    <Suspense fallback={<StampSkeleton />}>
      <StampContent params={params} />
    </Suspense>
  );
}

async function StampContent({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const [program, today] = await Promise.all([
    getCurrentProgram(ctx.restaurant.organization_id),
    getBranchToday(ctx.restaurant.organization_id, ctx.branch.id),
  ]);
  const base = `/app/${org}`;

  return (
    // Laptop and up: exactly one screen (viewport minus the top bar and content padding); the
    // visit list scrolls inside its card. Below ~670px of height the page scrolls instead.
    <div className="grid gap-5 animate-fade-up xl:flex xl:h-[calc(100dvh-110px)] xl:min-h-[560px] xl:flex-col">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Stamp a visit</h1>
        <p className="mt-1 text-sm text-muted">
          {ctx.branch.name}
          {program && ` · ${program.visits_required} stamps earn a ${program.reward_title.toLowerCase()}`}
        </p>
      </div>

      <div className="grid items-start gap-5 xl:min-h-0 xl:flex-1 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-stretch">
        <StampTerminal
          slug={org}
          program={
            program
              ? { rewardTitle: program.reward_title, minSpendMinor: program.min_spend_minor, visitsRequired: program.visits_required }
              : null
          }
          canSetup={ctx.can.manageProgram}
        />
        <div className="grid gap-5 md:grid-cols-2 xl:flex xl:h-full xl:min-h-0 xl:flex-col">
          <TodayCard today={today} base={base} />
          {program && <RulesCard program={program} canEdit={ctx.can.manageProgram} base={base} />}
        </div>
      </div>
    </div>
  );
}

const guestName = (c: { display_name: string | null; phone_e164: string } | null) => c?.display_name ?? (c ? formatPkMobile(c.phone_e164) : "A guest");

function TodayCard({ today, base }: { today: BranchToday; base: string }) {
  const tiles = [
    { label: "Stamps", value: today.stamps },
    { label: "Visits", value: today.visits },
    { label: "Redeemed", value: today.redeemed },
  ];
  return (
    <Card className="flex flex-col overflow-hidden xl:min-h-0 xl:flex-1">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <p className="font-semibold">Today at this branch</p>
        <Link href={`${base}/customers`} className="text-[13px] text-muted transition-colors hover:text-ink">
          All customers
        </Link>
      </div>
      <div className="grid grid-cols-3 gap-px border-b border-line bg-line">
        {tiles.map((t) => (
          <div key={t.label} className="bg-surface px-4 py-3">
            <p className="text-xl font-semibold tabular-nums">{t.value.toLocaleString("en-US")}</p>
            <p className="text-xs text-muted">{t.label}</p>
          </div>
        ))}
      </div>
      <ActivityFeed
        className="xl:mb-2 xl:max-h-none xl:min-h-0 xl:flex-1"
        empty="No visits yet today. Stamps you add show up here."
        items={today.recent.map((v) => ({
          id: v.id,
          at: v.created_at,
          who: guestName(v.customer),
          amount: formatMoney(v.bill_amount_minor),
          reward: !!v.reward_id,
          note: v.result === "below_minimum_spend" ? "Below minimum" : v.result === "daily_limit_reached" ? "Already today" : undefined,
        }))}
      />
    </Card>
  );
}

function RulesCard({ program, canEdit, base }: { program: Program; canEdit: boolean; base: string }) {
  const rules = [
    { icon: Stamp, label: "Stamps for a reward", value: String(program.visits_required) },
    { icon: Receipt, label: "Minimum bill", value: program.min_spend_minor > 0 ? formatMoney(program.min_spend_minor) : "None" },
    { icon: CalendarClock, label: "Stamps count for", value: pluralize(program.window_days, "day") },
    { icon: Gift, label: "Reward valid for", value: pluralize(program.reward_validity_days, "day") },
  ];
  return (
    <Card className="shrink-0 overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <p className="font-semibold">Card rules</p>
        {canEdit && (
          <Link href={`${base}/setup`} className="text-[13px] text-muted transition-colors hover:text-ink">
            Edit
          </Link>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-px bg-line">
        {rules.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-start gap-2.5 bg-surface px-5 py-3">
            <Icon className="mt-0.5 size-4 shrink-0 text-subtle" />
            <div className="flex min-w-0 flex-col-reverse">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-sm font-semibold tabular-nums">{value}</dd>
            </div>
          </div>
        ))}
      </dl>
      <p className="border-t border-line px-5 py-2.5 text-xs text-muted">One stamp per guest per day. Extra visits are still recorded.</p>
    </Card>
  );
}

function StampSkeleton() {
  return (
    <div className="grid gap-5">
      <Skeleton className="h-14 w-64" />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Skeleton className="h-[520px] rounded-xl" />
        <div className="grid gap-5">
          <Skeleton className="h-72 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
