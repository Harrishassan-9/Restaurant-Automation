"use client";

import { Mail } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";
import { completeSignIn, startSignIn, type CodeSent } from "../actions";
import { CodeStep } from "../code-step";

export function LoginForm() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") ?? undefined;
  const linkError = searchParams.get("error");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [pending, startTransition] = useTransition();

  const sendCode = () =>
    startTransition(async () => {
      setError(null);
      const result = await startSignIn({ email, next });
      if (result.ok) setSent(result.data);
      else setError({ message: result.error, code: result.code });
    });

  if (sent) {
    return (
      <CodeStep
        sent={sent}
        title="Check your inbox"
        submitLabel="Sign in"
        onSubmit={(code) => completeSignIn({ email: sent.email, code, next })}
        onResend={() => startSignIn({ email: sent.email, next })}
        onBack={() => setSent(null)}
      />
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Sign in to your restaurant</h1>
      <p className="mt-2 text-sm text-muted">Enter your work email and we&apos;ll send you a sign-in code.</p>

      {(linkError === "link_expired" || linkError === "link_invalid") && (
        <Notice tone="warning" className="mt-6">
          That sign-in link has expired or was already used. Enter your email for a fresh code.
        </Notice>
      )}

      <form
        noValidate
        className="mt-8 grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          sendCode();
        }}
      >
        <Field label="Work email" htmlFor="email">
          <Input
            {...fieldAria("email", error?.message)}
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="you@restaurant.pk"
            autoComplete="email"
            leading={<Mail className="size-4" />}
            autoFocus
          />
        </Field>

        {error && (
          <Notice tone={error.code === "not_registered" ? "warning" : "danger"}>
            {error.message}{" "}
            {error.code === "not_registered" && (
              <Link href="/register" className="font-medium underline underline-offset-2">
                Register your restaurant
              </Link>
            )}
          </Notice>
        )}

        <Button type="submit" size="lg" loading={pending} disabled={!email.trim()}>
          Send sign-in code
        </Button>
      </form>

      <p className="mt-6 text-center text-[13px] text-muted">
        New to Regulars?{" "}
        <Link href="/register" className="font-medium text-brand hover:underline">
          Register your restaurant
        </Link>
      </p>
    </div>
  );
}
