import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { StampTerminal } from "./stamp-terminal";

export const metadata: Metadata = { title: "Stamp a visit" };

export default function StampPage({ params }: PageProps<"/app/[org]/stamp">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[460px] w-full max-w-lg rounded-xl" />}>
      <StampContent params={params} />
    </Suspense>
  );
}

async function StampContent({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const program = await getCurrentProgram(ctx.restaurant.organization_id);
  return (
    <StampTerminal
      slug={org}
      branchName={ctx.branch.name}
      program={program ? { rewardTitle: program.reward_title, minSpendMinor: program.min_spend_minor } : null}
      canSetup={ctx.can.manageProgram}
    />
  );
}
