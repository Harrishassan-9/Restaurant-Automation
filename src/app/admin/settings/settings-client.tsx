"use client";

import { LogOut, ShieldOff } from "lucide-react";
import { useState, useTransition } from "react";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SaveButton, useDirtyForm } from "@/components/ui/save-button";
import { toast } from "@/components/ui/toaster";
import { setPlatformAdmin, updateAdminProfile } from "../actions";

type ProfileValues = { fullName: string };

export function AdminProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const form = useDirtyForm<ProfileValues>({ fullName });
  const [error, setError] = useState<string>();
  const [touched, setTouched] = useState(false);
  const [pending, startTransition] = useTransition();
  const liveError = touched && form.values.fullName.trim().length < 2 ? "Enter your full name" : undefined;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (liveError) return;
        startTransition(async () => {
          const res = await updateAdminProfile(form.values);
          if (res.ok) {
            setError(undefined);
            form.markSaved();
          } else if (res.fieldErrors?.fullName) setError(res.fieldErrors.fullName);
          else toast.error(res.error);
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName" error={error ?? liveError} hint="Shown in the sidebar, on the overview and in the audit log.">
          <Input
            {...fieldAria("fullName", error ?? liveError, true)}
            placeholder="e.g. Ayesha Khan"
            maxLength={120}
            value={form.values.fullName}
            onChange={(e) => {
              form.set("fullName", e.target.value);
              setError(undefined);
            }}
            onBlur={() => setTouched(true)}
          />
        </Field>
        <Field label="Email" htmlFor="email" hint="You sign in with a one-time code sent here. No password.">
          <Input id="email" value={email} disabled />
        </Field>
      </div>
      <div className="flex items-center justify-end gap-3">
        {form.dirty && (
          <button type="button" onClick={form.reset} className="text-sm text-muted underline-offset-2 hover:text-ink hover:underline">
            Discard changes
          </button>
        )}
        <SaveButton dirty={form.dirty} justSaved={form.justSaved} loading={pending} />
      </div>
    </form>
  );
}

export function RemoveAdminButton({ userId, name }: { userId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <ShieldOff className="size-3.5" /> Remove
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title={`Remove ${name}'s admin access?`} description="They lose the admin console straight away. Their account and any restaurant they belong to stay as they are.">
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await setPlatformAdmin(userId, false);
                  if (res.ok) {
                    toast.success(`${name} no longer has admin access`);
                    setOpen(false);
                  } else toast.error(res.error);
                })
              }
            >
              Remove access
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function SignOutButton() {
  return (
    <Button variant="secondary" onClick={() => void signOut()}>
      <LogOut className="size-4" /> Sign out
    </Button>
  );
}
