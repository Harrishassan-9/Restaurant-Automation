"use client";

import { CheckCircle2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Notice } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { omit } from "@/lib/utils";
import { sendContactMessage, type ContactInput } from "./actions";

const SUPPORT_TOPICS = [
  { value: "Stamping & rewards", label: "Stamping & rewards" },
  { value: "Guests can't join", label: "Guests can't join" },
  { value: "Billing & refunds", label: "Billing & refunds" },
  { value: "Account & team", label: "Account & team" },
  { value: "Something else", label: "Something else" },
];

export function ContactForm({ kind }: { kind: "sales" | "support" }) {
  const [values, setValues] = useState<ContactInput>({
    kind,
    name: "",
    email: "",
    phone: "",
    restaurant: "",
    topic: kind === "support" ? SUPPORT_TOPICS[0]!.value : "",
    message: "",
    website: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  const set = (key: keyof ContactInput) => (value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => omit(e, key));
  };

  if (sent) {
    return (
      <div className="flex flex-col items-center rounded-2xl border border-line bg-surface p-10 text-center animate-fade-up">
        <div className="flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="size-6" />
        </div>
        <p className="mt-4 text-lg font-semibold">Message sent</p>
        <p className="mt-1 max-w-sm text-sm text-muted">Thanks, {values.name.split(" ")[0]}. We&apos;ll reply to {values.email} within a couple of hours during support hours.</p>
      </div>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-4 rounded-2xl border border-line bg-surface p-6 shadow-card sm:p-8"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          setError(null);
          const result = await sendContactMessage(values);
          if (result.ok) setSent(true);
          else {
            setErrors(result.fieldErrors ?? {});
            setError(result.error);
          }
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="name" error={errors.name}>
          <Input {...fieldAria("name", errors.name)} value={values.name} onChange={(e) => set("name")(e.target.value)} placeholder="e.g. Ayesha Khan" maxLength={120} autoComplete="name" />
        </Field>
        <Field label="Email" htmlFor="email" error={errors.email}>
          <Input {...fieldAria("email", errors.email)} type="email" value={values.email} onChange={(e) => set("email")(e.target.value)} placeholder="you@restaurant.pk" autoComplete="email" />
        </Field>
        <Field label="Restaurant" htmlFor="restaurant" optional error={errors.restaurant}>
          <Input {...fieldAria("restaurant", errors.restaurant)} value={values.restaurant} onChange={(e) => set("restaurant")(e.target.value)} placeholder="e.g. Chai & Co., Lahore" maxLength={120} />
        </Field>
        <Field label="Mobile number" htmlFor="phone" optional error={errors.phone}>
          <NumericInput {...fieldAria("phone", errors.phone)} kind="phone" maxLength={16} placeholder="0300 1234567" value={values.phone ?? ""} onValueChange={set("phone")} />
        </Field>
      </div>
      {kind === "support" && (
        <Field label="Topic" htmlFor="topic">
          <Select id="topic" value={values.topic} onValueChange={set("topic")} options={SUPPORT_TOPICS} />
        </Field>
      )}
      <Field label={kind === "support" ? "What's going on?" : "How can we help?"} htmlFor="message" error={errors.message}>
        <Textarea
          {...fieldAria("message", errors.message)}
          rows={5}
          maxLength={4000}
          placeholder={kind === "support" ? "e.g. The stamp screen says the code expired, but the guest just generated it." : "e.g. We run 3 cafés in Lahore and want to try Regulars at one first."}
          value={values.message}
          onChange={(e) => set("message")(e.target.value)}
        />
      </Field>
      {/* Honeypot, hidden from people and screen readers */}
      <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" value={values.website} onChange={(e) => set("website")(e.target.value)} />
      {error && !Object.keys(errors).length && <Notice>{error}</Notice>}
      <Button type="submit" size="lg" loading={pending} className="sm:justify-self-start">
        Send message
      </Button>
    </form>
  );
}
