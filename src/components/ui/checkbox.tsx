"use client";

import { Check } from "lucide-react";
import { Checkbox as C } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Checkbox({
  id,
  checked,
  onCheckedChange,
  children,
  className,
}: {
  id: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3", className)}>
      <C.Root
        id={id}
        checked={checked}
        onCheckedChange={(v) => onCheckedChange(v === true)}
        className="mt-0.5 flex size-[18px] shrink-0 items-center justify-center rounded-[5px] border border-line-strong bg-surface transition-colors hover:border-brand data-[state=checked]:border-brand data-[state=checked]:bg-brand"
      >
        <C.Indicator className="text-brand-ink animate-[fade-in_0.12s]">
          <Check className="size-3.5" strokeWidth={3} />
        </C.Indicator>
      </C.Root>
      <label htmlFor={id} className="cursor-pointer select-none text-[13px] leading-snug text-muted">
        {children}
      </label>
    </div>
  );
}
