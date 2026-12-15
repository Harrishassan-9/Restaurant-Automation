"use client";

import { MapPin, ShieldCheck, Store, UserRound } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";
import type { InvitationView } from "@/lib/team/invitations";
import {
  acceptInvitationAsCurrentUser,
  completeInviteSignIn,
  signOutForInvite,
  startInviteSignIn,
  type CodeSent,
} from "../../actions";
import { CodeStep } from "../../code-step";

const ROLE_LINE = {
  manager: "Stamp visits, redeem rewards, see customers and invite cashiers.",
  staff: "Stamp visits and redeem rewards at the till.",
} as const;

export function InviteAccept({ token, invitation, signedInAs }: { token: string; invitation: InvitationView; signedInAs: string | null }) {
  const [fullName, setFullName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [pending, startTransition] = useTransition();

  const sameAccount = signedInAs?.toLowerCase() === invitation.email.toLowerCase();

  if (sent) {
    return (
      <CodeStep
        sent={sent}
        title="Check your inbox"
        submitLabel={`Join ${invitation.restaurantName}`}
        onSubmit={(code) => completeInviteSignIn({ token, code, fullName })}
        onResend={() => startInviteSignIn({ token })}
        onBack={() => setSent(null)}
      />
    );
  }

  const summary = (
    <>
      <div className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand">
        <Store className="size-5" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">Join {invitation.restaurantName}</h1>
      <p className="mt-2 text-sm text-muted">
        {invitation.inviterName ? `${invitation.inviterName} invited you` : "You've been invited"} as{" "}
        <span className="font-medium capitalize text-ink">{invitation.role}</span>.
      </p>
      <ul className="mt-6 grid gap-2.5 rounded-lg border border-line bg-surface p-4 text-sm">
        <li className="flex items-center gap-2.5">
          <ShieldCheck className="size-4 shrink-0 text-brand" /> {ROLE_LINE[invitation.role]}
        </li>
        <li className="flex items-center gap-2.5">
          <MapPin className="size-4 shrink-0 text-brand" /> {invitation.branchName ?? "All branches"}
        </li>
        <li className="flex items-center gap-2.5">
          <UserRound className="size-4 shrink-0 text-brand" /> {invitation.email}
        </li>
      </ul>
    </>
  );

  if (signedInAs) {
    return (
      <div>
        {summary}
        {sameAccount ? (
          <>
            {error && <Notice className="mt-5">{error}</Notice>}
            <Button
              size="lg"
              className="mt-8 w-full"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await acceptInvitationAsCurrentUser({ token });
                  if (res && !res.ok) setError(res.error);
                })
              }
            >
              Join {invitation.restaurantName}
            </Button>
          </>
        ) : (
          <>
            <Notice tone="warning" className="mt-5">
              You&apos;re signed in as <span className="font-medium">{signedInAs}</span>, but this invitation is for{" "}
              <span className="font-medium">{invitation.email}</span>.
            </Notice>
            <Button size="lg" className="mt-6 w-full" loading={pending} onClick={() => startTransition(() => signOutForInvite(token))}>
              Sign out and continue
            </Button>
          </>
        )}
      </div>
    );
  }

  return (
    <div>
      {summary}
      <form
        noValidate
        className="mt-6 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (fullName.trim().length < 2) {
            setNameError("Enter your full name so your team knows who stamped a visit");
            return;
          }
          startTransition(async () => {
            setError(null);
            const res = await startInviteSignIn({ token });
            if (res.ok) setSent(res.data);
            else setError(res.error);
          });
        }}
      >
        <Field label="Your name" htmlFor="fullName" error={nameError ?? undefined}>
          <Input
            {...fieldAria("fullName", nameError ?? undefined)}
            placeholder="e.g. Bilal Ahmed"
            autoComplete="name"
            autoFocus
            maxLength={120}
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setNameError(null);
            }}
          />
        </Field>
        {error && <Notice>{error}</Notice>}
        <Button type="submit" size="lg" loading={pending}>
          Email me a code
        </Button>
        <p className="text-center text-[13px] text-muted">No password needed. We send a one-time code to {invitation.email}.</p>
      </form>
    </div>
  );
}
