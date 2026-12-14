import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { SettingsForms } from "./settings-forms";

export const metadata: Metadata = { title: "Account & settings" };

export default function SettingsPage({ params }: PageProps<"/app/[org]/settings">) {
  return (
    <div className="grid gap-8">
      <PageHeader title="Account & settings" description="Your profile and your restaurant's details." />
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
  const [{ data: profile }, { data: restaurant }] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, email").eq("id", ctx.user.id).single(),
    supabase.from("organizations").select("name, city, phone, slug, created_at").eq("id", ctx.restaurant.organization_id).single(),
  ]);

  return (
    <SettingsForms
      slug={org}
      role={ctx.restaurant.role}
      profile={{ fullName: profile?.full_name ?? "", phone: profile?.phone ? formatPkMobile(profile.phone) : "", email: profile?.email ?? ctx.user.email }}
      restaurant={{ name: restaurant?.name ?? "", city: restaurant?.city ?? "Islamabad", phone: restaurant?.phone ? formatPkMobile(restaurant.phone) : "", slug: restaurant?.slug ?? org }}
    />
  );
}
