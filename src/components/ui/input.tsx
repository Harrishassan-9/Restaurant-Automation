import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const fieldControl =
  "w-full rounded-md border border-line bg-surface text-sm text-ink placeholder:text-subtle shadow-[0_1px_2px_0_rgb(0_0_0/0.03)] transition-[border-color,box-shadow] outline-none hover:border-line-strong focus:border-brand focus:ring-4 focus:ring-brand/15 disabled:opacity-60 aria-[invalid=true]:border-danger aria-[invalid=true]:focus:ring-danger/15";

export interface InputProps extends ComponentProps<"input"> {
  leading?: ReactNode;
  trailing?: ReactNode;
}

export function Input({ className, leading, trailing, ...props }: InputProps) {
  if (!leading && !trailing) {
    return <input className={cn(fieldControl, "h-10 px-3", className)} {...props} />;
  }
  return (
    <div className="relative">
      {leading && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-subtle">{leading}</span>
      )}
      <input className={cn(fieldControl, "h-10 px-3", leading && "pl-10", trailing && "pr-10", className)} {...props} />
      {trailing && <span className="absolute inset-y-0 right-3 flex items-center text-subtle">{trailing}</span>}
    </div>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(fieldControl, "min-h-20 resize-y px-3 py-2.5", className)} {...props} />;
}
