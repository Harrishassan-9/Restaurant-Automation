"use client";

import { Check, Copy, Mail, ShieldPlus, User } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import { inviteAdmin, type AdminInviteSent } from "../actions";

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;

export function InviteAdmin() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<AdminInviteSent | null>(null);
  const [pending, startTransition] = useTransition();

  const trimmed = email.trim();
  const emailValid = EMAIL_RE.test(trimmed);
  const liveEmailError = touched && trimmed && !emailValid ? "That doesn't look like an email address" : undefined;
  const trimmedName = name.trim();
  const nameValid = trimmedName.length >= 2;
  const liveNameError = nameTouched && !nameValid ? "Enter their full name" : undefined;

  const reset = () => {
    setName("");
    setNameTouched(false);
    setErrors({});
    setEmail("");
    setTouched(false);
    setError(null);
    setSent(null);
  };

  const submit = () =>
    startTransition(async () => {
      setError(null);
      const res = await inviteAdmin({ email: trimmed, fullName: trimmedName });
      if (res.ok) {
        setSent(res.data);
        toast.success(`${trimmedName} is now a platform admin`);
      } else {
        setErrors(res.fieldErrors ?? {});
        if (!res.fieldErrors) setError(res.error);
      }
    });

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <ShieldPlus className="size-3.5" /> Add admin
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTimeout(reset, 200);
        }}
      >
        <DialogContent
          title={sent ? "Admin added" : "Add a platform admin"}
          description={
            sent
              ? sent.emailed
                ? `We emailed ${trimmed} a link to the admin console.`
                : "Email delivery is off in demo mode. Send them this sign-in link."
              : "They'll see every restaurant, revenue and user, and can change plans. Only admins can add admins."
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
              <div className="flex justify-end">
                <DialogClose asChild>
                  <Button variant="secondary">Done</Button>
                </DialogClose>
              </div>
            </div>
          ) : (
            <form
              noValidate
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                setTouched(true);
                setNameTouched(true);
                if (emailValid && nameValid) submit();
              }}
            >
              <Field label="Full name" htmlFor="admin-name" error={errors.fullName ?? liveNameError} success={nameValid ? "Looks good" : undefined}>
                <Input
                  {...fieldAria("admin-name", errors.fullName ?? liveNameError)}
                  placeholder="e.g. Ayesha Khan"
                  maxLength={120}
                  autoComplete="off"
                  autoFocus
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrors({});
                    setError(null);
                  }}
                  onBlur={() => setNameTouched(true)}
                  leading={<User className="size-4" />}
                />
              </Field>
              <Field label="Email" htmlFor="admin-email" error={errors.email ?? liveEmailError} success={emailValid ? "Looks good" : undefined}>
                <Input
                  {...fieldAria("admin-email", errors.email ?? liveEmailError)}
                  type="email"
                  placeholder="e.g. ayesha@regulars.pk"
                  maxLength={254}
                  autoComplete="off"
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
              {error && <Notice tone="danger">{error}</Notice>}
              <div className="flex justify-end gap-2 pt-1">
                <DialogClose asChild>
                  <Button variant="secondary" type="button">
                    Cancel
                  </Button>
                </DialogClose>
                <Button type="submit" loading={pending} disabled={!trimmed || !trimmedName}>
                  <Check className="size-4" /> Add admin
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
