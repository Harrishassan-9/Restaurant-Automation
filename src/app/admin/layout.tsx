import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { AdminNav } from "./admin-nav";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Suspense fallback={<aside className="hidden w-60 shrink-0 border-r border-line bg-surface lg:block" />}>
        <AdminSidebar />
      </Suspense>
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
          <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>{children}</Suspense>
        </div>
      </main>
    </div>
  );
}

async function AdminSidebar() {
  const admin = await requirePlatformAdmin();
  return <AdminNav email={admin.email} />;
}
