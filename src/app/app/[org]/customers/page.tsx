import { Download, Lock, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { formatDate, formatMoney, pluralize } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

const log = createLogger("customers.page");
const PAGE_SIZE = 50;

/** Guests whose last visit is older than this ISO timestamp count as "at risk". */
function lapsedCutoff() {
  return new Date(Date.now() - 30 * 86_400_000).toISOString();
}

export default function CustomersPage({ params }: PageProps<"/app/[org]/customers">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-xl" />}>
      <Customers params={params} />
    </Suspense>
  );
}

async function Customers({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [{ data: customers, error }, usage] = await Promise.all([
    supabase
      .from("customers")
      .select("id, phone_e164, display_name, counted_visits, total_visits, total_spend_minor, last_visit_at, created_at, marketing_opt_in")
      .eq("organization_id", orgId)
      .order("last_visit_at", { ascending: false, nullsFirst: false })
      .limit(PAGE_SIZE),
    getPlanUsage(orgId),
  ]);
  if (error) {
    log.error("could not load customers", { orgId, error });
    throw error;
  }

  const isPro = usage.plan === "pro";
  const lapsedBefore = lapsedCutoff();

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Customers"
        description={`${pluralize(usage.members, "loyalty member")}.`}
        actions={
          isPro ? (
            <Button variant="secondary" disabled title="CSV export ships with the analytics release">
              <Download className="size-4" /> Export CSV
            </Button>
          ) : (
            ctx.can.manageBilling && (
              <Button asChild variant="secondary">
                <Link href={`/app/${org}/billing`}>
                  <Lock className="size-4" /> Export CSV · Pro
                </Link>
              </Button>
            )
          )
        }
      />

      <Card className="overflow-hidden">
        {!customers?.length ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-muted">
              <Users className="size-5" />
            </div>
            <p className="mt-3 font-medium">No members yet</p>
            <p className="mt-1 max-w-xs text-sm text-muted">Guests appear here as soon as they scan your QR and join.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-line bg-canvas/60 text-left text-xs font-medium text-muted">
                  <th className="px-5 py-3 font-medium">Guest</th>
                  <th className="px-3 py-3 font-medium">Stamps</th>
                  <th className="px-3 py-3 font-medium">Visits</th>
                  <th className="px-3 py-3 text-right font-medium">Spend</th>
                  <th className="px-3 py-3 font-medium">Last visit</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {customers.map((c) => {
                  const lapsed = !!c.last_visit_at && c.last_visit_at < lapsedBefore;
                  return (
                    <tr key={c.id} className="transition-colors hover:bg-canvas/60">
                      <td className="px-5 py-3">
                        <p className="font-medium">{c.display_name ?? formatPkMobile(c.phone_e164)}</p>
                        <p className="text-xs text-muted">Joined {formatDate(c.created_at)}</p>
                      </td>
                      <td className="px-3 py-3 tabular-nums">{c.counted_visits}</td>
                      <td className="px-3 py-3 tabular-nums text-muted">{c.total_visits}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{formatMoney(c.total_spend_minor)}</td>
                      <td className="px-3 py-3 text-muted">{c.last_visit_at ? formatDate(c.last_visit_at) : "—"}</td>
                      <td className="px-5 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {c.total_visits === 0 ? (
                            <Badge>Joined</Badge>
                          ) : lapsed ? (
                            <Badge tone="warning">At risk</Badge>
                          ) : c.counted_visits >= 2 ? (
                            <Badge tone="success">Regular</Badge>
                          ) : (
                            <Badge tone="brand">New</Badge>
                          )}
                          {c.marketing_opt_in && <Badge>WhatsApp ✓</Badge>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
