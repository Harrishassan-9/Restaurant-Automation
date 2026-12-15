import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { publicEnv } from "@/lib/env";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Database } from "@/types/database";

const log = createLogger("team.invitations");

type Role = Database["public"]["Enums"]["org_role"];

export const hashInviteToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Random URL-safe token; only its hash is stored (invitations.token_hash). */
export function newInviteToken() {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export const inviteUrl = (token: string) => new URL(`/invite/${token}`, publicEnv().NEXT_PUBLIC_APP_URL).toString();

export interface InvitationView {
  email: string;
  role: Exclude<Role, "owner">;
  restaurantName: string;
  branchName: string | null;
  inviterName: string | null;
  state: "open" | "expired" | "used";
}

/**
 * Looks up an invitation by its link token, before the person has an account.
 * Uses the service role: holding the unguessable token is the authorisation,
 * and only display fields are returned.
 */
export async function getInvitationByToken(token: string): Promise<InvitationView | null> {
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("invitations")
    .select("email, role, expires_at, accepted_at, revoked_at, invited_by, organizations(name), branches(name)")
    .eq("token_hash", hashInviteToken(token))
    .maybeSingle();
  if (error) {
    log.error("invitation lookup failed", { error });
    throw error;
  }
  if (!data || data.revoked_at) return null;

  let inviterName: string | null = null;
  if (data.invited_by) {
    const { data: inviter } = await admin.from("profiles").select("full_name, email").eq("id", data.invited_by).maybeSingle();
    inviterName = inviter?.full_name ?? inviter?.email ?? null;
  }

  return {
    email: data.email,
    role: data.role as InvitationView["role"],
    restaurantName: data.organizations?.name ?? "a restaurant",
    branchName: data.branches?.name ?? null,
    inviterName,
    state: data.accepted_at ? "used" : new Date(data.expires_at) < new Date() ? "expired" : "open",
  };
}
