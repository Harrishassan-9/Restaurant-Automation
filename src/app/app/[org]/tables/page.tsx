import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { tableUrl } from "@/lib/qr";
import { createClient } from "@/lib/supabase/server";
import { TablesView } from "./tables-view";

export const metadata: Metadata = { title: "Tables & QR codes" };

const log = createLogger("tables.page");

export default function TablesPage({ params }: PageProps<"/app/[org]/tables">) {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full rounded-xl" />}>
      <Tables params={params} />
    </Suspense>
  );
}

async function Tables({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (ctx.restaurant.role === "staff") notFound();
  const supabase = await createClient();

  const [{ data: tables, error }, { data: settings }] = await Promise.all([
    supabase
      .from("restaurant_tables")
      .select("id, branch_id, label, public_code, is_active, created_at")
      .eq("organization_id", ctx.restaurant.organization_id)
      .in(
        "branch_id",
        ctx.branches.map((b) => b.id),
      ),
    supabase.from("organizations").select("ordering_enabled").eq("id", ctx.restaurant.organization_id).single(),
  ]);
  if (error) {
    log.error("could not load tables", { error });
    throw error;
  }

  // Natural order: 2 before 10, then names.
  const sorted = [...(tables ?? [])].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));

  return (
    <TablesView
      slug={org}
      orderingEnabled={!!settings?.ordering_enabled}
      isOwner={ctx.restaurant.role === "owner"}
      branches={ctx.branches.map((b) => ({
        id: b.id,
        name: b.name,
        tables: sorted
          .filter((t) => t.branch_id === b.id)
          .map((t) => ({ id: t.id, label: t.label, isActive: t.is_active, url: tableUrl(b.public_code, t.public_code) })),
      }))}
    />
  );
}
