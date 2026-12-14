import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { AppSidebar } from "./_shell/app-sidebar";

export default function RestaurantLayout({ children, params }: LayoutProps<"/app/[org]">) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Suspense fallback={<SidebarSkeleton />}>
        <AppSidebar params={params} />
      </Suspense>
      <main className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-10">{children}</div>
      </main>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <>
      <div className="h-14 border-b border-line bg-surface lg:hidden" />
      <aside className="hidden w-64 shrink-0 flex-col gap-3 border-r border-line bg-surface p-4 lg:flex">
        <Skeleton className="h-11 w-full" />
        <div className="mt-4 grid gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </aside>
    </>
  );
}
