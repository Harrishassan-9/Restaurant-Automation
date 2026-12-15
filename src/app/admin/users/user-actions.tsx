"use client";

import { Ban, MoreHorizontal, ShieldCheck, ShieldOff, UserCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { setPlatformAdmin, setUserSuspended } from "../actions";

type Pending = { kind: "admin"; grant: boolean } | { kind: "suspend"; suspend: boolean } | null;

export function UserActions({ userId, name, isAdmin, suspended }: { userId: string; name: string; isAdmin: boolean; suspended: boolean }) {
  const [confirm, setConfirm] = useState<Pending>(null);
  const [pending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      if (!confirm) return;
      const res = confirm.kind === "admin" ? await setPlatformAdmin(userId, confirm.grant) : await setUserSuspended(userId, confirm.suspend);
      if (res.ok) {
        toast.success(
          confirm.kind === "admin"
            ? confirm.grant
              ? `${name} can now open the admin console`
              : `${name} no longer has admin access`
            : confirm.suspend
              ? `${name} can't sign in anymore`
              : `${name} can sign in again`,
        );
        setConfirm(null);
      } else toast.error(res.error);
    });

  const copy =
    confirm?.kind === "admin"
      ? confirm.grant
        ? { title: `Make ${name} a platform admin?`, body: "They'll see every restaurant, revenue and user, and can change plans.", cta: "Grant access", danger: false }
        : { title: `Remove ${name}'s admin access?`, body: "They keep their restaurant account.", cta: "Remove access", danger: true }
      : confirm?.kind === "suspend"
        ? confirm.suspend
          ? { title: `Suspend ${name}?`, body: "They're signed out and can't sign in until you restore access. Their restaurant keeps running for its team.", cta: "Suspend", danger: true }
          : { title: `Restore ${name}?`, body: "They can sign in again straight away.", cta: "Restore access", danger: false }
        : null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${name}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {isAdmin ? (
            <DropdownMenuItem onSelect={() => setConfirm({ kind: "admin", grant: false })}>
              <ShieldOff /> Remove admin access
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onSelect={() => setConfirm({ kind: "admin", grant: true })}>
              <ShieldCheck /> Make platform admin
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {suspended ? (
            <DropdownMenuItem onSelect={() => setConfirm({ kind: "suspend", suspend: false })}>
              <UserCheck /> Restore sign-in
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem className="text-danger" onSelect={() => setConfirm({ kind: "suspend", suspend: true })}>
              <Ban /> Suspend sign-in
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        {copy && (
          <DialogContent title={copy.title} description={copy.body}>
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button variant={copy.danger ? "danger" : "primary"} loading={pending} onClick={run}>
                {copy.cta}
              </Button>
            </div>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
