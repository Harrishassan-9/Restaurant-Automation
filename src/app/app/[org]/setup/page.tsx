import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { guestUrl, qrSvg } from "@/lib/qr";
import { getRestaurantBrand } from "@/lib/restaurant-brand";
import { ProgramForm } from "./program-form";

export const metadata: Metadata = { title: "Loyalty card" };

export default function SetupPage({ params }: PageProps<"/app/[org]/setup">) {
  return (
    <Suspense fallback={<SetupSkeleton />}>
      <SetupContent params={params} />
    </Suspense>
  );
}

async function SetupContent({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.manageProgram) notFound();

  const [program, brand] = await Promise.all([getCurrentProgram(ctx.restaurant.organization_id), getRestaurantBrand(ctx.restaurant.organization_id)]);
  const url = guestUrl(ctx.branch.public_code);

  return (
    <ProgramForm
      slug={org}
      restaurantName={ctx.restaurant.name}
      logoUrl={brand.logoUrl}
      brandColor={brand.brandColor}
      isLive={ctx.restaurant.plan === "pro"}
      guestUrl={url}
      qrSvg={await qrSvg(url)}
      initial={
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
    />
  );
}

function SetupSkeleton() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div className="grid gap-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
        <Skeleton className="mt-4 h-[420px] w-full rounded-xl" />
      </div>
      <Skeleton className="h-72 w-full rounded-[22px]" />
    </div>
  );
}
