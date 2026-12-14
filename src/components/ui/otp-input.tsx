"use client";

import { useEffect, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { cn } from "@/lib/utils";

export interface OtpInputProps {
  length: number;
  value: string;
  onChange: (value: string) => void;
  /** Fired once all boxes are filled (typed or pasted). */
  onComplete?: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  label?: string;
}

/**
 * Segmented one-time-code input: auto-advance, backspace to previous box,
 * arrow keys, full-code paste, and SMS/email autofill (autocomplete="one-time-code").
 */
export function OtpInput({ length, value, onChange, onComplete, disabled, invalid, autoFocus, label = "One-time code" }: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);

  const commit = (next: string) => {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
    return clean;
  };

  const focus = (i: number) => refs.current[Math.max(0, Math.min(length - 1, i))]?.focus();

  const handleInput = (i: number, raw: string) => {
    const typed = raw.replace(/\D/g, "");
    if (!typed) return;
    // Autofill or fast typing can put several digits in one box.
    const next = (value.slice(0, i) + typed + value.slice(i + typed.length)).slice(0, length);
    const clean = commit(next);
    focus(Math.min(i + typed.length, clean.length, length - 1));
  };

  const handleKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i]) {
        commit(value.slice(0, i) + value.slice(i + 1));
      } else if (i > 0) {
        commit(value.slice(0, i - 1) + value.slice(i));
        focus(i - 1);
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      focus(i - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      focus(i + 1);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const clean = commit(e.clipboardData.getData("text"));
    focus(clean.length);
  };

  return (
    <div role="group" aria-label={label} className="flex justify-between gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          maxLength={length}
          onChange={(e) => handleInput(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-13 w-full min-w-0 rounded-md border border-line bg-surface text-center font-mono text-xl font-semibold text-ink caret-brand outline-none transition-[border-color,box-shadow,transform]",
            "hover:border-line-strong focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-60",
            d && "border-line-strong",
            invalid && "border-danger focus:border-danger focus:ring-danger/15 animate-[shake_0.3s]",
          )}
        />
      ))}
    </div>
  );
}
