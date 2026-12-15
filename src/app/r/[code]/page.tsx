import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { getGuestCard } from "@/lib/guest/card";
import { getGuestMenu, getGuestOrders, getGuestTable, isRefCode, isTableCode } from "@/lib/guest/ordering";
import { getGuestDinerId } from "@/lib/guest/session";
import { GuestExperience } from "./guest-experience";
import { isLang } from "./i18n";

export const metadata: Metadata = { title: "Menu & loyalty card", robots: { index: false } };

export default function GuestPage({ params, searchParams }: PageProps<"/r/[code]">) {
  return (
    <div className="min-h-dvh bg-canvas">
      <Suspense fallback={<GuestSkeleton />}>
        <GuestContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function GuestContent({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ code }, sp] = await Promise.all([params, searchParams]);
  if (!/^[a-z0-9]{6,20}$/.test(code)) notFound();
  const tableCode = isTableCode(sp.t) ? sp.t : null;
  const refCode = isRefCode(sp.ref) ? sp.ref : null;

  const dinerId = await getGuestDinerId();
  const [card, menu, table, orders, cookieStore] = await Promise.all([
    getGuestCard(code, dinerId),
    getGuestMenu(code),
    tableCode ? getGuestTable(code, tableCode) : Promise.resolve(null),
    getGuestOrders(code, dinerId),
    cookies(),
  ]);
  if (!card) notFound();

  const saved = cookieStore.get("guest_lang")?.value;
  return (
    <GuestExperience
      branchCode={code}
      initialCard={card}
      remembered={!!dinerId}
      initialLang={isLang(saved) ? saved : "en"}
      menu={menu}
      table={table && tableCode ? { label: table.label, code: tableCode } : null}
      initialOrders={orders}
      refCode={refCode}
    />
  );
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
