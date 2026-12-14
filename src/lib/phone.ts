/**
 * Pakistani mobile numbers. Accepts what people actually type:
 *   0300 1234567 · 03001234567 · 300-1234567 · +92 300 1234567 · 0092300…
 * and returns E.164 (+923001234567), or null when it is not a PK mobile.
 */
export function normalizePkMobile(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);

  if (digits.startsWith("92")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = digits.slice(1);

  // Mobile numbers: 3XX XXXXXXX (10 digits after the country code)
  if (!/^3\d{9}$/.test(digits)) return null;
  return `+92${digits}`;
}

/** +923001234567 → "0300 1234567" */
export function formatPkMobile(e164: string): string {
  const local = e164.replace(/^\+92/, "0");
  return local.length === 11 ? `${local.slice(0, 4)} ${local.slice(4)}` : e164;
}
