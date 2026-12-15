"use client";

import { Check, Clock, Copy, Lock, Mail, MoreHorizontal, Send, Sparkles, UserMinus, UserPlus, X } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatRelativeDays } from "@/lib/format";
import { initials } from "@/lib/utils";
import { inviteMember, removeMember, revokeInvitation, type InviteSent } from "./actions";

export interface TeamMember {
  userId: string;
  name: string | null;
  email: string;
  role: "owner" | "manager" | "staff";
  branch: string | null;
  branchId: string | null;
  joinedAt: string;
  isYou: boolean;
}

export interface TeamInvite {
  id: string;
  email: string;
  role: "owner" | "manager" | "staff";
  branch: string | null;
  expiresAt: string;
  expired: boolean;
}

interface Props {
  slug: string;
  myRole: "owner" | "manager" | "staff";
  myBranchId: string | null;
  members: TeamMember[];
  invites: TeamInvite[];
  branches: { id: string; name: string }[];
  isPro: boolean;
  canBill: boolean;
}

const ROLE_COPY = {
  owner: "Everything, including billing",
  manager: "Stamp, redeem, customers, void visits, invite staff",
  staff: "Stamp visits and redeem rewards",
} as const;

export function TeamView({ slug, myRole, myBranchId, members, invites, branches, isPro, canBill }: Props) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const canRemove = (m: TeamMember) =>
    !m.isYou && m.role !== "owner" && (myRole === "owner" || (myRole === "manager" && m.role === "staff" && (!myBranchId || m.branchId === myBranchId)));

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Team"
        description="Give managers and cashiers their own sign-in. No shared passwords, every stamp is tracked to a person."
        actions={
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus className="size-4" /> Invite someone
          </Button>
        }
      />

      {!isPro && (
        <Card className="flex flex-col gap-4 border-warning/30 bg-warning-soft/40 p-5 sm:flex-row sm:items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warning-soft text-warning">
            <Lock className="size-4" />
          </div>
          <div className="flex-1">
            <p className="font-semibold">Team seats come with Pro</p>
            <p className="mt-0.5 text-sm text-muted">Go live to add unlimited managers and cashiers across every branch.</p>
          </div>
          {canBill && (
            <Button asChild>
              <Link href={`/app/${slug}/billing`}>
                <Sparkles className="size-4" /> Go live
              </Link>
            </Button>
          )}
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="font-semibold">Members</p>
          <span className="text-[13px] text-muted">{members.length}</span>
        </div>
        <ul className="divide-y divide-line">
          {members.map((m) => (
            <li key={m.userId} className="flex items-center gap-3 px-5 py-3.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[13px] font-semibold text-brand">
                {initials(m.name ?? m.email) || m.email.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 truncate text-sm font-medium">
                  {m.name ?? m.email}
                  {m.isYou && <Badge>You</Badge>}
                </p>
                <p className="truncate text-xs text-muted">
                  {m.name ? `${m.email} · ` : ""}
                  {m.branch ?? "All branches"} · joined {formatDate(m.joinedAt)}
                </p>
              </div>
              <Badge tone={m.role === "owner" ? "brand" : "neutral"} className="capitalize">
                {m.role}
              </Badge>
              {canRemove(m) ? <RemoveMember slug={slug} member={m} /> : <span className="size-9" />}
            </li>
          ))}
        </ul>
      </Card>

      {invites.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <p className="font-semibold">Pending invitations</p>
            <span className="text-[13px] text-muted">{invites.length}</span>
          </div>
          <ul className="divide-y divide-line">
            {invites.map((i) => (
              <PendingInvite key={i.id} slug={slug} invite={i} />
            ))}
          </ul>
        </Card>
      )}

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        slug={slug}
        myRole={myRole}
        myBranchId={myBranchId}
        branches={branches}
        canBill={canBill}
      />
    </div>
  );
}

function RemoveMember({ slug, member }: { slug: string; member: TeamMember }) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${member.name ?? member.email}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onSelect={() => setConfirm(true)} className="text-danger">
            <UserMinus /> Remove from team
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent
          title={`Remove ${member.name ?? member.email}?`}
          description="They lose access straight away. Visits they stamped stay in your history."
        >
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Keep</Button>
            </DialogClose>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await removeMember(slug, member.userId);
                  if (res.ok) {
                    toast.success("Removed from your team");
                    setConfirm(false);
                  } else toast.error(res.error);
                })
              }
            >
              Remove
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PendingInvite({ slug, invite }: { slug: string; invite: TeamInvite }) {
  const [pending, startTransition] = useTransition();
  return (
    <li className="flex items-center gap-3 px-5 py-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted">
        <Mail className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{invite.email}</p>
        <p className="flex items-center gap-1 text-xs text-muted">
          <Clock className="size-3" />
          {invite.expired ? "Expired. Invite again for a new link" : `Expires ${formatRelativeDays(invite.expiresAt)}`} · {invite.branch ?? "All branches"}
        </p>
      </div>
      <Badge tone={invite.expired ? "warning" : "neutral"} className="capitalize">
        {invite.role}
      </Badge>
      <Button
        variant="ghost"
        size="sm"
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await revokeInvitation(slug, invite.id);
            if (res.ok) toast.success("Invitation cancelled");
            else toast.error(res.error);
          })
        }
      >
        <X className="size-3.5" /> Cancel
      </Button>
    </li>
  );
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

function InviteDialog({
  open,
  onOpenChange,
  slug,
  myRole,
  myBranchId,
  branches,
  canBill,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slug: string;
  myRole: Props["myRole"];
  myBranchId: string | null;
  branches: { id: string; name: string }[];
  canBill: boolean;
}) {
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [role, setRole] = useState<"manager" | "staff">(myRole === "owner" ? "manager" : "staff");
  const [branchId, setBranchId] = useState<string>(myBranchId ?? "all");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [sent, setSent] = useState<InviteSent | null>(null);
  const [pending, startTransition] = useTransition();

  const trimmed = email.trim();
  const emailValid = EMAIL_RE.test(trimmed);
  const liveEmailError = touched && trimmed && !emailValid ? "That doesn't look like an email address" : undefined;

  const roleOptions = [
    ...(myRole === "owner" ? [{ value: "manager", label: "Manager", description: ROLE_COPY.manager }] : []),
    { value: "staff", label: "Staff (cashier)", description: ROLE_COPY.staff },
  ];
  const branchOptions = [
    ...(myBranchId ? [] : [{ value: "all", label: "All branches" }]),
    ...branches.map((b) => ({ value: b.id, label: b.name })),
  ];

  const reset = () => {
    setEmail("");
    setTouched(false);
    setErrors({});
    setError(null);
    setSent(null);
  };

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const res = await inviteMember(slug, { email: trimmed, role, branchId });
      if (res.ok) {
        setSent(res.data);
        toast.success(res.data.emailed ? `Invitation emailed to ${trimmed}` : "Invitation created");
      } else {
        setErrors(res.fieldErrors ?? {});
        if (!res.fieldErrors) setError({ message: res.error, code: res.code });
      }
    });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setTimeout(reset, 200);
      }}
    >
      <DialogContent
        title={sent ? "Invitation ready" : "Invite to your team"}
        description={
          sent
            ? sent.emailed
              ? `We emailed ${trimmed} a link to join. You can also send it on WhatsApp.`
              : "Email delivery is off in demo mode. Share this link with them on WhatsApp."
            : "They'll get a link to join. They sign in with a code sent to their email, so there are no passwords."
        }
      >
        {sent ? (
          <div className="grid gap-4">
            <div className="flex items-center gap-2 rounded-md border border-line bg-canvas p-2 pl-3">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted">{sent.url}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  await navigator.clipboard.writeText(sent.url);
                  toast.success("Link copied");
                }}
              >
                <Copy className="size-3.5" /> Copy
              </Button>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" onClick={reset}>
                <UserPlus className="size-4" /> Invite another
              </Button>
              <Button asChild>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`Join our team on Regulars: ${sent.url}`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Send className="size-4" /> Share on WhatsApp
                </a>
              </Button>
            </div>
          </div>
        ) : (
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              setTouched(true);
              if (emailValid) submit();
            }}
          >
            <Field label="Email" htmlFor="invite-email" error={errors.email ?? liveEmailError} success={emailValid ? "Looks good" : undefined}>
              <Input
                {...fieldAria("invite-email", errors.email ?? liveEmailError)}
                type="email"
                placeholder="e.g. bilal@chaiandco.pk"
                autoComplete="off"
                autoFocus
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors({});
                  setError(null);
                }}
                onBlur={() => setTouched(true)}
                leading={<Mail className="size-4" />}
              />
            </Field>
            <Field label="Role" htmlFor="invite-role" hint={ROLE_COPY[role]}>
              <Select id="invite-role" value={role} onValueChange={(v) => setRole(v as "manager" | "staff")} options={roleOptions} />
            </Field>
            {branchOptions.length > 1 && (
              <Field label="Branch" htmlFor="invite-branch" hint="Where they work. Pick All branches for area managers.">
                <Select id="invite-branch" value={branchId} onValueChange={setBranchId} options={branchOptions} />
              </Field>
            )}
            {error && (
              <Notice tone={error.code === "seat_limit" ? "warning" : "danger"}>
                {error.message}{" "}
                {error.code === "seat_limit" && canBill && (
                  <Link href={`/app/${slug}/billing`} className="font-medium underline underline-offset-2">
                    See Pro
                  </Link>
                )}
              </Notice>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <DialogClose asChild>
                <Button variant="secondary" type="button">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" loading={pending} disabled={!trimmed}>
                <Check className="size-4" /> Send invitation
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
