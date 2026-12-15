"use server";

import { redirect } from "next/navigation";
import { fail, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { isSetupStep, type SetupStatus, type SetupStep } from "@/lib/setup/steps";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("setup.actions");

async function save(slug: string, status: SetupStatus, step: SetupStep | null) {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return { ok: false as const, error: "Only the owner can run the setup." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({ setup_status: status, setup_step: step })
    .eq("id", ctx.restaurant.organization_id);
  const l = log.child({ slug, userId: ctx.user.id, requestId: await getRequestId() });
  if (error) {
    l.error("could not save setup progress", { status, step, error });
    return { ok: false as const, error: "Couldn't save your progress. Please try again." };
  }
  l.info("setup progress saved", { status, step });
  return { ok: true as const };
}

export async function startSetup(slug: string): Promise<ActionResult<never>> {
  const res = await save(slug, "in_progress", "card");
  if (!res.ok) return fail(res.error);
  redirect(`/start/${slug}/setup?step=card`);
}

export async function skipSetup(slug: string): Promise<ActionResult<never>> {
  const res = await save(slug, "skipped", null);
  if (!res.ok) return fail(res.error);
  redirect(`/app/${slug}`);
}

/** Remembers the step the owner is on, so signing out resumes here. */
export async function goToStep(slug: string, step: string): Promise<ActionResult<null>> {
  if (!isSetupStep(step)) return fail("Unknown step.");
  const res = await save(slug, "in_progress", step);
  return res.ok ? ok(null) : fail(res.error);
}

export async function finishSetup(slug: string): Promise<ActionResult<never>> {
  const res = await save(slug, "completed", null);
  if (!res.ok) return fail(res.error);
  redirect(`/app/${slug}`);
}
