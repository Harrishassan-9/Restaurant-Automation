import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { isoDaysAgo } from "@/lib/format";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { BranchesView } from "./branches-view";

export const metadata: Metadata = { title: "Branches" };

const log = createLogger("branches.page");

export default function BranchesPage({ params }: PageProps<"/app/[org]/branches">) {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full rounded-xl" />}>
      <Branches params={params} />
    </Suspense>
  );
}

async function Branches({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.manageBranches) notFound();
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();
  const since = isoDaysAgo(30);

  const [{ data: branches, error }, usage, { data: visits }] = await Promise.all([
    supabase
      .from("branches")
      .select("id, name, address, city, google_maps_url, google_review_url, is_active, public_code, created_at")
      .eq("organization_id", orgId)
      .order("created_at"),
    getPlanUsage(orgId),
    // Last 30 days only; branch_id-leading index keeps this cheap.
    supabase.from("visits").select("branch_id").eq("organization_id", orgId).is("voided_at", null).gte("created_at", since).limit(20_000),
  ]);
  if (error) {
    log.error("could not load branches", { orgId, error });
    throw error;
  }

  const visitsByBranch = new Map<string, number>();
  for (const v of visits ?? []) visitsByBranch.set(v.branch_id, (visitsByBranch.get(v.branch_id) ?? 0) + 1);
  const active = (branches ?? []).filter((b) => b.is_active).length;

  return (
    <BranchesView
      slug={org}
      branches={(branches ?? []).map((b) => ({
        id: b.id,
        name: b.name,
        address: b.address ?? "",
        city: b.city ?? "",
        googleMapsUrl: b.google_maps_url ?? "",
        googleReviewUrl: b.google_review_url ?? "",
        isActive: b.is_active,
        visits30d: visitsByBranch.get(b.id) ?? 0,
        isCurrent: b.id === ctx.branch.id,
      }))}
      atLimit={usage.branchLimit !== null && active >= usage.branchLimit}
      isPro={usage.plan === "pro"}
    />
  );
}
