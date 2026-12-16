import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getOnboarding } from "@/lib/dashboard/onboarding";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { OnboardingChecklist } from "../onboarding-checklist";
import { RewardsForm, TaxForm } from "./operations-forms";
import { SettingsForms } from "./settings-forms";

export const metadata: Metadata = { title: "Account & settings" };

export default function SettingsPage({ params }: PageProps<"/app/[org]/settings">) {
  return (
    <div className="grid gap-8">
      <PageHeader title="Account & settings" description="Your profile, your restaurant, ordering, tax invoices and extra rewards." />
      <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-xl" />}>
        <Settings params={params} />
      </Suspense>
    </div>
  );
}

async function Settings({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const supabase = await createClient();
  const [{ data: profile }, { data: restaurant }, { data: rewards }, onboarding] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, email").eq("id", ctx.user.id).single(),
    supabase
      .from("organizations")
      .select("name, city, phone, slug, logo_path, created_at, ordering_enabled, tax_authority, ntn, strn, tax_rate_cash_bps, tax_rate_card_bps, service_charge_bps, invoice_prefix")
      .eq("id", ctx.restaurant.organization_id)
      .single(),
    supabase.from("reward_settings").select("*").eq("organization_id", ctx.restaurant.organization_id).maybeSingle(),
    ctx.restaurant.role === "owner" ? getOnboarding(ctx.restaurant.organization_id, ctx.branch.id) : Promise.resolve(null),
  ]);
  const pct = (bps: number | undefined) => (bps ? String(bps / 100) : "");

  return (
    <div className="grid gap-6">
      {onboarding && <OnboardingChecklist slug={org} restaurantName={ctx.restaurant.name} steps={onboarding} />}
    <SettingsForms
      slug={org}
      role={ctx.restaurant.role}
      profile={{ fullName: profile?.full_name ?? "", phone: profile?.phone ? formatPkMobile(profile.phone) : "", email: profile?.email ?? ctx.user.email }}
      restaurant={{ name: restaurant?.name ?? "", city: restaurant?.city ?? "Islamabad", phone: restaurant?.phone ? formatPkMobile(restaurant.phone) : "", slug: restaurant?.slug ?? org, logoPath: restaurant?.logo_path ?? null }}
    />
      {ctx.restaurant.role === "owner" && restaurant && (
        <>
          <TaxForm
            slug={org}
            initial={{
              orderingEnabled: restaurant.ordering_enabled,
              taxAuthority: restaurant.tax_authority,
              ntn: restaurant.ntn ?? "",
              strn: restaurant.strn ?? "",
              cashRate: pct(restaurant.tax_rate_cash_bps),
              cardRate: pct(restaurant.tax_rate_card_bps),
              serviceCharge: pct(restaurant.service_charge_bps),
              invoicePrefix: restaurant.invoice_prefix,
            }}
          />
          <RewardsForm
            slug={org}
            initial={{
              birthdayEnabled: rewards?.birthday_enabled ?? false,
              birthdayTitle: rewards?.birthday_title ?? "Free dessert on your birthday",
              birthdayValidityDays: rewards?.birthday_validity_days ?? 14,
              referralEnabled: rewards?.referral_enabled ?? false,
              referralTitle: rewards?.referral_title ?? "Free drink for bringing a friend",
              referralValidityDays: rewards?.referral_validity_days ?? 30,
            }}
          />
        </>
      )}
    </div>
  );
}
