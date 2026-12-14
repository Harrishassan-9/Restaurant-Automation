import { Logo } from "@/components/brand/logo";
import { StampCard } from "@/components/loyalty/stamp-card";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-dvh lg:h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:overflow-hidden">
      <div className="flex flex-col px-4 py-6 sm:px-10 lg:overflow-y-auto">
        <Logo />
        <main className="flex flex-1 items-center justify-center py-6">
          <div className="w-full max-w-[440px] animate-fade-up">{children}</div>
        </main>
        <p className="text-xs text-subtle">Made for restaurants and cafés in Pakistan.</p>
      </div>

      <aside className="relative hidden overflow-hidden border-l border-line bg-surface-2 lg:flex lg:flex-col lg:items-center lg:justify-center lg:p-12">
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-60 [background-image:radial-gradient(var(--line-strong)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]"
        />
        <div className="relative w-full max-w-sm">
          <div className="rotate-[-3deg] transition-transform duration-500 hover:rotate-0">
            <StampCard
              restaurantName="Chai & Co."
              brandColor="#0B8A5E"
              rewardTitle="Free brownie"
              visitsRequired={5}
              stamps={3}
              minSpendLabel="On bills over Rs 1,000"
            />
          </div>
          <div className="mt-10 space-y-3">
            <p className="text-lg font-semibold tracking-tight">Your regulars, on autopilot.</p>
            <ul className="space-y-2 text-sm text-muted">
              <li>• Guests scan a QR, no app to install</li>
              <li>• Cashier stamps with a 4-digit code</li>
              <li>• See who comes back, and who&apos;s about to</li>
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
