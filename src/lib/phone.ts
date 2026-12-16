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
  // "+92 0300…" (country picked, then typed the local way) and "0300…" both work.
  if (digits.startsWith("0")) digits = digits.slice(1);

  // Mobile numbers: 3XX XXXXXXX (10 digits after the country code)
  if (!/^3\d{9}$/.test(digits)) return null;
  return `+92${digits}`;
}

/**
 * +923001234567 → "0300 1234567". Restaurant landlines read the local way too:
 * +92512826121 → "051 2826121", UAN +9251111223344 → "051 111 223 344".
 */
export function formatPkMobile(e164: string): string {
  const local = e164.replace(/^\+92/, "0");
  if (/^03\d{9}$/.test(local)) return `${local.slice(0, 4)} ${local.slice(4)}`;
  if (/^0\d{2}111\d{6}$/.test(local)) return `${local.slice(0, 3)} 111 ${local.slice(6, 9)} ${local.slice(9)}`;
  if (/^0[1-9]\d{8,9}$/.test(local)) return `${local.slice(0, 3)} ${local.slice(3)}`;
  return e164;
}

/**
 * Countries in the phone picker: Pakistan first (the default), then where guests and
 * owners most often have numbers from. `digits` is the national number length without
 * the trunk 0; `example` is the placeholder.
 */
export const PHONE_COUNTRIES = [
  { iso: "PK", name: "Pakistan", dial: "92", digits: [10, 10], example: "300 1234567" },
  { iso: "AE", name: "United Arab Emirates", dial: "971", digits: [8, 9], example: "50 123 4567" },
  { iso: "SA", name: "Saudi Arabia", dial: "966", digits: [9, 9], example: "50 123 4567" },
  { iso: "QA", name: "Qatar", dial: "974", digits: [8, 8], example: "3312 3456" },
  { iso: "OM", name: "Oman", dial: "968", digits: [8, 8], example: "9212 3456" },
  { iso: "KW", name: "Kuwait", dial: "965", digits: [8, 8], example: "5001 2345" },
  { iso: "BH", name: "Bahrain", dial: "973", digits: [8, 8], example: "3600 1234" },
  { iso: "GB", name: "United Kingdom", dial: "44", digits: [10, 10], example: "7400 123456" },
  { iso: "US", name: "United States", dial: "1", digits: [10, 10], example: "201 555 0123" },
  { iso: "CA", name: "Canada", dial: "1", digits: [10, 10], example: "506 234 5678" },
  { iso: "AU", name: "Australia", dial: "61", digits: [9, 9], example: "412 345 678" },
  { iso: "DE", name: "Germany", dial: "49", digits: [10, 11], example: "1512 3456789" },
  { iso: "TR", name: "Türkiye", dial: "90", digits: [10, 10], example: "501 234 5678" },
  { iso: "MY", name: "Malaysia", dial: "60", digits: [9, 10], example: "12 345 6789" },
  { iso: "CN", name: "China", dial: "86", digits: [11, 11], example: "131 2345 6789" },
] as const;

export type PhoneCountry = (typeof PHONE_COUNTRIES)[number];
export type PhoneCountryIso = PhoneCountry["iso"];

/** The country whose dial code starts an international number (+1 reads as the US). */
export function countryForNumber(international: string): PhoneCountry | null {
  const digits = international.replace(/\D/g, "");
  let best: PhoneCountry | null = null;
  for (const c of PHONE_COUNTRIES) if (digits.startsWith(c.dial) && (!best || c.dial.length > best.dial.length)) best = c;
  return best;
}

/**
 * Any mobile number to E.164, or null. A number without a country code is read as
 * Pakistani; "+971 50 123 4567" or "00971…" use that country's length rules.
 */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim().replace(/^00/, "+");
  if (!trimmed.startsWith("+")) return normalizePkMobile(trimmed);
  const country = countryForNumber(trimmed);
  if (!country) {
    // Not in the picker: accept any plausible E.164 number.
    const digits = trimmed.replace(/\D/g, "");
    return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  }
  if (country.iso === "PK") return normalizePkMobile(trimmed);
  const national = trimmed.replace(/\D/g, "").slice(country.dial.length).replace(/^0+/, "");
  const [min, max] = country.digits;
  if (!/^\d+$/.test(national) || national.length < min || national.length > max) return null;
  return `+${country.dial}${national}`;
}

/** Display form: Pakistani numbers the local way, others as "+971 501234567". */
export function formatPhone(e164: string): string {
  if (e164.startsWith("+92")) return formatPkMobile(e164);
  const country = countryForNumber(e164);
  return country ? `+${country.dial} ${e164.slice(country.dial.length + 1)}` : e164;
}
