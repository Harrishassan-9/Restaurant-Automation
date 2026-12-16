import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppSidebar } from "./_shell/app-sidebar";
import { AppTopbar } from "./_shell/app-topbar";

export default function RestaurantLayout({ children, params }: LayoutProps<"/app/[org]">) {
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <Suspense fallback={<SidebarSkeleton />}>
        <AppSidebar params={params} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div className="hidden h-14 border-b border-line lg:block print:hidden" />}>
          <AppTopbar />
        </Suspense>
        <main className="flex-1">
          {/* Dashboard cards use tooltips, so the page content needs the provider too. */}
          <TooltipProvider>
            <div className="mx-auto w-full max-w-[1640px] px-4 pb-6 pt-4 sm:px-6 lg:px-10 lg:pb-8 lg:pt-5">{children}</div>
          </TooltipProvider>
        </main>
      </div>
    </div>
  );
}

function SidebarSkeleton() {
  return (
    <>
      <div className="h-14 border-b border-line bg-surface lg:hidden" />
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-3 border-r border-line bg-surface p-4 lg:flex">
        <Skeleton className="h-11 w-full" />
        <Skeleton className="h-9 w-full" />
        <div className="mt-2 grid gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      </aside>
    </>
  );
}
