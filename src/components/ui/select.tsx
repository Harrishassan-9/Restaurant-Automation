"use client";

import { Check, ChevronDown } from "lucide-react";
import { Select as S } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fieldControl } from "./input";

export interface SelectOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
}

export interface SelectProps {
  id?: string;
  value?: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

/** Fully custom, keyboard-accessible dropdown (Radix Select), themed with our tokens. */
export function Select({ id, value, onValueChange, options, placeholder = "Select…", disabled, invalid, describedBy, className }: SelectProps) {
  return (
    <S.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <S.Trigger
        id={id}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(
          fieldControl,
          "group flex h-10 items-center justify-between gap-2 px-3 text-left data-[placeholder]:text-subtle data-[state=open]:border-brand data-[state=open]:ring-4 data-[state=open]:ring-brand/15",
          className,
        )}
      >
        <span className="truncate">
          <S.Value placeholder={placeholder} />
        </span>
        <S.Icon>
          <ChevronDown className="size-4 text-subtle transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          position="popper"
          sideOffset={6}
          className={cn(
            "z-50 max-h-[min(var(--radix-select-content-available-height),320px)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-lg border border-line bg-surface shadow-pop",
            "data-[state=open]:animate-[fade-up_0.16s_var(--ease-out-soft)]",
          )}
        >
          <S.ScrollUpButton className="flex h-6 items-center justify-center text-subtle">
            <ChevronDown className="size-4 rotate-180" />
          </S.ScrollUpButton>
          <S.Viewport className="p-1">
            {options.map((o) => (
              <S.Item
                key={o.value}
                value={o.value}
                className="relative flex cursor-pointer select-none items-center gap-2 rounded-sm py-2 pl-3 pr-8 text-sm text-ink outline-none data-[highlighted]:bg-surface-2 data-[state=checked]:font-medium data-[disabled]:opacity-50"
              >
                <div className="grid">
                  <S.ItemText>{o.label}</S.ItemText>
                  {o.description && <span className="text-xs text-muted">{o.description}</span>}
                </div>
                <S.ItemIndicator className="absolute right-2.5 text-brand">
                  <Check className="size-4" />
                </S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
          <S.ScrollDownButton className="flex h-6 items-center justify-center text-subtle">
            <ChevronDown className="size-4" />
          </S.ScrollDownButton>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
