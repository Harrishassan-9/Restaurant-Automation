import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";

export const metadata: Metadata = { title: "Branches" };

/*
 * Branch management is "Coming soon" in the sidebar, so this route sends people
 * back to the overview. The branch UI (branches-view.tsx) and actions stay: the
 * setup wizard still saves the address through updateBranch. The full page is
 * in git history (Iteration 3).
 */
export default function BranchesPage({ params }: PageProps<"/app/[org]/branches">) {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full rounded-xl" />}>
      <ComingSoon params={params} />
    </Suspense>
  );
}

async function ComingSoon({ params }: { params: Promise<{ org: string }> }): Promise<never> {
  const { org } = await params;
  return redirect(`/app/${org}`);
}
