"use client";

import { toast } from "sonner";
import { Input, type InputProps } from "./input";

/**
 * Inputs that only take numbers. Letters are stripped as they are typed or
 * pasted, and a short toast explains why, instead of a form error later.
 *
 *   integer  1500
 *   money    1,500.50 (commas allowed, two decimals)
 *   phone    0300 1234567 / +92 300-1234567
 */
export type NumericKind = "integer" | "money" | "phone";

const config: Record<NumericKind, { allowed: RegExp; inputMode: InputProps["inputMode"]; message: string }> = {
  integer: { allowed: /[^0-9]/g, inputMode: "numeric", message: "Only numbers can go here" },
  money: { allowed: /[^0-9.,]/g, inputMode: "decimal", message: "Enter the amount in numbers, e.g. 1,500" },
  phone: { allowed: /[^0-9+\s-]/g, inputMode: "tel", message: "Phone numbers can only contain digits" },
};

function sanitize(kind: NumericKind, raw: string): string {
  let value = raw.replace(config[kind].allowed, "");
  if (kind === "money") {
    // One decimal point, at most two digits after it.
    const [whole, ...rest] = value.split(".");
    value = rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole!;
  }
  if (kind === "phone") value = value.replace(/(?!^)\+/g, "");
  return value;
}

export interface NumericInputProps extends Omit<InputProps, "onChange" | "value" | "type"> {
  kind?: NumericKind;
  value: string;
  onValueChange: (value: string) => void;
}

export function NumericInput({ kind = "integer", value, onValueChange, ...props }: NumericInputProps) {
  return (
    <Input
      {...props}
      type={kind === "phone" ? "tel" : "text"}
      inputMode={config[kind].inputMode}
      autoComplete={kind === "phone" ? "tel" : "off"}
      value={value}
      onChange={(e) => {
        const raw = e.target.value;
        const clean = sanitize(kind, raw);
        if (clean !== raw) {
          // Same id: repeated keystrokes refresh one toast instead of stacking.
          toast.warning(config[kind].message, { id: "numeric-only", duration: 1800 });
        }
        onValueChange(clean);
      }}
    />
  );
}
