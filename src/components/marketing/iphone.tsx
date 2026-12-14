import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Realistic iPhone frame (titanium edge, Dynamic Island, status bar, side
 * buttons). Colours are fixed so it reads as hardware in light and dark mode.
 * The screen is always light, like a real guest's phone at a restaurant.
 */
export function IPhone({ children, className, time = "9:41" }: { children: ReactNode; className?: string; time?: string }) {
  return (
    <div className={cn("relative mx-auto w-[272px]", className)}>
      {/* Side buttons */}
      <span aria-hidden="true" className="absolute -left-[3px] top-[110px] h-7 w-[3px] rounded-l-sm bg-[#3a3a3d]" />
      <span aria-hidden="true" className="absolute -left-[3px] top-[156px] h-12 w-[3px] rounded-l-sm bg-[#3a3a3d]" />
      <span aria-hidden="true" className="absolute -left-[3px] top-[214px] h-12 w-[3px] rounded-l-sm bg-[#3a3a3d]" />
      <span aria-hidden="true" className="absolute -right-[3px] top-[176px] h-16 w-[3px] rounded-r-sm bg-[#3a3a3d]" />

      {/* Titanium frame */}
      <div className="rounded-[56px] bg-gradient-to-b from-[#6b6b70] via-[#3b3b3f] to-[#5c5c61] p-[3px] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.45),0_0_0_1px_rgba(0,0,0,0.4)]">
        <div className="rounded-[53px] bg-[#0b0b0c] p-[10px]">
          {/* Screen */}
          <div className="relative h-[548px] overflow-hidden rounded-[44px] bg-[#faf9f6] text-[#17140f]">
            {/* Status bar */}
            <div className="absolute inset-x-0 top-0 z-20 flex h-12 items-center justify-between px-7 pt-1 text-[13px] font-semibold">
              <span className="tabular-nums">{time}</span>
              <span className="flex items-center gap-1.5">
                <SignalIcon />
                <WifiIcon />
                <BatteryIcon />
              </span>
            </div>
            {/* Dynamic Island */}
            <div aria-hidden="true" className="absolute left-1/2 top-[11px] z-30 h-[30px] w-[100px] -translate-x-1/2 rounded-full bg-black" />
            <div className="absolute inset-0 pt-12">{children}</div>
            {/* Home indicator */}
            <div aria-hidden="true" className="absolute bottom-2 left-1/2 z-20 h-[5px] w-[120px] -translate-x-1/2 rounded-full bg-black/80" />
          </div>
        </div>
      </div>
    </div>
  );
}

function SignalIcon() {
  return (
    <svg width="17" height="11" viewBox="0 0 17 11" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={i * 4.5} y={8 - i * 2.6} width="3" height={3 + i * 2.6} rx="0.8" fill="currentColor" />
      ))}
    </svg>
  );
}

function WifiIcon() {
  return (
    <svg width="15" height="11" viewBox="0 0 15 11" fill="currentColor" aria-hidden="true">
      <path d="M7.5 2.2c2.2 0 4.2.8 5.7 2.2l1.1-1.1A9.6 9.6 0 0 0 7.5.6 9.6 9.6 0 0 0 .7 3.3l1.1 1.1a8 8 0 0 1 5.7-2.2Z" />
      <path d="M7.5 5.3c1.3 0 2.5.5 3.5 1.3l1.1-1.1a6.6 6.6 0 0 0-9.2 0L4 6.6c1-.8 2.2-1.3 3.5-1.3Z" />
      <path d="M7.5 8.3c.5 0 1 .2 1.3.5L7.5 10.1 6.2 8.8c.3-.3.8-.5 1.3-.5Z" />
    </svg>
  );
}

function BatteryIcon() {
  return (
    <svg width="26" height="12" viewBox="0 0 26 12" aria-hidden="true">
      <rect x="0.5" y="0.5" width="22" height="11" rx="3.2" fill="none" stroke="currentColor" strokeOpacity="0.4" />
      <rect x="2" y="2" width="17" height="8" rx="2" fill="currentColor" />
      <rect x="23.5" y="4" width="1.8" height="4" rx="0.9" fill="currentColor" fillOpacity="0.4" />
    </svg>
  );
}
