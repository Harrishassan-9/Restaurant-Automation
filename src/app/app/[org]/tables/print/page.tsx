import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { qrSvg, tableUrl } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Print table QR codes" };

export default function PrintTablesPage({ params, searchParams }: PageProps<"/app/[org]/tables/print">) {
  return (
    <Suspense fallback={<Skeleton className="h-[640px] w-full rounded-xl" />}>
      <Sheet params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Sheet({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ org }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireRestaurant(org);
  if (ctx.restaurant.role === "staff") notFound();
  const branchFilter = typeof sp.branch === "string" ? sp.branch : null;
  const branches = ctx.branches.filter((b) => !branchFilter || b.id === branchFilter);

  const supabase = await createClient();
  const { data: tables } = await supabase
    .from("restaurant_tables")
    .select("id, branch_id, label, public_code")
    .eq("organization_id", ctx.restaurant.organization_id)
    .eq("is_active", true)
    .in(
      "branch_id",
      branches.map((b) => b.id),
    );

  const cards = await Promise.all(
    [...(tables ?? [])]
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
      .map(async (t) => {
        const branch = branches.find((b) => b.id === t.branch_id)!;
        return { ...t, branchName: branch.name, svg: await qrSvg(tableUrl(branch.public_code, t.public_code)) };
      }),
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Table QR codes</h1>
          <p className="mt-1 text-sm text-muted">{cards.length} tables · cut along the borders and place one on each table.</p>
        </div>
        <PrintButton />
      </div>
      {cards.length === 0 ? (
        <p className="text-sm text-muted">No active tables to print.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-0">
          {cards.map((c) => (
            <article
              key={c.id}
              className="flex break-inside-avoid flex-col items-center rounded-2xl border border-dashed border-line-strong bg-white p-6 text-center text-[#17140f] print:rounded-none print:border-[#bbb]"
            >
              <p className="text-sm font-medium text-[#6b655c]">{ctx.restaurant.name}</p>
              <p className="mt-1 text-4xl font-bold tracking-tight">Table {c.label}</p>
              <div className="my-5 w-48 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: c.svg }} />
              <p className="text-base font-semibold">Scan for the menu &amp; your rewards</p>
              <p className="mt-1 text-sm text-[#6b655c]">مینو اور انعامات کے لیے اسکین کریں</p>
              <p className="mt-4 flex items-center gap-1.5 text-xs text-[#9a948a]">
                <LogoMark className="size-4" /> Regulars{ctx.branches.length > 1 ? ` · ${c.branchName}` : ""}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
