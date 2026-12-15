import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { AccountMenu } from "./account-menu";

/**
 * First-run screens (paywall, welcome, guided setup): full screen, no app
 * sidebar, but always a way out: account menu with sign out.
 */
export default function StartLayout({ children, params }: LayoutProps<"/start/[org]">) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-4 px-4 sm:px-8">
          <Logo href="/app" />
          <div className="ml-auto">
            <Suspense fallback={<Skeleton className="h-9 w-40 rounded-md" />}>
              <HeaderAccount params={params} />
            </Suspense>
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}

async function HeaderAccount({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  return <AccountMenu slug={org} email={ctx.user.email} restaurantName={ctx.restaurant.name} />;
}
