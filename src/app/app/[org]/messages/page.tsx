import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";

export const metadata: Metadata = { title: "WhatsApp messages" };

/*
 * WhatsApp campaigns are not live yet (no approved Business number), so the
 * sidebar shows the item as "Coming soon" and this route sends people back to
 * the overview. The campaign UI (campaign-card.tsx, actions.ts) is kept for when
 * sending goes live; the full page is in git history (Iteration 4).
 */
export default function MessagesPage({ params }: PageProps<"/app/[org]/messages">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-xl" />}>
      <ComingSoon params={params} />
    </Suspense>
  );
}

async function ComingSoon({ params }: { params: Promise<{ org: string }> }): Promise<never> {
  const { org } = await params;
  return redirect(`/app/${org}`);
}
