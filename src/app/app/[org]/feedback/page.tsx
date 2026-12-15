import { MessageSquareQuote, Star } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Card, Notice, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { formatDate } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Feedback" };

const log = createLogger("feedback.page");

export default function FeedbackPage({ params }: PageProps<"/app/[org]/feedback">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-xl" />}>
      <Feedback params={params} />
    </Suspense>
  );
}

function Stars({ n, size = "size-4" }: { n: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${n} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn(size, i <= Math.round(n) ? "fill-accent text-accent" : "text-line-strong")} />
      ))}
    </span>
  );
}

async function Feedback({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.exportCustomers) notFound();
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [{ data: rows, error }, { data: branches }] = await Promise.all([
    supabase
      .from("feedback")
      .select("id, rating, comment, created_at, branch_id, customers(id, display_name, phone_e164)")
      .eq("organization_id", orgId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("branches").select("id, name, google_review_url").eq("organization_id", orgId),
  ]);
  if (error) {
    log.error("could not load feedback", { orgId, error });
    throw error;
  }
  const list = rows ?? [];
  const avg = list.length ? list.reduce((s, r) => s + r.rating, 0) / list.length : 0;
  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, count: list.filter((r) => r.rating === n).length }));
  const branchName = new Map((branches ?? []).map((b) => [b.id, b.name]));
  const missingReview = (branches ?? []).some((b) => !b.google_review_url);

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader title="Feedback" description="Guests rate their visit right after the bill is stamped. Happy guests are invited to review you on Google." />
      {missingReview && ctx.can.manageBranches && (
        <Notice tone="brand">
          Add your Google review link to each branch so 4- and 5-star guests can review you in one tap.{" "}
          <Link href={`/app/${org}/branches`} className="font-medium underline underline-offset-2">
            Open branches
          </Link>
        </Notice>
      )}
      <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        <Card className="h-fit p-5">
          <p className="text-[13px] text-muted">Average rating</p>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-4xl font-semibold tabular-nums">{list.length ? avg.toFixed(1) : "—"}</span>
            <span className="text-sm text-muted">from {list.length} {list.length === 1 ? "rating" : "ratings"}</span>
          </p>
          {list.length > 0 && <Stars n={avg} size="size-5" />}
          <ul className="mt-5 grid gap-2">
            {dist.map(({ n, count }) => (
              <li key={n} className="flex items-center gap-2 text-sm">
                <span className="w-3 tabular-nums text-muted">{n}</span>
                <Star className="size-3.5 fill-accent text-accent" />
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${list.length ? (count / list.length) * 100 : 0}%` }} />
                </span>
                <span className="w-8 text-right tabular-nums text-muted">{count}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="overflow-hidden">
          {list.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-16 text-center">
              <MessageSquareQuote className="size-8 text-subtle" />
              <p className="mt-3 font-medium">No feedback yet</p>
              <p className="mt-1 max-w-xs text-sm text-muted">After a stamped visit, guests see a quick 1–5 rating on their card.</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {list.map((r) => (
                <li key={r.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars n={r.rating} />
                    {r.customers && (
                      <Link href={`/app/${org}/customers/${r.customers.id}`} className="text-sm font-medium hover:text-brand">
                        {r.customers.display_name ?? formatPkMobile(r.customers.phone_e164)}
                      </Link>
                    )}
                    <span className="ml-auto text-xs text-subtle">
                      {(branches?.length ?? 0) > 1 ? `${branchName.get(r.branch_id)} · ` : ""}
                      {formatDate(r.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                    </span>
                  </div>
                  {r.comment && <p className="mt-2 text-sm leading-relaxed">{r.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
