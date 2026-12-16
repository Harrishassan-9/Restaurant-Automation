import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getOnboarding } from "@/lib/dashboard/onboarding";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { menuImageUrl } from "@/lib/menu-image";
import { guestUrl, qrSvg, tableUrl } from "@/lib/qr";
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

  const [{ data: state }, onboarding, program, { data: branch }, { data: categories }, { data: items }, { data: tables }] = await Promise.all([
    supabase.from("organizations").select("setup_status, setup_step, city, logo_path").eq("id", orgId).single(),
    getOnboarding(orgId, ctx.branch.id),
    getCurrentProgram(orgId),
    supabase.from("branches").select("id, name, address, city, google_maps_url").eq("id", ctx.branch.id).single(),
    supabase.from("menu_categories").select("id, name").eq("organization_id", orgId).order("sort_order").order("created_at"),
    supabase.from("menu_items").select("id, category_id, name, price_minor, image_path").eq("organization_id", orgId).order("sort_order").order("created_at"),
    supabase.from("restaurant_tables").select("id, label, public_code").eq("organization_id", orgId).eq("branch_id", ctx.branch.id),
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
      logoPath={state?.logo_path ?? null}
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
      menu={(categories ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        items: (items ?? [])
          .filter((i) => i.category_id === c.id)
          .map((i) => ({ id: i.id, name: i.name, priceMinor: i.price_minor, imageUrl: menuImageUrl(i.image_path) })),
      }))}
      // Natural order: 2 before 10, then names.
      tables={await Promise.all(
        [...(tables ?? [])]
          .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))
          .map(async (t) => {
            const url = tableUrl(ctx.branch.public_code, t.public_code);
            return { id: t.id, label: t.label, url, svg: await qrSvg(url) };
          }),
      )}
    />
  );
}
