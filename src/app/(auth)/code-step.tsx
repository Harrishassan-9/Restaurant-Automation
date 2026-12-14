"use client";

import { ArrowLeft, MailCheck } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { OtpInput } from "@/components/ui/otp-input";
import { Notice } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import type { ActionResult } from "@/lib/action-result";
import type { CodeSent } from "./actions";

const RESEND_SECONDS = 30;

export interface CodeStepProps {
  sent: CodeSent;
  title: string;
  submitLabel: string;
  onSubmit: (code: string) => Promise<ActionResult<never> | undefined>;
  onResend: () => Promise<ActionResult<CodeSent>>;
  onBack: () => void;
}

/** "Check your inbox" step shared by registration and sign-in. */
export function CodeStep({ sent, title, submitLabel, onSubmit, onResend, onBack }: CodeStepProps) {
  const [code, setCode] = useState("");
  const [current, setCurrent] = useState(sent);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const [pending, startTransition] = useTransition();
  const [resending, startResend] = useTransition();

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const submit = (value = code) => {
    if (value.length !== current.codeLength || pending) return;
    setError(null);
    startTransition(async () => {
      // On success the server action redirects, so a result means failure.
      const result = await onSubmit(value);
      if (result && !result.ok) {
        setError(result.error);
        setCode("");
      }
    });
  };

  const resend = () =>
    startResend(async () => {
      const result = await onResend();
      if (result.ok) {
        setCurrent(result.data);
        setCode("");
        setError(null);
        setCooldown(RESEND_SECONDS);
        toast.success("New code sent", { description: `Check ${result.data.email}` });
      } else {
        toast.error(result.error);
      }
    });

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="-ml-1 mb-6 inline-flex items-center gap-1.5 rounded-sm px-1 text-[13px] font-medium text-muted transition-colors hover:text-ink"
      >
        <ArrowLeft className="size-4" />
        Back
      </button>

      <div className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand">
        <MailCheck className="size-5" />
      </div>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">
        We sent a {current.codeLength}-digit code to <span className="font-medium text-ink">{current.email}</span>.
      </p>

      {current.devCode && (
        <Notice tone="brand" className="mt-5">
          <span className="font-medium">Demo mode:</span> email delivery is off, so here is your code:{" "}
          <button
            type="button"
            className="font-mono font-semibold tracking-widest underline decoration-dotted underline-offset-4"
            onClick={() => {
              setCode(current.devCode!);
              submit(current.devCode);
            }}
          >
            {current.devCode}
          </button>
        </Notice>
      )}

      <form
        className="mt-6 grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <OtpInput
          length={current.codeLength}
          value={code}
          onChange={(v) => {
            setCode(v);
            if (error) setError(null);
          }}
          onComplete={submit}
          invalid={!!error}
          disabled={pending}
          autoFocus
          label="Code from your email"
        />
        {error && <Notice>{error}</Notice>}
        <Button type="submit" size="lg" loading={pending} disabled={code.length !== current.codeLength}>
          {submitLabel}
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        Didn&apos;t get it? Check spam, or{" "}
        {cooldown > 0 ? (
          <span className="tabular-nums">resend in {cooldown}s</span>
        ) : (
          <button type="button" onClick={resend} disabled={resending} className="font-medium text-brand hover:underline disabled:opacity-60">
            {resending ? "sending…" : "send a new code"}
          </button>
        )}
      </p>
    </div>
  );
}
