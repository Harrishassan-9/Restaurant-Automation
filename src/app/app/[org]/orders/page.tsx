import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { getBoard } from "@/lib/orders/queries";
import { createClient } from "@/lib/supabase/server";
import { OrdersBoard } from "./orders-board";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage({ params }: PageProps<"/app/[org]/orders">) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-6">
          <Skeleton className="h-9 w-48" />
          <div className="grid gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-96 rounded-xl" />
            ))}
          </div>
        </div>
      }
    >
      <Orders params={params} />
    </Suspense>
  );
}

async function Orders({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();
  const [orders, usage, { data: settings }, { count: tables }] = await Promise.all([
    getBoard(orgId, ctx.branch.id),
    getPlanUsage(orgId),
    supabase
      .from("organizations")
      .select("ordering_enabled, tax_authority, tax_rate_cash_bps, tax_rate_card_bps, service_charge_bps")
      .eq("id", orgId)
      .single(),
    supabase.from("restaurant_tables").select("id", { count: "exact", head: true }).eq("branch_id", ctx.branch.id),
  ]);

  return (
    <OrdersBoard
      slug={org}
      branchName={ctx.branch.name}
      initial={orders}
      canSetUp={ctx.restaurant.role !== "staff"}
      isOwner={ctx.restaurant.role === "owner"}
      isPro={usage.plan === "pro"}
      orderingEnabled={!!settings?.ordering_enabled}
      hasTables={(tables ?? 0) > 0}
      tax={{
        taxed: settings?.tax_authority !== "none",
        cashBps: settings?.tax_rate_cash_bps ?? 0,
        cardBps: settings?.tax_rate_card_bps ?? 0,
        serviceBps: settings?.service_charge_bps ?? 0,
      }}
    />
  );
}
