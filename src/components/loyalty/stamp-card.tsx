import { Gift } from "lucide-react";
import { cn, initials } from "@/lib/utils";

export interface StampCardProps {
  restaurantName: string;
  /** Uploaded restaurant logo; falls back to initials. */
  logoUrl?: string | null;
  brandColor: string;
  rewardTitle: string;
  visitsRequired: number;
  stamps: number;
  minSpendLabel?: string;
  footer?: string;
  /** Index of a stamp to animate in (the one just earned). */
  animateStamp?: number;
  className?: string;
}

/**
 * The guest's loyalty card. Used on the guest page, in the live preview while
 * the owner configures the program, and on marketing surfaces.
 */
export function StampCard({
  restaurantName,
  logoUrl,
  brandColor,
  rewardTitle,
  visitsRequired,
  stamps,
  minSpendLabel,
  footer,
  animateStamp,
  className,
}: StampCardProps) {
  const filled = Math.min(stamps, visitsRequired);
  const cols = visitsRequired <= 5 ? visitsRequired : Math.ceil(visitsRequired / 2);

  return (
    <div
      className={cn("relative overflow-hidden rounded-[22px] p-5 text-white shadow-pop", className)}
      style={{ background: `linear-gradient(140deg, ${brandColor}, color-mix(in oklab, ${brandColor} 70%, black))` }}
    >
      <div aria-hidden="true" className="absolute -right-10 -top-12 size-40 rounded-full bg-white/10" />
      <div aria-hidden="true" className="absolute -bottom-16 -left-8 size-36 rounded-full bg-black/10" />

      <div className="relative flex items-center gap-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- public storage URL, shown small
          <img src={logoUrl} alt="" className="size-10 shrink-0 rounded-full bg-white object-cover ring-2 ring-white/40" />
        ) : (
          <div className="flex size-10 items-center justify-center rounded-full bg-white/20 text-sm font-semibold backdrop-blur">
            {initials(restaurantName) || "R"}
          </div>
        )}
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold leading-tight">{restaurantName || "Your restaurant"}</p>
          <p className="text-xs text-white/75">Loyalty card</p>
        </div>
      </div>

      <div className="relative mt-5 grid gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: visitsRequired }, (_, i) => {
          const isFilled = i < filled;
          const isLast = i === visitsRequired - 1;
          return (
            <div
              key={i}
              className={cn(
                "flex aspect-square items-center justify-center rounded-full border-2 border-dashed border-white/40 text-xs font-medium text-white/60",
                isFilled && "border-solid border-white bg-white",
              )}
            >
              {isFilled ? (
                <span
                  className={cn("size-[55%] rounded-full", i === animateStamp && "animate-stamp")}
                  style={{ background: brandColor }}
                />
              ) : isLast ? (
                <Gift className="size-[45%] text-white/80" />
              ) : (
                i + 1
              )}
            </div>
          );
        })}
      </div>

      <div className="relative mt-5 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-wider text-white/70">Reward</p>
          <p className="truncate font-semibold">{rewardTitle || "Your reward"}</p>
        </div>
        <p className="shrink-0 text-right text-xs text-white/80">
          {filled}/{visitsRequired} visits
        </p>
      </div>
      {(minSpendLabel || footer) && (
        <p className="relative mt-3 border-t border-white/15 pt-3 text-xs text-white/75">{footer ?? minSpendLabel}</p>
      )}
    </div>
  );
}
