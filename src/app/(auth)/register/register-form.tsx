"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { normalizePkMobile } from "@/lib/phone";
import { Notice } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { CITIES, type RegisterInput } from "@/lib/validation/auth";
import { completeRegistration, startRegistration, type CodeSent } from "../actions";
import { CodeStep } from "../code-step";
import { omit } from "@/lib/utils";

const CITY_OPTIONS = CITIES.map((c) => ({ value: c.value, label: c.value }));

const EMPTY: RegisterInput = { restaurantName: "", city: "Islamabad", fullName: "", email: "", phone: "" };

export function RegisterForm() {
  const [values, setValues] = useState<RegisterInput>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<{ message: string; code?: string } | null>(null);
  const [sent, setSent] = useState<CodeSent | null>(null);
  const [pending, startTransition] = useTransition();
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const blur = (key: string) => () => setTouched((t) => ({ ...t, [key]: true }));

  // Live checks once a field has been left; server errors still win.
  const phone = (values.phone ?? "").trim();
  const phoneValid = !!phone && !!normalizePkMobile(phone);
  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(values.email.trim());
  const live = {
    phone: touched.phone && phone && !phoneValid ? "Enter a Pakistani mobile number, e.g. 0300 1234567" : undefined,
    email: touched.email && values.email.trim() && !emailValid ? "That doesn't look like an email address" : undefined,
  };

  const set = (key: keyof RegisterInput) => (value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => omit(e, key));
  };

  const submitDetails = () =>
    startTransition(async () => {
      setFormError(null);
      const result = await startRegistration(values);
      if (result.ok) {
        setSent(result.data);
      } else {
        setErrors(result.fieldErrors ?? {});
        setFormError({ message: result.error, code: result.code });
      }
    });

  if (sent) {
    return (
      <CodeStep
        sent={sent}
        title="Confirm your email"
        submitLabel="Verify and create restaurant"
        onSubmit={(code) => completeRegistration({ ...values, code })}
        onResend={() => startRegistration(values)}
        onBack={() => setSent(null)}
      />
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">Register your restaurant</h1>
      <p className="mt-2 text-sm text-muted">Set up your digital loyalty card in under a minute.</p>

      <form
        noValidate
        className="mt-6 grid gap-3.5"
        onSubmit={(e) => {
          e.preventDefault();
          submitDetails();
        }}
      >
        <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Restaurant name" htmlFor="restaurantName" error={errors.restaurantName}>
          <Input
            {...fieldAria("restaurantName", errors.restaurantName)}
            value={values.restaurantName}
            onChange={(e) => set("restaurantName")(e.target.value)}
            placeholder="e.g. Chai & Co."
            maxLength={80}
            autoComplete="organization"
            autoFocus
          />
        </Field>

        <Field label="City" htmlFor="city" error={errors.city}>
          <Select
            id="city"
            value={values.city}
            onValueChange={set("city")}
            options={CITY_OPTIONS}
            invalid={!!errors.city}
          />
        </Field>
        </div>

        <div className="grid gap-3.5 sm:grid-cols-2">
        <Field label="Your full name" htmlFor="fullName" error={errors.fullName}>
          <Input
            {...fieldAria("fullName", errors.fullName)}
            value={values.fullName}
            onChange={(e) => set("fullName")(e.target.value)}
            placeholder="e.g. Ayesha Khan"
            maxLength={120}
            autoComplete="name"
          />
        </Field>
        <Field label="Mobile number" htmlFor="phone" optional error={errors.phone ?? live.phone} success={phoneValid ? "Looks good" : undefined}>
          <NumericInput
            {...fieldAria("phone", errors.phone ?? live.phone)}
            kind="phone"
            maxLength={16}
            value={values.phone ?? ""}
            onValueChange={set("phone")}
            onBlur={blur("phone")}
            placeholder="0300 1234567"
          />
        </Field>
        </div>

        <Field label="Work email" htmlFor="email" error={errors.email ?? live.email} hint="We'll email you a code. No passwords.">
          <Input
            {...fieldAria("email", errors.email ?? live.email, true)}
            onBlur={blur("email")}
            type="email"
            value={values.email}
            onChange={(e) => set("email")(e.target.value)}
            placeholder="you@restaurant.pk"
            autoComplete="email"
          />
        </Field>



        {formError && !Object.keys(errors).length && (
          <Notice>
            {formError.message}{" "}
            {formError.code === "already_registered" && (
              <Link href="/login" className="font-medium underline underline-offset-2">
                Sign in
              </Link>
            )}
          </Notice>
        )}

        <Button type="submit" size="lg" loading={pending} className="mt-1">
          Continue
        </Button>
      </form>

      <p className="mt-5 text-center text-[13px] text-muted">
        Already registered?{" "}
        <Link href="/login" className="font-medium text-brand hover:underline">
          Sign in to your restaurant
        </Link>
      </p>
    </div>
  );
}
