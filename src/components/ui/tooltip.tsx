"use client";

import { Tooltip as T } from "radix-ui";
import type { ReactNode } from "react";

export const TooltipProvider = T.Provider;

export function Tooltip({ content, side = "right", disabled, children }: { content: ReactNode; side?: "right" | "top" | "bottom" | "left"; disabled?: boolean; children: ReactNode }) {
  if (disabled) return <>{children}</>;
  return (
    <T.Root delayDuration={150}>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          sideOffset={10}
          className="z-50 rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium text-canvas shadow-pop data-[state=delayed-open]:animate-[fade-in_0.12s]"
        >
          {content}
        </T.Content>
      </T.Portal>
    </T.Root>
  );
}
