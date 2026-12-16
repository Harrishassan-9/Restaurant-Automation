import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { AdminNav } from "./admin-nav";
import { AdminTopbar } from "./admin-topbar";
import { PageSkeleton } from "./page-skeleton";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin" }, robots: { index: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <TooltipProvider>
      <div className="flex min-h-dvh flex-col lg:flex-row">
        <Suspense fallback={<SidebarSkeleton />}>
          <AdminSidebar />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<div className="hidden h-14 border-b border-line lg:block" />}>
            <AdminTopbar />
          </Suspense>
          <main className="flex-1">
            <div className="mx-auto w-full max-w-[1640px] px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
              <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

async function AdminSidebar() {
  const s = await getAdminSnapshot();
  const count = (kind: "due" | "reply" | "risk") => s.tasks.filter((t) => t.kind === kind).length;
  return (
    <AdminNav
      name={s.admin.name}
      email={s.admin.email}
      counts={{
        restaurants: s.stats.restaurants,
        live: s.stats.live,
        notLive: Math.max(0, s.stats.restaurants - s.stats.live),
        pastDue: s.stats.past_due,
        users: s.userCount,
        openMessages: s.openMessages,
      }}
      needs={{ total: s.tasks.length, due: count("due"), replies: count("reply"), risk: count("risk") }}
      restaurants={s.rows.map((r) => ({ id: r.id, name: r.name, city: r.city }))}
    />
  );
}

function SidebarSkeleton() {
  return (
    <>
      <div className="h-14 border-b border-line bg-surface lg:hidden" />
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-3 border-r border-line bg-surface p-4 lg:flex">
        <Skeleton className="h-7 w-32" />
        <Skeleton className="h-9 w-full" />
        <div className="mt-2 grid gap-2">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <Skeleton className="mt-auto h-28 w-full" />
      </aside>
    </>
  );
}
