import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { TeamView, type TeamInvite, type TeamMember } from "./team-view";

export const metadata: Metadata = { title: "Team" };

const log = createLogger("team.page");

export default function TeamPage({ params }: PageProps<"/app/[org]/team">) {
  return (
    <Suspense fallback={<Skeleton className="h-[420px] w-full rounded-xl" />}>
      <Team params={params} />
    </Suspense>
  );
}

async function Team({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.manageTeam) notFound();
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [members, invites, allBranches, usage] = await Promise.all([
    supabase.from("organization_members").select("user_id, role, branch_id, created_at").eq("organization_id", orgId).order("created_at"),
    supabase
      .from("invitations")
      .select("id, email, role, branch_id, created_at, expires_at")
      .eq("organization_id", orgId)
      .is("accepted_at", null)
      .is("revoked_at", null)
      .order("created_at", { ascending: false }),
    supabase.from("branches").select("id, name").eq("organization_id", orgId).eq("is_active", true).order("created_at"),
    getPlanUsage(orgId),
  ]);
  const failed = [members, invites, allBranches].find((r) => r.error)?.error;
  if (failed) {
    log.error("could not load team", { orgId, error: failed });
    throw failed;
  }

  const ids = (members.data ?? []).map((m) => m.user_id);
  const { data: profiles } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));
  const branchName = new Map((allBranches.data ?? []).map((b) => [b.id, b.name]));

  const team: TeamMember[] = (members.data ?? []).map((m) => ({
    userId: m.user_id,
    name: byId.get(m.user_id)?.full_name ?? null,
    email: byId.get(m.user_id)?.email ?? "—",
    role: m.role,
    branch: m.branch_id ? (branchName.get(m.branch_id) ?? "Inactive branch") : null,
    branchId: m.branch_id,
    joinedAt: m.created_at,
    isYou: m.user_id === ctx.user.id,
  }));
  const pending: TeamInvite[] = (invites.data ?? []).map((i) => ({
    id: i.id,
    email: i.email,
    role: i.role,
    branch: i.branch_id ? (branchName.get(i.branch_id) ?? null) : null,
    expiresAt: i.expires_at,
    expired: new Date(i.expires_at) < new Date(),
  }));

  // Managers scoped to a branch can only invite to that branch.
  const myBranch = ctx.restaurant.branch_id;
  const inviteBranches = (allBranches.data ?? []).filter((b) => !myBranch || b.id === myBranch);

  return (
    <TeamView
      slug={org}
      myRole={ctx.restaurant.role}
      myBranchId={myBranch}
      members={team}
      invites={pending}
      branches={inviteBranches}
      isPro={usage.plan === "pro"}
      canBill={ctx.can.manageBilling}
    />
  );
}
