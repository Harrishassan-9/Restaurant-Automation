import { CircleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/spinner";
import { getSessionUser } from "@/lib/auth/session";
import { getInvitationByToken } from "@/lib/team/invitations";
import { InviteAccept } from "./invite-accept";

export const metadata: Metadata = { title: "Join your team", robots: { index: false } };

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4">
          <Skeleton className="h-11 w-11 rounded-full" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="mt-6 h-12 w-full" />
        </div>
      }
    >
      <Invite params={params} />
    </Suspense>
  );
}

async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invitation, user] = await Promise.all([getInvitationByToken(token), getSessionUser()]);

  if (!invitation || invitation.state !== "open") {
    const title = !invitation ? "This invitation link isn't valid" : invitation.state === "expired" ? "This invitation has expired" : "This invitation was already used";
    return (
      <div>
        <div className="flex size-11 items-center justify-center rounded-full bg-warning-soft text-warning">
          <CircleAlert className="size-5" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-2 text-sm text-muted">
          Ask the person who invited you to send a new link from their Team page. Already joined? Sign in with your email.
        </p>
        <Button asChild size="lg" className="mt-8 w-full">
          <Link href="/login">Sign in to your restaurant</Link>
        </Button>
      </div>
    );
  }

  return (
    <InviteAccept
      token={token}
      invitation={invitation}
      signedInAs={user?.email ?? null}
    />
  );
}
