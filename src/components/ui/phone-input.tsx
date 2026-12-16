"use client";

import { AE, AU, BH, CA, CN, DE, GB, KW, MY, OM, PK, QA, SA, TR, US } from "country-flag-icons/react/3x2";
import { Check, ChevronDown } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { toast } from "sonner";
import { PHONE_COUNTRIES, countryForNumber, type PhoneCountry, type PhoneCountryIso } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "./dropdown-menu";

// Inline SVG flags: Windows doesn't draw flag emoji.
const FLAGS: Record<PhoneCountryIso, typeof PK> = { PK, AE, SA, QA, OM, KW, BH, GB, US, CA, AU, DE, TR, MY, CN };

function Flag({ iso, className }: { iso: PhoneCountryIso; className?: string }) {
  const F = FLAGS[iso];
  return <F aria-hidden="true" className={cn("h-3.5 w-5 shrink-0 rounded-[2px] shadow-[0_0_0_1px_rgb(0_0_0/0.08)]", className)} />;
}

/** Splits a stored value into country + the part typed after the dial code. No "+" means Pakistan. */
function split(value: string): { country: PhoneCountry; national: string } {
  const pk = PHONE_COUNTRIES[0];
  const v = value.trim();
  if (!v.startsWith("+")) return { country: pk, national: v };
  const country = countryForNumber(v) ?? pk;
  const national = v.replace(/^\+\s*/, "").slice(country.dial.length).trimStart();
  return { country, national };
}

export interface PhoneInputProps extends Omit<ComponentProps<"input">, "value" | "onChange" | "size" | "type"> {
  /** "0300 1234567" (Pakistan), "+971 50 123 4567" or E.164; emitted as "+<dial> <number>". */
  value: string;
  onValueChange: (value: string) => void;
  /** lg: guest pages (56px). md: app forms (40px). */
  size?: "md" | "lg";
  invalid?: boolean;
  /** Accessible name for the country button. */
  countryLabel?: string;
}

/**
 * Mobile number with a country picker (flag + dial code), Pakistan by default.
 * Letters are stripped with a short toast, like NumericInput. Validation stays on the
 * server and in the form (normalizePhone), so a half-typed number is never rewritten.
 */
export function PhoneInput({ value, onValueChange, size = "md", invalid, countryLabel = "Country code", className, disabled, ...props }: PhoneInputProps) {
  const parsed = split(value);
  // +1 is shared by the US and Canada: remember which one was picked.
  const [picked, setPicked] = useState<PhoneCountryIso | null>(null);
  const country = picked && PHONE_COUNTRIES.find((c) => c.iso === picked)?.dial === parsed.country.dial ? PHONE_COUNTRIES.find((c) => c.iso === picked)! : parsed.country;
  const lg = size === "lg";

  const emit = (c: PhoneCountry, national: string) => onValueChange(national ? `+${c.dial} ${national}` : c.iso === "PK" ? "" : `+${c.dial} `);

  return (
    <div
      dir="ltr"
      aria-invalid={invalid || undefined}
      className={cn(
        "flex w-full items-center overflow-hidden border bg-surface transition-[border-color,box-shadow] focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/15",
        lg ? "h-14 rounded-xl border-2" : "h-10 rounded-md shadow-[0_1px_2px_0_rgb(0_0_0/0.03)] hover:border-line-strong",
        invalid ? "border-danger focus-within:border-danger focus-within:ring-danger/15" : "border-line",
        disabled && "opacity-60",
        className,
      )}
    >
      <DropdownMenu>
        <DropdownMenuTrigger
          type="button"
          disabled={disabled}
          aria-label={`${countryLabel}: ${country.name} +${country.dial}`}
          className={cn("flex h-full shrink-0 items-center gap-1.5 border-r border-line outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2", lg ? "px-3.5" : "px-2.5")}
        >
          <Flag iso={country.iso} className={lg ? "h-4 w-6" : undefined} />
          <span className={cn("font-medium tabular-nums", lg ? "text-lg" : "text-sm")}>+{country.dial}</span>
          <ChevronDown className="size-3.5 text-subtle" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="max-h-72 w-64 overflow-y-auto">
          {PHONE_COUNTRIES.map((c) => (
            <DropdownMenuItem
              key={c.iso}
              onSelect={() => {
                setPicked(c.iso);
                emit(c, parsed.national);
              }}
            >
              <Flag iso={c.iso} />
              <span className="flex-1 truncate">{c.name}</span>
              <span className="tabular-nums text-muted">+{c.dial}</span>
              {c.iso === country.iso && <Check className="!text-brand" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        {...props}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        placeholder={country.iso === "PK" ? "300 1234567" : country.example}
        value={parsed.national}
        onChange={(e) => {
          const raw = e.target.value;
          const clean = raw.replace(/[^\d\s-]/g, "");
          if (clean !== raw) toast.warning("Phone numbers can only contain digits", { id: "numeric-only", duration: 1800 });
          emit(country, clean);
        }}
        className={cn("h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-subtle", lg ? "px-4 text-xl tracking-wide" : "px-3 text-sm")}
      />
    </div>
  );
}
