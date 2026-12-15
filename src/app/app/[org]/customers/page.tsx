import { ChevronLeft, ChevronRight, ChevronRightIcon, Download, Lock, SearchX, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { customersQuery, lapsedCutoff, parseFilters } from "@/lib/customers/queries";
import { formatDate, formatMoney, pluralize } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { CustomersToolbar } from "./customers-toolbar";

export const metadata: Metadata = { title: "Customers" };

const log = createLogger("customers.page");
const PAGE_SIZE = 25;

export default function CustomersPage({ params, searchParams }: PageProps<"/app/[org]/customers">) {
  return (
    <Suspense fallback={<CustomersSkeleton />}>
      <Customers params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Customers({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ org }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const filters = parseFilters(sp);
  const from = (filters.page - 1) * PAGE_SIZE;

  const [{ data: customers, count, error }, usage] = await Promise.all([
    customersQuery(await createClient(), orgId, filters, { count: true }).range(from, from + PAGE_SIZE - 1),
    getPlanUsage(orgId),
  ]);
  if (error) {
    log.error("could not load customers", { orgId, error });
    throw error;
  }

  const base = `/app/${org}/customers`;
  const isPro = usage.plan === "pro";
  const total = count ?? 0;
  const lapsedBefore = lapsedCutoff();
  const filtered = !!filters.q || filters.segment !== "all";
  const pageHref = (page: number) => {
    const qs = new URLSearchParams();
    if (filters.q) qs.set("q", filters.q);
    if (filters.segment !== "all") qs.set("segment", filters.segment!);
    if (page > 1) qs.set("page", String(page));
    const s = qs.toString();
    return s ? `${base}?${s}` : base;
  };
  const exportQs = new URLSearchParams();
  if (filters.q) exportQs.set("q", filters.q);
  if (filters.segment !== "all") exportQs.set("segment", filters.segment!);

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Customers"
        description={`${pluralize(usage.members, "loyalty member")}. Click a guest to see their visits and rewards.`}
        actions={
          ctx.can.exportCustomers &&
          (isPro ? (
            <Button asChild variant="secondary">
              <a href={`${base}/export${exportQs.size ? `?${exportQs}` : ""}`} download>
                <Download className="size-4" /> Export CSV
              </a>
            </Button>
          ) : (
            ctx.can.manageBilling && (
              <Button asChild variant="secondary">
                <Link href={`/app/${org}/billing`}>
                  <Lock className="size-4" /> Export CSV · Pro
                </Link>
              </Button>
            )
          ))
        }
      />

      <CustomersToolbar q={filters.q ?? ""} segment={filters.segment!} />

      <Card className="overflow-hidden">
        {!customers?.length ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <div className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-muted">
              {filtered ? <SearchX className="size-5" /> : <Users className="size-5" />}
            </div>
            <p className="mt-3 font-medium">{filtered ? "No guests match" : "No members yet"}</p>
            <p className="mt-1 max-w-xs text-sm text-muted">
              {filtered ? "Try a different name or number, or clear the filters." : "Guests appear here as soon as they scan your QR and join."}
            </p>
            {filtered && (
              <Button asChild variant="secondary" size="sm" className="mt-4">
                <Link href={base}>Clear filters</Link>
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-sm">
                <thead>
                  <tr className="border-b border-line bg-canvas/60 text-left text-xs font-medium text-muted">
                    <th className="px-5 py-3 font-medium">Guest</th>
                    <th className="px-3 py-3 font-medium">Stamps</th>
                    <th className="px-3 py-3 font-medium">Visits</th>
                    <th className="px-3 py-3 text-right font-medium">Spend</th>
                    <th className="px-3 py-3 font-medium">Last visit</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="w-10 px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {customers.map((c) => {
                    const lapsed = !!c.last_visit_at && c.last_visit_at < lapsedBefore;
                    const href = `${base}/${c.id}`;
                    return (
                      <tr key={c.id} className="group relative transition-colors hover:bg-canvas/60">
                        <td className="px-5 py-3">
                          {/* Stretched link: the whole row is clickable, cells stay semantic. */}
                          <Link href={href} className="font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-brand/40">
                            {c.display_name ?? formatPkMobile(c.phone_e164)}
                          </Link>
                          <p className="text-xs text-muted">
                            {c.display_name ? `${formatPkMobile(c.phone_e164)} · ` : ""}Joined {formatDate(c.created_at)}
                          </p>
                        </td>
                        <td className="px-3 py-3 tabular-nums">{c.counted_visits}</td>
                        <td className="px-3 py-3 tabular-nums text-muted">{c.total_visits}</td>
                        <td className="px-3 py-3 text-right tabular-nums">{formatMoney(c.total_spend_minor)}</td>
                        <td className="px-3 py-3 text-muted">{c.last_visit_at ? formatDate(c.last_visit_at) : "—"}</td>
                        <td className="px-3 py-3">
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
                        <td className="px-3 py-3 text-subtle">
                          <ChevronRightIcon className="size-4 transition-transform group-hover:translate-x-0.5" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-muted">
              <span className="tabular-nums">
                {from + 1}–{from + customers.length} of {total}
              </span>
              <div className="flex gap-1.5">
                <Button asChild={filters.page > 1} variant="ghost" size="sm" disabled={filters.page <= 1}>
                  {filters.page > 1 ? (
                    <Link href={pageHref(filters.page - 1)}>
                      <ChevronLeft className="size-4" /> Previous
                    </Link>
                  ) : (
                    <>
                      <ChevronLeft className="size-4" /> Previous
                    </>
                  )}
                </Button>
                <Button asChild={from + customers.length < total} variant="ghost" size="sm" disabled={from + customers.length >= total}>
                  {from + customers.length < total ? (
                    <Link href={pageHref(filters.page + 1)}>
                      Next <ChevronRight className="size-4" />
                    </Link>
                  ) : (
                    <>
                      Next <ChevronRight className="size-4" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

function CustomersSkeleton() {
  return (
    <div className="grid gap-6">
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-[420px] w-full rounded-xl" />
    </div>
  );
}
