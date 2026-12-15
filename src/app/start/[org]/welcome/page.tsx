import { CircleCheck, Clock } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Card } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { confirmCheckoutSession } from "@/lib/billing/stripe";
import { getPlanUsage } from "@/lib/billing/usage";
import { SETUP_COPY, SETUP_STEPS } from "@/lib/setup/steps";
import { createClient } from "@/lib/supabase/server";
import { WelcomeActions } from "./welcome-actions";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage({ params, searchParams }: PageProps<"/start/[org]/welcome">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid max-w-2xl justify-items-center gap-4 px-4 py-16">
          <Skeleton className="size-20 rounded-2xl" />
          <Skeleton className="h-10 w-96 max-w-full" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      }
    >
      <Welcome params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Welcome({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ org }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireRestaurant(org);
  if (ctx.restaurant.role !== "owner") redirect(`/app/${org}`);
  const orgId = ctx.restaurant.organization_id;

  if (sp.checkout === "success" && typeof sp.session_id === "string") await confirmCheckoutSession(sp.session_id, orgId, "checkout.welcome");
  const usage = await getPlanUsage(orgId);
  if (usage.plan !== "pro") redirect(`/start/${org}`);

  const supabase = await createClient();
  const { data: state } = await supabase.from("organizations").select("setup_status").eq("id", orgId).single();
  const resuming = state?.setup_status === "in_progress";
  const minutes = SETUP_STEPS.reduce((m, s) => m + SETUP_COPY[s].minutes, 0);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
      <div className="flex flex-col items-center text-center animate-fade-up">
        <div className="flex size-20 items-center justify-center rounded-2xl border border-line bg-surface shadow-card">
          <LogoMark className="size-12" />
        </div>
        {sp.checkout === "success" && (
          <p className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-success">
            <CircleCheck className="size-4" /> Payment confirmed. {ctx.restaurant.name} is live.
          </p>
        )}
        <h1 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">Welcome to Regulars</h1>
        <p className="mt-3 max-w-md text-muted">
          {resuming
            ? "Pick up where you left off. Your progress is saved."
            : "Let's get your loyalty card onto the tables. We'll walk you through it one step at a time."}
        </p>
      </div>

      <Card className="mt-10 overflow-hidden animate-fade-up [animation-delay:80ms]">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="font-semibold">Your setup</p>
          <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
            <Clock className="size-3.5" /> About {minutes} minutes
          </span>
        </div>
        <ol className="divide-y divide-line">
          {SETUP_STEPS.map((step, i) => (
            <li key={step} className="flex items-center gap-4 px-5 py-3.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold tabular-nums text-brand">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{SETUP_COPY[step].title}</p>
                <p className="text-xs text-muted">{SETUP_COPY[step].short}</p>
              </div>
              <span className="text-xs tabular-nums text-subtle">{SETUP_COPY[step].minutes} min</span>
            </li>
          ))}
        </ol>
      </Card>

      <WelcomeActions slug={org} resuming={resuming} />
    </div>
  );
}
