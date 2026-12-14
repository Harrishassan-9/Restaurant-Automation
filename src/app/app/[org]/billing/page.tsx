import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { stripe, syncSubscription } from "@/lib/billing/stripe";
import { getPlanUsage } from "@/lib/billing/usage";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { BillingView } from "./billing-view";

export const metadata: Metadata = { title: "Plan & billing" };

const log = createLogger("billing.page");

export default function BillingPage({ params, searchParams }: PageProps<"/app/[org]/billing">) {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] w-full rounded-xl" />}>
      <BillingContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function BillingContent({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { org } = await params;
  const sp = await searchParams;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.manageBilling) notFound();

  // Returning from Checkout: confirm the session directly so the upgrade shows
  // instantly even if the webhook is delayed (or unreachable in local dev).
  const sessionId = typeof sp.session_id === "string" ? sp.session_id : null;
  if (sp.checkout === "success" && sessionId?.startsWith("cs_")) {
    try {
      const session = await stripe().checkout.sessions.retrieve(sessionId, { expand: ["subscription"] });
      if (session.client_reference_id === ctx.restaurant.organization_id && session.subscription && typeof session.subscription !== "string") {
        await syncSubscription(session.subscription, "checkout.return");
      }
    } catch (err) {
      log.error("could not confirm checkout session", { sessionId, error: err });
    }
  }

  const supabase = await createClient();
  const [usage, sub, plans] = await Promise.all([
    getPlanUsage(ctx.restaurant.organization_id),
    supabase
      .from("subscriptions")
      .select("plan, status, current_period_end, cancel_at_period_end, stripe_subscription_id")
      .eq("organization_id", ctx.restaurant.organization_id)
      .single(),
    supabase.from("plans").select("tier, name, tagline, price_minor, currency, max_loyalty_members, max_branches, features").order("sort_order"),
  ]);

  return (
    <BillingView
      slug={org}
      usage={usage}
      subscription={sub.data!}
      plans={plans.data ?? []}
      checkout={sp.checkout === "success" ? "success" : sp.checkout === "cancelled" ? "cancelled" : null}
    />
  );
}
