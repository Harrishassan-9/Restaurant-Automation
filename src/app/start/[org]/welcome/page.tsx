import { CircleCheck } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { confirmCheckoutSession } from "@/lib/billing/stripe";
import { getPlanUsage } from "@/lib/billing/usage";
import { SETUP_COPY, SETUP_STEPS } from "@/lib/setup/steps";
import { createClient } from "@/lib/supabase/server";
import { CafeIllustration } from "./cafe-illustration";
import { WelcomeActions } from "./welcome-actions";

export const metadata: Metadata = { title: "Welcome" };

export default function WelcomePage({ params, searchParams }: PageProps<"/start/[org]/welcome">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid max-w-xl justify-items-center gap-4 px-4 py-16">
          <Skeleton className="h-28 w-48 rounded-2xl" />
          <Skeleton className="h-9 w-72 max-w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-32 w-full rounded-xl" />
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
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-8 text-center sm:py-10">
      <div className="flex flex-col items-center animate-fade-up">
        <CafeIllustration className="h-28 w-auto" />
        {sp.checkout === "success" && (
          <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-success-soft px-3 py-1 text-sm font-medium text-success">
            <CircleCheck className="size-4" /> Payment confirmed. {ctx.restaurant.name} is live.
          </p>
        )}
        <h1 className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl">Welcome to Regulars</h1>
        <p className="mt-2 max-w-md text-muted">
          {resuming
            ? "Pick up where you left off. Your progress is saved."
            : `Let's get ${ctx.restaurant.name} ready for its first regulars. ${SETUP_STEPS.length} short steps, about ${minutes} minutes, ticked off as you go.`}
        </p>
      </div>

      <ol className="mt-6 grid w-full gap-x-8 gap-y-3 border-y border-line py-5 text-left animate-fade-up [animation-delay:80ms] sm:grid-cols-2">
        {SETUP_STEPS.map((step, i) => (
          <li key={step} className="flex items-start gap-3">
            <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-line-strong text-[11px] font-medium tabular-nums text-muted">
              {i + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[15px] font-medium">{SETUP_COPY[step].title}</span>
              <span className="block text-[13px] text-muted">{SETUP_COPY[step].short}</span>
            </span>
          </li>
        ))}
      </ol>

      <WelcomeActions slug={org} resuming={resuming} />
    </div>
  );
}
