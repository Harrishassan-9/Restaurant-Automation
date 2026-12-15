/** Display helpers shared by server and client components. */

/** Minor units → "PKR 1,500" (no decimals for whole amounts). */
export function formatMoney(minor: number, currency = "PKR"): string {
  const major = minor / 100;
  const formatted = new Intl.NumberFormat("en-PK", {
    minimumFractionDigits: Number.isInteger(major) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(major);
  return `${currency === "PKR" ? "Rs" : currency} ${formatted}`;
}

/** Major units typed by a person ("1,500") → minor units, or null if invalid. */
export function parseMoneyToMinor(input: string): number | null {
  const cleaned = input.replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const minor = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(minor) ? minor : null;
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", ...opts }).format(new Date(iso));
}

export function formatRelativeDays(iso: string): string {
  const days = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "tomorrow";
  return `in ${days} days`;
}

export function pluralize(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** ISO timestamp `days` ago (query bounds; not for rendering). */
export function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000).toISOString();
}
