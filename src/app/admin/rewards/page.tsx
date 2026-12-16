import { ChevronLeft, ChevronRight, CircleCheck, Gift, Hourglass, Layers, Percent, TimerOff, X, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { formatDate, isoDaysAgo } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { PageSkeleton } from "../page-skeleton";

export const metadata: Metadata = { title: "Rewards" };

const PAGE_SIZE = 40;
const STATUSES: { id: "all" | "available" | "redeemed" | "expired"; label: string; icon: LucideIcon }[] = [
  { id: "all", label: "All", icon: Layers },
  { id: "available", label: "Waiting", icon: Hourglass },
  { id: "redeemed", label: "Redeemed", icon: CircleCheck },
  { id: "expired", label: "Expired", icon: TimerOff },
];
type Status = (typeof STATUSES)[number]["id"];

const STATUS_STYLE: Record<string, { label: string; className: string; icon: LucideIcon }> = {
  available: { label: "Waiting", className: "bg-warning-soft text-warning", icon: Hourglass },
  redeemed: { label: "Redeemed", className: "bg-success-soft text-success", icon: CircleCheck },
  expired: { label: "Expired", className: "bg-surface-2 text-muted", icon: TimerOff },
  void: { label: "Voided", className: "bg-danger-soft text-danger", icon: X },
};

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminRewards(props: PageProps<"/admin/rewards">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminRewardsContent {...props} />
    </Suspense>
  );
}

async function AdminRewardsContent({ searchParams }: PageProps<"/admin/rewards">) {
  // The snapshot runs the admin check; service-role reads only start after it.
  const snap = await getAdminSnapshot();
  const sp = await searchParams;
  const status: Status = STATUSES.some((s) => s.id === sp.status) ? (sp.status as Status) : "all";
  const orgFilter = typeof sp.org === "string" && snap.rows.some((r) => r.id === sp.org) ? sp.org : null;
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const db = createAdminClient();
  const since30 = isoDaysAgo(30);
  const head = { count: "exact", head: true } as const;

  let list = db
    .from("rewards")
    .select("id, organization_id, customer_id, title, status, unlocked_at, redeemed_at, expires_at", { count: "exact" })
    .order("unlocked_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (status !== "all") list = list.eq("status", status);
  if (orgFilter) list = list.eq("organization_id", orgFilter);

  // Tab counts follow the restaurant filter so the numbers match the table.
  const tabCount = (s: Status) => {
    let c = db.from("rewards").select("id", head);
    if (s !== "all") c = c.eq("status", s);
    if (orgFilter) c = c.eq("organization_id", orgFilter);
    return c;
  };

  const [rewards, unlocked30, redeemed30, waiting, recentByOrg, ...tabs] = await Promise.all([
    list,
    db.from("rewards").select("id", head).gte("unlocked_at", since30),
    db.from("rewards").select("id", head).eq("status", "redeemed").gte("redeemed_at", since30),
    db.from("rewards").select("id", head).eq("status", "available"),
    db.from("rewards").select("organization_id, status").gte("unlocked_at", isoDaysAgo(90)).limit(5000),
    ...STATUSES.map((s) => tabCount(s.id)),
  ]);
  for (const res of [rewards, unlocked30, redeemed30, waiting, recentByOrg, ...tabs]) if (res.error) throw res.error;
  const counts = Object.fromEntries(STATUSES.map((s, i) => [s.id, tabs[i]!.count ?? 0])) as Record<Status, number>;

  const customerIds = [...new Set((rewards.data ?? []).map((r) => r.customer_id))];
  const { data: customers, error: customerError } = customerIds.length
    ? await db.from("customers").select("id, display_name, phone_e164").in("id", customerIds)
    : { data: [], error: null };
  if (customerError) throw customerError;
  const guest = new Map((customers ?? []).map((c) => [c.id, { name: c.display_name, phone: formatPkMobile(c.phone_e164) }]));
  const orgName = new Map(snap.rows.map((r) => [r.id, r.name]));

  // Leaderboard: rewards granted per restaurant in 90 days, with how many were redeemed.
  const byOrg = new Map<string, { granted: number; redeemed: number }>();
  for (const r of recentByOrg.data ?? []) {
    const e = byOrg.get(r.organization_id) ?? { granted: 0, redeemed: 0 };
    e.granted++;
    if (r.status === "redeemed") e.redeemed++;
    byOrg.set(r.organization_id, e);
  }
  const leaders = [...byOrg.entries()].sort((a, b) => b[1].granted - a[1].granted).slice(0, 8);
  const topGranted = Math.max(1, ...leaders.map(([, v]) => v.granted));

  const total = rewards.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const granted = unlocked30.count ?? 0;
  const rate = granted > 0 ? Math.round(((redeemed30.count ?? 0) / granted) * 100) : 0;
  const href = (next: { status?: Status; org?: string | null; page?: number }) => {
    const params = new URLSearchParams();
    const s = next.status ?? status;
    const o = next.org === undefined ? orgFilter : next.org;
    if (s !== "all") params.set("status", s);
    if (o) params.set("org", o);
    if ((next.page ?? 1) > 1) params.set("page", String(next.page));
    const qs = params.toString();
    return `/admin/rewards${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Rewards</h1>
        <p className="mt-1 text-sm text-muted">Every reward restaurants have granted on their loyalty cards, and whether guests came back to claim it.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat icon={Gift} color="var(--brand)" label="Granted" value={granted.toLocaleString("en-US")} sub="cards completed in 30 days" />
        <Stat icon={CircleCheck} color="var(--success)" label="Redeemed" value={(redeemed30.count ?? 0).toLocaleString("en-US")} sub="claimed at the counter, 30 days" />
        <Stat icon={Percent} color="var(--accent)" label="Redemption rate" value={`${rate}%`} sub="redeemed vs granted, 30 days" />
        <Stat icon={Hourglass} color="var(--warning)" label="Waiting to redeem" value={(waiting.count ?? 0).toLocaleString("en-US")} sub="a reason for guests to come back" />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-1 border-b border-line px-3 py-2">
            {STATUSES.map(({ id, label, icon: Icon }) => (
              <Link
                key={id}
                href={href({ status: id })}
                aria-current={status === id ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                  status === id ? "bg-surface-2 text-ink" : "text-muted hover:text-ink",
                )}
              >
                <Icon className="size-3.5" />
                {label}
                <span className={cn("rounded-full px-1.5 text-[11px] tabular-nums", status === id ? "bg-surface text-ink" : "bg-surface-2 text-muted")}>
                  {counts[id].toLocaleString("en-US")}
                </span>
              </Link>
            ))}
            {orgFilter && (
              <Link
                href={href({ org: null })}
                className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-[13px] text-muted transition-colors hover:text-ink"
                aria-label="Show all restaurants"
              >
                {orgName.get(orgFilter)} <X className="size-3.5" />
              </Link>
            )}
          </div>
          {(rewards.data ?? []).length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
              <Gift className="size-7 text-subtle" />
              <p className="font-medium">No rewards here yet</p>
              <p className="max-w-xs text-sm text-muted">Rewards appear when a guest completes a restaurant&apos;s loyalty card.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-sm">
                <thead>
                  <tr className="border-b border-line text-left text-xs text-subtle">
                    <th className="whitespace-nowrap px-4 py-2.5 font-medium">Restaurant</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">Guest</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">Reward</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">Status</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">Granted</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-medium">Claimed / due by</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {(rewards.data ?? []).map((r) => {
                    const st = STATUS_STYLE[r.status] ?? STATUS_STYLE.expired!;
                    const g = guest.get(r.customer_id);
                    const name = orgName.get(r.organization_id) ?? "Restaurant";
                    return (
                      <tr key={r.id} className="transition-colors hover:bg-surface-2/40">
                        <td className="px-4 py-2.5">
                          <Link href={href({ org: r.organization_id, page: 1 })} className="inline-flex max-w-[210px] items-center gap-2 hover:text-brand" title="Show only this restaurant">
                            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-brand-soft text-[11px] font-semibold text-brand">{name.trim()[0]?.toUpperCase()}</span>
                            <span className="truncate font-medium">{name}</span>
                          </Link>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5">
                          {g?.name ? (
                            <>
                              <span>{g.name}</span>
                              <span className="block text-xs text-subtle">{g.phone}</span>
                            </>
                          ) : (
                            <span className="text-muted">{g?.phone ?? "Guest"}</span>
                          )}
                        </td>
                        <td className="max-w-[240px] px-3 py-2.5">
                          <span className="flex items-center gap-2">
                            <Gift className="size-3.5 shrink-0 text-accent" />
                            <span className="truncate">{r.title}</span>
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", st.className)}>
                            <st.icon className="size-3" />
                            {st.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-muted">{formatDate(r.unlocked_at, { day: "numeric", month: "short" })}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-[13px] text-muted">
                          {r.redeemed_at
                            ? formatDate(r.redeemed_at, { day: "numeric", month: "short" })
                            : r.status === "available"
                              ? `by ${formatDate(r.expires_at, { day: "numeric", month: "short" })}`
                              : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="flex items-center justify-between border-t border-line px-4 py-3 text-[13px] text-muted">
              <span>
                {total.toLocaleString("en-US")} rewards · page {page} of {pages}
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Button asChild variant="secondary" size="sm">
                    <Link href={href({ page: page - 1 })}>
                      <ChevronLeft className="size-4" /> Previous
                    </Link>
                  </Button>
                )}
                {page < pages && (
                  <Button asChild variant="secondary" size="sm">
                    <Link href={href({ page: page + 1 })}>
                      Next <ChevronRight className="size-4" />
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          )}
        </Card>

        <Card className="h-fit">
          <div className="border-b border-line px-5 py-4">
            <p className="font-semibold">Most rewarding restaurants</p>
            <p className="mt-0.5 text-[13px] text-muted">Rewards granted in the last 90 days. Click one to filter.</p>
          </div>
          {leaders.length === 0 ? (
            <p className="px-5 py-8 text-sm text-muted">No rewards granted in the last 90 days.</p>
          ) : (
            <ol className="divide-y divide-line">
              {leaders.map(([id, v], i) => {
                const name = orgName.get(id) ?? "Restaurant";
                return (
                  <li key={id}>
                    <Link href={href({ org: id, status: "all", page: 1 })} className={cn("group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-surface-2/40", orgFilter === id && "bg-surface-2/60")}>
                      <span className="w-4 shrink-0 text-right text-xs font-medium tabular-nums text-subtle">{i + 1}</span>
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-brand-soft text-xs font-semibold text-brand">{name.trim()[0]?.toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="truncate text-sm font-medium group-hover:text-brand">{name}</span>
                          <span className="shrink-0 text-sm font-semibold tabular-nums">{v.granted}</span>
                        </div>
                        <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-surface-2">
                          <span className="bg-success" style={{ width: `${(v.redeemed / topGranted) * 100}%` }} />
                          <span className="bg-accent" style={{ width: `${((v.granted - v.redeemed) / topGranted) * 100}%` }} />
                        </div>
                        <p className="mt-1 text-xs text-muted">{Math.round((v.redeemed / v.granted) * 100)}% redeemed</p>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="flex gap-4 border-t border-line px-5 py-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-success" /> Redeemed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-[2px] bg-accent" /> Not yet
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, color, label, value, sub }: { icon: LucideIcon; color: string; label: string; value: string; sub: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2">
        <span className="flex size-6 items-center justify-center rounded-md" style={{ background: color, color: "var(--surface)" }}>
          <Icon className="size-3.5" />
        </span>
        <p className="text-sm font-medium">{label}</p>
      </div>
      <p className="mt-4 text-[32px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
      <p className="mt-2 text-[13px] text-muted">{sub}</p>
    </Card>
  );
}
