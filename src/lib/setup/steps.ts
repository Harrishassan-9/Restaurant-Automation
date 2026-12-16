/** Guided setup steps, in order (shared by server and client). */
export const SETUP_STEPS = ["card", "details", "qr", "team", "menu", "first-stamp"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export type SetupStatus = "not_started" | "in_progress" | "skipped" | "completed";

export const isSetupStep = (v: unknown): v is SetupStep => SETUP_STEPS.includes(v as SetupStep);

export const SETUP_COPY: Record<SetupStep, { title: string; short: string; minutes: number }> = {
  card: { title: "Design your loyalty card", short: "Reward and rules", minutes: 1 },
  details: { title: "Add your logo and address", short: "So guests know and find you", minutes: 1 },
  qr: { title: "Set up your tables", short: "A QR for every table", minutes: 2 },
  team: { title: "Invite your cashiers", short: "Their own sign-in", minutes: 1 },
  menu: { title: "Add your menu", short: "Dishes, prices, photos", minutes: 3 },
  "first-stamp": { title: "Stamp your first visit", short: "Try it on yourself", minutes: 1 },
};

/**
 * Where a signed-in owner should land. Unpaid → paywall; paid but never
 * started → welcome; started and not finished → the step they left on.
 */
export function setupRedirect(slug: string, plan: string | null, status: SetupStatus, step: string | null): string | null {
  if (status === "skipped" || status === "completed") return null;
  if (plan !== "pro") return status === "not_started" ? `/start/${slug}` : null;
  if (status === "not_started") return `/start/${slug}/welcome`;
  return `/start/${slug}/setup${isSetupStep(step) ? `?step=${step}` : ""}`;
}
