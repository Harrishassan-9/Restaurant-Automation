"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { sendEmail } from "@/lib/email/send";
import { invitationEmail } from "@/lib/email/templates";
import { publicEnv } from "@/lib/env";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { createClient } from "@/lib/supabase/server";
import { inviteUrl, newInviteToken } from "@/lib/team/invitations";
import { emailSchema } from "@/lib/validation/auth";

const baseLog = createLogger("team.actions");

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const log = baseLog.child({ action, slug, userId: ctx.user.id, requestId: await getRequestId() });
  return { ctx, log, supabase: await createClient() };
}

const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(["manager", "staff"], { error: "Choose a role" }),
  branchId: z.uuid().or(z.literal("all")),
});

export interface InviteSent {
  url: string;
  emailed: boolean;
}

export async function inviteMember(slug: string, input: z.input<typeof inviteSchema>): Promise<ActionResult<InviteSent>> {
  const { ctx, log, supabase } = await context(slug, "invite");
  if (!ctx.can.manageTeam) return fail("Only owners and managers can invite people.");
  const parsed = inviteSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const { email, role, branchId } = parsed.data;

  const { token, hash } = newInviteToken();
  const done = log.time("invite_member", { email, role, branchId });
  const { error } = await supabase.rpc("invite_member", {
    p_org: ctx.restaurant.organization_id,
    p_email: email,
    p_role: role,
    // null = all branches; generated RPC types don't model nullable uuid args.
    p_branch: (branchId === "all" ? null : branchId) as string,
    p_token_hash: hash,
  });
  if (error) {
    log.warn("invite_member rejected", { error });
    if (error.hint === "seat_limit") return fail("Your plan has no free seats. Go live on Pro for unlimited team members.", { code: "seat_limit" });
    if (error.hint === "already_member") return fail("This person is already on your team.", { fieldErrors: { email: "Already on your team" } });
    if (error.hint === "role_not_allowed") return fail("Managers can invite staff only.");
    if (error.hint === "branch_not_allowed") return fail("You can only invite people to your own branch.");
    return fail("Couldn't create the invitation. Please try again.");
  }

  const url = inviteUrl(token);
  let emailed = false;
  try {
    const { data: me } = await supabase.from("profiles").select("full_name").eq("id", ctx.user.id).maybeSingle();
    const res = await sendEmail(
      invitationEmail({ to: email, restaurantName: ctx.restaurant.name, inviterName: me?.full_name ?? null, role, url, appUrl: publicEnv().NEXT_PUBLIC_APP_URL }),
    );
    emailed = res.delivered;
  } catch (err) {
    // The invitation exists either way; the owner can still share the link.
    log.error("invitation email failed", { email, error: err });
  }
  done({ emailed });
  revalidatePath(`/app/${slug}/team`);
  return ok({ url, emailed });
}

export async function revokeInvitation(slug: string, invitationId: string): Promise<ActionResult<null>> {
  const { log, supabase } = await context(slug, "revoke");
  const { error } = await supabase.rpc("revoke_invitation", { p_invitation: invitationId });
  if (error) {
    log.warn("revoke_invitation rejected", { invitationId, error });
    return fail("Couldn't cancel the invitation.");
  }
  log.info("invitation revoked", { invitationId });
  revalidatePath(`/app/${slug}/team`);
  return ok(null);
}

export async function removeMember(slug: string, userId: string): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "remove");
  const { error } = await supabase.rpc("remove_member", { p_org: ctx.restaurant.organization_id, p_user: userId });
  if (error) {
    log.warn("remove_member rejected", { memberId: userId, error });
    if (error.hint === "is_owner") return fail("The owner can't be removed.");
    return fail("You can't remove this person.");
  }
  log.info("member removed", { memberId: userId });
  revalidatePath(`/app/${slug}/team`);
  return ok(null);
}
