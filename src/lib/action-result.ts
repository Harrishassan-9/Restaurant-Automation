import type { z } from "zod";

/**
 * Every server action returns this shape, so forms can show a message, map
 * field errors, and never receive a thrown error (which Next would hide in
 * production).
 */
export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: string; fieldErrors?: Record<string, string> };

export const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

export const fail = (error: string, extra: { code?: string; fieldErrors?: Record<string, string> } = {}) =>
  ({ ok: false, error, ...extra }) as const;

/** First message per field from a zod error. */
export function fieldErrorsFrom(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}
