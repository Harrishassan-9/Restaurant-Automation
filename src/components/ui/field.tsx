import { CircleAlert, CircleCheck } from "lucide-react";
import { Label } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface FieldProps {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: string;
  /** Live confirmation once the value is valid (e.g. "Looks good"). Errors win. */
  success?: ReactNode;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}

/** Label + control + hint/error, with ids wired for screen readers. */
export function Field({ label, htmlFor, hint, error, success, optional, className, children }: FieldProps) {
  return (
    // content-start: next to a taller field (one showing a hint), keep label and control together.
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label.Root htmlFor={htmlFor} className="flex items-baseline justify-between text-[13px] font-medium text-ink">
        {label}
        {optional && <span className="text-xs font-normal text-subtle">Optional</span>}
      </Label.Root>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="flex items-center gap-1.5 text-[13px] text-danger animate-fade-up">
          <CircleAlert className="size-3.5 shrink-0" />
          {error}
        </p>
      ) : success ? (
        <p id={`${htmlFor}-hint`} className="flex items-center gap-1.5 text-[13px] text-success animate-fade-up">
          <CircleCheck className="size-3.5 shrink-0" />
          {success}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** aria props for a control inside <Field>. */
export function fieldAria(id: string, error?: string, hint?: boolean) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  } as const;
}
