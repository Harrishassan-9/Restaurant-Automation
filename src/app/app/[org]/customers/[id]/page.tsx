import { ArrowLeft, CalendarDays, Gift, Phone, Repeat, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StampCard } from "@/components/loyalty/stamp-card";
import { Badge, Card } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { DEFAULT_BRAND_COLOR } from "@/lib/brand-color";
import { formatDate, formatMoney } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { createLogger } from "@/lib/logger";
import { menuImageUrl } from "@/lib/menu-image";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { CustomerName, VisitHistory, type VisitRow } from "./customer-detail";

export const metadata: Metadata = { title: "Guest" };

const log = createLogger("customers.detail.page");

interface StaffCard {
  progress: { visits_required: number; stamps: number; remaining: number; oldest_stamp_expires_at: string | null } | null;
  rewards: { id: string; title: string; unlocked_at: string; expires_at: string; redeemed_at: string | null; status: string }[];
}

export default function CustomerPage({ params }: PageProps<"/app/[org]/customers/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-6">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      }
    >
      <Customer params={params} />
    </Suspense>
  );
}

async function Customer({ params }: { params: Promise<{ org: string; id: string }> }) {
  const { org, id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [{ data: c, error }, card, visits, branches, program, { data: org_ }] = await Promise.all([
    supabase
      .from("customers")
      .select("id, phone_e164, display_name, counted_visits, total_visits, total_spend_minor, last_visit_at, created_at, marketing_opt_in")
      .eq("id", id)
      .eq("organization_id", orgId)
      .maybeSingle(),
    supabase.rpc("staff_customer_card", { p_customer: id }),
    supabase
      .from("visits")
      .select("id, created_at, bill_amount_minor, result, reward_id, branch_id, voided_at, void_reason")
      .eq("organization_id", orgId)
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase.from("branches").select("id, name").eq("organization_id", orgId),
    getCurrentProgram(orgId),
    supabase.from("organizations").select("brand_color, logo_path").eq("id", orgId).single(),
  ]);
  if (error) {
    log.error("could not load customer", { orgId, customerId: id, error });
    throw error;
  }
  if (!c) notFound();
  if (visits.error) log.error("could not load visits", { customerId: id, error: visits.error });

  const staffCard = card.data as unknown as StaffCard | null;
  const branchName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const multiBranch = (branches.data?.length ?? 0) > 1;
  const rows: VisitRow[] = (visits.data ?? []).map((v) => ({
    id: v.id,
    createdAt: v.created_at,
    billMinor: v.bill_amount_minor,
    result: v.result,
    usedForReward: !!v.reward_id,
    branch: multiBranch ? (branchName.get(v.branch_id) ?? null) : null,
    voided: !!v.voided_at,
    voidReason: v.void_reason,
  }));
  const avgBill = c.total_visits ? Math.round(c.total_spend_minor / c.total_visits) : 0;

  return (
    <div className="grid gap-6 animate-fade-up">
      <Link href={`/app/${org}/customers`} className="inline-flex w-fit items-center gap-1.5 text-[13px] font-medium text-muted transition-colors hover:text-ink">
        <ArrowLeft className="size-4" /> All customers
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <CustomerName slug={org} customerId={c.id} initial={c.display_name ?? ""} phone={formatPkMobile(c.phone_e164)} canEdit={ctx.can.voidVisits} />
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="size-3.5" /> {formatPkMobile(c.phone_e164)}
            </span>
            <span>Joined {formatDate(c.created_at, { day: "numeric", month: "short", year: "numeric" })}</span>
            {c.marketing_opt_in && <Badge tone="success">WhatsApp opt-in</Badge>}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Repeat} label="Stamped visits" value={String(c.counted_visits)} />
        <Stat icon={CalendarDays} label="Last visit" value={c.last_visit_at ? formatDate(c.last_visit_at) : "—"} />
        <Stat icon={Wallet} label="Total spend" value={formatMoney(c.total_spend_minor)} />
        <Stat icon={Wallet} label="Average bill" value={avgBill ? formatMoney(avgBill) : "—"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <VisitHistory slug={org} customerId={c.id} visits={rows} canVoid={ctx.can.voidVisits} />

        <div className="grid content-start gap-4">
          {program && staffCard?.progress && (
            <Card className="p-5">
              <p className="mb-4 font-semibold">Current card</p>
              <StampCard
                restaurantName={ctx.restaurant.name}
                logoUrl={menuImageUrl(org_?.logo_path ?? null)}
                brandColor={org_?.brand_color ?? DEFAULT_BRAND_COLOR}
                rewardTitle={program.reward_title}
                visitsRequired={staffCard.progress.visits_required}
                stamps={staffCard.progress.stamps}
                minSpendLabel={staffCard.progress.remaining === 1 ? "One visit away from a reward" : `${staffCard.progress.remaining} visits to go`}
              />
              {staffCard.progress.oldest_stamp_expires_at && staffCard.progress.stamps > 0 && (
                <p className="mt-3 text-xs text-muted">Oldest stamp expires {formatDate(staffCard.progress.oldest_stamp_expires_at)}.</p>
              )}
            </Card>
          )}

          <Card className="overflow-hidden">
            <div className="flex items-center gap-2 border-b border-line px-5 py-4">
              <Gift className="size-4 text-brand" />
              <p className="font-semibold">Rewards</p>
            </div>
            {!staffCard?.rewards.length ? (
              <p className="px-5 py-6 text-sm text-muted">No rewards unlocked yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {staffCard.rewards.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{r.title}</p>
                      <p className="text-xs text-muted">
                        Unlocked {formatDate(r.unlocked_at)}
                        {r.status === "redeemed" && r.redeemed_at ? ` · used ${formatDate(r.redeemed_at)}` : r.status === "available" ? ` · valid until ${formatDate(r.expires_at)}` : ""}
                      </p>
                    </div>
                    <Badge tone={r.status === "available" ? "success" : r.status === "redeemed" ? "brand" : "neutral"} className="capitalize">
                      {r.status === "available" ? "Ready" : r.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Repeat; label: string; value: string }) {
  return (
    <Card className="p-4">
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <Icon className="size-4" /> {label}
      </div>
      <p className="mt-2 text-xl font-semibold tracking-tight tabular-nums">{value}</p>
    </Card>
  );
}
