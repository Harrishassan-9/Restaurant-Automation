import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getOnboarding } from "@/lib/dashboard/onboarding";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { guestUrl, qrSvg } from "@/lib/qr";
import { SETUP_STEPS, isSetupStep, type SetupStep } from "@/lib/setup/steps";
import { createClient } from "@/lib/supabase/server";
import { SetupWizard } from "./setup-wizard";

export const metadata: Metadata = { title: "Set up your restaurant" };

export default function SetupPage({ params, searchParams }: PageProps<"/start/[org]/setup">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-8 lg:grid-cols-[260px_minmax(0,1fr)]">
          <Skeleton className="h-96 rounded-xl" />
          <Skeleton className="h-[520px] rounded-xl" />
        </div>
      }
    >
      <Setup params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Setup({
  params,
  searchParams,
}: {
  params: Promise<{ org: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ org }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireRestaurant(org);
  if (ctx.restaurant.role !== "owner") redirect(`/app/${org}`);
  if (ctx.restaurant.plan !== "pro") redirect(`/start/${org}`);
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [{ data: state }, onboarding, program, { data: branch }, { count: categoryCount }] = await Promise.all([
    supabase.from("organizations").select("setup_status, setup_step, city").eq("id", orgId).single(),
    getOnboarding(orgId, ctx.branch.id),
    getCurrentProgram(orgId),
    supabase.from("branches").select("id, name, address, city, google_maps_url").eq("id", ctx.branch.id).single(),
    supabase.from("menu_categories").select("id", { count: "exact", head: true }).eq("organization_id", orgId),
  ]);

  const doneMap = Object.fromEntries(onboarding.map((s) => [s.id, s.done])) as Record<string, boolean>;
  const done = Object.fromEntries(SETUP_STEPS.map((s) => [s, !!doneMap[s]])) as Record<SetupStep, boolean>;
  const requested = Array.isArray(sp.step) ? sp.step[0] : sp.step;
  const step: SetupStep = isSetupStep(requested)
    ? requested
    : isSetupStep(state?.setup_step)
      ? state.setup_step
      : (SETUP_STEPS.find((s) => !done[s]) ?? "card");

  const url = guestUrl(ctx.branch.public_code);

  return (
    <SetupWizard
      slug={org}
      step={step}
      done={done}
      restaurantName={ctx.restaurant.name}
      guestUrl={url}
      qrSvg={await qrSvg(url)}
      program={
        program
          ? {
              rewardTitle: program.reward_title,
              rewardDescription: program.reward_description ?? "",
              visitsRequired: program.visits_required,
              windowDays: program.window_days,
              minSpendRupees: Math.round(program.min_spend_minor / 100),
              rewardValidityDays: program.reward_validity_days,
            }
          : null
      }
      branch={{
        id: branch?.id ?? ctx.branch.id,
        name: branch?.name ?? ctx.branch.name,
        address: branch?.address ?? "",
        city: branch?.city ?? state?.city ?? "Lahore",
        googleMapsUrl: branch?.google_maps_url ?? "",
      }}
      hasCategories={(categoryCount ?? 0) > 0}
    />
  );
}
