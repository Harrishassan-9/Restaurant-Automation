import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate, formatMoney } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { guestUrl } from "@/lib/qr";
import { createAdminClient } from "@/lib/supabase/admin";
import { RestaurantActions } from "./restaurant-actions";

export const metadata: Metadata = { title: "Restaurant" };

const log = createLogger("admin.restaurant");

export default async function AdminRestaurant({ params }: PageProps<"/admin/restaurants/[id]">) {
  await requirePlatformAdmin();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const db = createAdminClient();
  const [org, members, branches, sub, program, audit, counts] = await Promise.all([
    db.from("organizations").select("*").eq("id", id).maybeSingle(),
    db.from("organization_members").select("user_id, role, created_at").eq("organization_id", id).order("created_at"),
    db.from("branches").select("id, name, city, public_code, is_active").eq("organization_id", id).order("created_at"),
    db.from("subscriptions").select("*").eq("organization_id", id).maybeSingle(),
    db.from("loyalty_programs").select("version, visits_required, window_days, min_spend_minor, reward_title").eq("organization_id", id).eq("is_current", true).maybeSingle(),
    db.from("audit_logs").select("id, action, actor_type, created_at, new_values").eq("organization_id", id).order("created_at", { ascending: false }).limit(15),
    db.rpc("admin_restaurants", { p_search: undefined, p_limit: 200, p_offset: 0 }),
  ]);
  if (org.error) log.error("org lookup failed", { id, error: org.error });
  if (!org.data) notFound();

  const o = org.data;
  // members.user_id references auth.users, so profiles are fetched by id rather than embedded.
  const memberIds = (members.data ?? []).map((m) => m.user_id);
  const { data: profiles } = memberIds.length
    ? await db.from("profiles").select("id, email, full_name").in("id", memberIds)
    : { data: [] };
  const profileOf = (userId: string) => profiles?.find((p) => p.id === userId);
  const stats = counts.data?.find((r) => r.id === id);
  const live = sub.data?.plan === "pro" && sub.data.status !== "canceled";

  return (
    <div className="grid gap-6 animate-fade-up">
      <Link href="/admin/restaurants" className="inline-flex w-fit items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> All restaurants
      </Link>
      <PageHeader
        title={o.name}
        description={`/${o.slug} · ${o.city ?? "No city"} · registered ${formatDate(o.created_at, { day: "numeric", month: "long", year: "numeric" })}`}
        actions={<RestaurantActions orgId={o.id} live={live} suspended={o.status === "suspended"} stripeManaged={!!sub.data?.stripe_subscription_id} />}
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Status" value={o.status === "suspended" ? <Badge tone="danger">Suspended</Badge> : live ? <Badge tone="success">Live</Badge> : <Badge>Not paid</Badge>} />
        <Stat label="Subscription" value={`${sub.data?.plan ?? "—"} · ${sub.data?.status ?? "—"}`} />
        <Stat label="Guests" value={stats?.members ?? 0} />
        <Stat label="Visits (30 days)" value={stats?.visits_30d ?? 0} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <p className="font-semibold">Team</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {(members.data ?? []).map((m) => (
              <li key={m.user_id} className="flex items-center justify-between py-2.5">
                <span>
                  <span className="font-medium">{profileOf(m.user_id)?.full_name ?? "—"}</span>
                  <span className="block text-xs text-muted">{profileOf(m.user_id)?.email}</span>
                </span>
                <Badge className="capitalize">{m.role}</Badge>
              </li>
            ))}
          </ul>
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
              <dt className="text-muted">Version</dt>
              <dd>v{program.data.version}</dd>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted">Not set up yet.</p>
          )}
          <p className="mt-5 font-semibold">Branches</p>
          <ul className="mt-2 grid gap-1.5 text-sm">
            {(branches.data ?? []).map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-3">
                <span className="truncate">{b.name}</span>
                <a href={guestUrl(b.public_code)} target="_blank" rel="noreferrer" className="inline-flex shrink-0 items-center gap-1 text-xs text-brand hover:underline">
                  Guest page <ExternalLink className="size-3" />
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>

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
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <Card className="p-4">
      <p className="text-[13px] text-muted">{label}</p>
      <div className="mt-2 text-lg font-semibold capitalize tabular-nums">{value}</div>
    </Card>
  );
}
