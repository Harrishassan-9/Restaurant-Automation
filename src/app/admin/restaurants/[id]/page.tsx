import { ArrowLeft, Download, ExternalLink, Mail, MessageCircle, Phone, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { getRestaurantDaily, listRestaurants } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate, formatMoney } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { formatPkMobile } from "@/lib/phone";
import { guestUrl } from "@/lib/qr";
import { createAdminClient } from "@/lib/supabase/admin";
import { RestaurantActivity } from "../../admin-charts";
import { StatusBadge } from "../../restaurant-table";
import { RestaurantActions } from "./restaurant-actions";
import { Suspense } from "react";
import { PageSkeleton } from "../../page-skeleton";

export const metadata: Metadata = { title: "Restaurant" };

const log = createLogger("admin.restaurant");
const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminRestaurant(props: PageProps<"/admin/restaurants/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminRestaurantContent {...props} />
    </Suspense>
  );
}

async function AdminRestaurantContent({ params }: PageProps<"/admin/restaurants/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = createAdminClient();
  const [org, members, branches, sub, program, audit, invoices, menuCount, daily] = await Promise.all([
    db.from("organizations").select("*").eq("id", id).maybeSingle(),
    db.from("organization_members").select("user_id, role, branch_id, created_at").eq("organization_id", id).order("created_at"),
    db.from("branches").select("id, name, city, address, public_code, is_active").eq("organization_id", id).order("created_at"),
    db.from("subscriptions").select("*").eq("organization_id", id).maybeSingle(),
    db.from("loyalty_programs").select("version, visits_required, window_days, min_spend_minor, reward_title").eq("organization_id", id).eq("is_current", true).maybeSingle(),
    db.from("audit_logs").select("id, action, actor_type, created_at").eq("organization_id", id).order("created_at", { ascending: false }).limit(15),
    db.from("invoices").select("id, number, status, amount_paid_minor, amount_due_minor, paid_at, created_at, invoice_pdf").eq("organization_id", id).order("created_at", { ascending: false }).limit(12),
    db.from("menu_items").select("id", { count: "exact", head: true }).eq("organization_id", id),
    getRestaurantDaily(id, 30),
  ]);
  if (org.error) log.error("org lookup failed", { id, error: org.error });
  if (!org.data) notFound();
  const o = org.data;

  // members.user_id references auth.users, so profiles are fetched by id rather than embedded.
  const memberIds = (members.data ?? []).map((m) => m.user_id);
  const [{ data: profiles }, list] = await Promise.all([
    memberIds.length ? db.from("profiles").select("id, email, full_name, phone").in("id", memberIds) : Promise.resolve({ data: [] as { id: string; email: string; full_name: string | null; phone: string | null }[] }),
    listRestaurants(o.slug, 1, 10),
  ]);
  const profileOf = (userId: string) => profiles?.find((p) => p.id === userId);
  const stats = list.rows.find((r) => r.id === id);
  const owner = (members.data ?? []).find((m) => m.role === "owner");
  const ownerProfile = owner ? profileOf(owner.user_id) : undefined;
  const contactPhone = ownerProfile?.phone ?? o.phone;
  const live = sub.data?.plan === "pro" && sub.data.status !== "canceled";
  const branchName = new Map((branches.data ?? []).map((b) => [b.id, b.name]));
  const totals = daily.reduce((a, d) => ({ visits: a.visits + d.visits, spend: a.spend + Number(d.spend_minor) }), { visits: 0, spend: 0 });

  return (
    <div className="grid gap-6 animate-fade-up">
      <Link href="/admin/restaurants" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All restaurants
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {o.name} {stats && <StatusBadge r={stats} />}
          </span>
        }
        description={`/${o.slug} · ${o.city ?? "No city"} · registered ${formatDate(o.created_at, { day: "numeric", month: "long", year: "numeric" })} · setup ${o.setup_status.replace("_", " ")}`}
        actions={<RestaurantActions orgId={o.id} live={live} suspended={o.status === "suspended"} stripeManaged={!!sub.data?.stripe_subscription_id} />}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid content-start gap-6">
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            <Stat label="Guests" value={(stats?.members ?? 0).toLocaleString("en-US")} />
            <Stat label="Visits (30 days)" value={totals.visits.toLocaleString("en-US")} />
            <Stat label="Bills (30 days)" value={formatMoney(totals.spend)} />
            <Stat label="Revenue to us" value={usd(Number(stats?.revenue_minor ?? 0))} />
          </div>
          <Card className="p-5">
            <p className="font-semibold">Activity, last 30 days</p>
            <p className="mb-4 mt-0.5 text-[13px] text-muted">Returning guests vs new members. A healthy restaurant shows mostly green.</p>
            <RestaurantActivity days={daily} />
          </Card>

          <Card className="overflow-hidden">
            <p className="border-b border-line px-5 py-4 font-semibold">Team</p>
            <ul className="divide-y divide-line text-sm">
              {(members.data ?? []).map((m) => {
                const p = profileOf(m.user_id);
                return (
                  <li key={m.user_id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p?.full_name ?? "—"}</p>
                      <p className="truncate text-xs text-muted">
                        {p?.email} · {m.branch_id ? branchName.get(m.branch_id) : "All branches"}
                      </p>
                    </div>
                    <Badge className="capitalize">{m.role}</Badge>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card className="overflow-hidden">
            <p className="border-b border-line px-5 py-4 font-semibold">Invoices</p>
            {invoices.data?.length ? (
              <ul className="divide-y divide-line text-sm">
                {invoices.data.map((inv) => (
                  <li key={inv.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="flex-1 font-medium">{inv.number ?? inv.id.slice(-8)}</span>
                    <span className="text-xs text-muted">{formatDate(inv.paid_at ?? inv.created_at)}</span>
                    <span className="w-20 text-right tabular-nums">{usd(inv.status === "paid" ? inv.amount_paid_minor : inv.amount_due_minor)}</span>
                    <Badge tone={inv.status === "paid" ? "success" : "warning"} className="capitalize">
                      {inv.status}
                    </Badge>
                    {inv.invoice_pdf && (
                      <a href={inv.invoice_pdf} target="_blank" rel="noreferrer" aria-label="Download invoice PDF" className="text-muted hover:text-brand">
                        <Download className="size-4" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-sm text-muted">No invoices yet{sub.data?.stripe_subscription_id ? "." : " (Pro granted manually or not paid)."}</p>
            )}
          </Card>

          <Card className="overflow-hidden">
            <p className="border-b border-line px-5 py-4 font-semibold">Recent activity</p>
            {audit.data?.length ? (
              <ul className="divide-y divide-line text-sm">
                {audit.data.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-4 px-5 py-2.5">
                    <span className="font-mono text-xs">{a.action}</span>
                    <span className="text-xs text-muted">
                      {a.actor_type} · {formatDate(a.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-muted">No activity yet.</p>
            )}
          </Card>
        </div>

        <div className="grid content-start gap-6">
          <Card className="p-5">
            <p className="font-semibold">Point of contact</p>
            <div className="mt-4 flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand">
                <UserRound className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="truncate font-medium">{ownerProfile?.full_name ?? "Owner"}</p>
                <p className="text-xs text-muted">Owner since {owner ? formatDate(owner.created_at, { month: "short", year: "numeric" }) : "—"}</p>
              </div>
            </div>
            <div className="mt-4 grid gap-2">
              {ownerProfile?.email && (
                <a href={`mailto:${ownerProfile.email}`} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-sm transition-colors hover:border-line-strong">
                  <Mail className="size-4 text-brand" />
                  <span className="truncate">{ownerProfile.email}</span>
                </a>
              )}
              {contactPhone && (
                <>
                  <a href={`tel:${contactPhone}`} className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-sm transition-colors hover:border-line-strong">
                    <Phone className="size-4 text-brand" />
                    {formatPkMobile(contactPhone)}
                  </a>
                  <a
                    href={`https://wa.me/${contactPhone.replace(/\D/g, "")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-2.5 rounded-md border border-line px-3 py-2 text-sm transition-colors hover:border-line-strong"
                  >
                    <MessageCircle className="size-4 text-brand" /> WhatsApp
                  </a>
                </>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <p className="font-semibold">Subscription</p>
            <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-muted">Plan</dt>
              <dd className="capitalize">{sub.data?.plan === "pro" ? "Pro" : "Not paid"}</dd>
              <dt className="text-muted">Status</dt>
              <dd className="capitalize">{sub.data?.status?.replace("_", " ") ?? "—"}</dd>
              <dt className="text-muted">Renews</dt>
              <dd>{sub.data?.current_period_end ? formatDate(sub.data.current_period_end, { day: "numeric", month: "short", year: "numeric" }) : "—"}</dd>
              <dt className="text-muted">Billing</dt>
              <dd>{sub.data?.stripe_subscription_id ? "Stripe" : live ? "Granted by admin" : "—"}</dd>
            </dl>
          </Card>

          <Card className="p-5">
            <p className="font-semibold">Loyalty card</p>
            {program.data ? (
              <dl className="mt-3 grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-muted">Reward</dt>
                <dd>{program.data.reward_title}</dd>
                <dt className="text-muted">Rule</dt>
                <dd>
                  {program.data.visits_required} visits / {program.data.window_days} days
                </dd>
                <dt className="text-muted">Minimum bill</dt>
                <dd>{formatMoney(program.data.min_spend_minor)}</dd>
                <dt className="text-muted">Menu items</dt>
                <dd>{menuCount.count ?? 0}</dd>
              </dl>
            ) : (
              <p className="mt-3 text-sm text-muted">Not set up yet.</p>
            )}
            <p className="mt-5 font-semibold">Branches</p>
            <ul className="mt-2 grid gap-2 text-sm">
              {(branches.data ?? []).map((b) => (
                <li key={b.id} className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className={b.is_active ? "" : "text-muted line-through"}>{b.name}</span>
                    {b.address && <span className="block truncate text-xs text-muted">{b.address}</span>}
                  </span>
                  <a href={guestUrl(b.public_code)} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs text-brand hover:underline">
                    Guest page <ExternalLink className="size-3" />
                  </a>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="text-[13px] text-muted">{label}</p>
      <div className="mt-2 text-xl font-semibold tabular-nums">{value}</div>
    </Card>
  );
}
