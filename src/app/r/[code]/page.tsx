import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { getGuestCard } from "@/lib/guest/card";
import { getGuestDinerId } from "@/lib/guest/session";
import { GuestExperience } from "./guest-experience";

export const metadata: Metadata = { title: "Loyalty card", robots: { index: false } };

export default function GuestPage({ params }: PageProps<"/r/[code]">) {
  return (
    <div className="min-h-dvh bg-canvas">
      <Suspense fallback={<GuestSkeleton />}>
        <GuestContent params={params} />
      </Suspense>
    </div>
  );
}

async function GuestContent({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[a-z0-9]{6,20}$/.test(code)) notFound();

  const dinerId = await getGuestDinerId();
  const card = await getGuestCard(code, dinerId);
  if (!card) notFound();

  const lang = (await cookies()).get("guest_lang")?.value === "ur" ? "ur" : "en";
  return <GuestExperience branchCode={code} initialCard={card} remembered={!!dinerId} initialLang={lang} />;
}

function GuestSkeleton() {
  return (
    <div className="mx-auto grid max-w-md gap-5 px-4 py-8">
      <Skeleton className="h-6 w-40" />
      <Skeleton className="h-60 w-full rounded-[22px]" />
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}
