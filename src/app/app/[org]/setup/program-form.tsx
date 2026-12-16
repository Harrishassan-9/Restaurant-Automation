"use client";

import { DEFAULT_BRAND_COLOR } from "@/lib/brand-color";
import { ArrowRight, Check, ExternalLink, Minus, PartyPopper, Plus, Printer, ShieldCheck, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { StampCard } from "@/components/loyalty/stamp-card";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NumericInput } from "@/components/ui/numeric-input";
import { Card, Notice } from "@/components/ui/misc";
import { SaveButton } from "@/components/ui/save-button";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatMoney } from "@/lib/format";
import { cn, omit } from "@/lib/utils";
import { REWARD_SUGGESTIONS, VALIDITY_OPTIONS, WINDOW_OPTIONS, type ProgramInput } from "@/lib/validation/loyalty";
import { startCheckout } from "../billing/actions";
import { saveProgram } from "./actions";

type Values = Required<Omit<ProgramInput, "minSpendRupees">> & { minSpendRupees: string };

const DEFAULTS: Values = {
  // Empty so owners write their own reward; the suggestions are only shortcuts.
  rewardTitle: "",
  rewardDescription: "",
  visitsRequired: 5,
  windowDays: 60,
  minSpendRupees: "1000",
  rewardValidityDays: 30,
};

export interface ProgramFormProps {
  slug: string;
  restaurantName: string;
  logoUrl?: string | null;
  brandColor?: string;
  isLive: boolean;
  guestUrl: string;
  qrSvg: string;
  initial: ProgramInput | null;
  /**
   * Guided setup: render without the page title, card or submit button. The
   * wizard's own "Next step" button submits the form through `formId`.
   */
  embedded?: { formId: string; onSaved: () => void; onPending: (pending: boolean) => void };
}

export function ProgramForm({ slug, restaurantName, logoUrl, brandColor = DEFAULT_BRAND_COLOR, isLive, guestUrl, qrSvg, initial, embedded }: ProgramFormProps) {
  const isFirstSetup = !initial;
  const [values, setValues] = useState<Values>(
    initial ? { ...DEFAULTS, ...initial, rewardDescription: initial.rewardDescription ?? "", minSpendRupees: String(initial.minSpendRupees) } : DEFAULTS,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [launched, setLaunched] = useState(false);
  const [baseline, setBaseline] = useState(values);
  const [justSaved, setJustSaved] = useState(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(baseline);
  const [pending, startTransition] = useTransition();

  const set = <K extends keyof Values>(key: K, value: Values[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => omit(e, key));
    setJustSaved(false);
  };

  const minSpend = Number(values.minSpendRupees.replace(/,/g, "")) || 0;

  const submit = () =>
    startTransition(async () => {
      embedded?.onPending(true);
      const result = await saveProgram(slug, { ...values, minSpendRupees: Number(values.minSpendRupees.replace(/,/g, "")) });
      embedded?.onPending(false);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        if (!result.fieldErrors) toast.error(result.error);
        return;
      }
      if (embedded) {
        setBaseline(values);
        embedded.onSaved();
      } else if (isFirstSetup) setLaunched(true);
      else {
        setBaseline(values);
        setJustSaved(true);
        toast.success("Loyalty card updated", { description: "New visits follow the new rules. Earned rewards keep their terms." });
      }
    });

  if (launched) {
    return isLive ? (
      <Launched slug={slug} guestUrl={guestUrl} qrSvg={qrSvg} restaurantName={restaurantName} />
    ) : (
      <GoLive slug={slug} guestUrl={guestUrl} />
    );
  }

  const preview = (
    <StampCard
      restaurantName={restaurantName}
      logoUrl={logoUrl}
      brandColor={brandColor}
      rewardTitle={values.rewardTitle.trim() || "Your reward"}
      visitsRequired={values.visitsRequired}
      stamps={Math.min(2, values.visitsRequired - 1)}
      minSpendLabel={minSpend > 0 ? `Stamps on bills of ${formatMoney(minSpend * 100)} or more` : "Every visit earns a stamp"}
    />
  );

  return (
    <div className="animate-fade-up">
      {isFirstSetup && !embedded && (
        <ol className="mb-8 flex items-center gap-3 text-[13px]">
          <Step done label="Restaurant registered" />
          <span className="h-px w-8 bg-line" />
          <Step active label="Design your card" />
          <span className="h-px w-8 bg-line" />
          <Step label="Print your QR" />
        </ol>
      )}

      {/* Title spans the page so the form and the preview start on the same line. */}
      {!embedded && (
        <div className="mb-5">
          <h1 className="text-2xl font-semibold tracking-tight">{isFirstSetup ? "Design your loyalty card" : "Loyalty card"}</h1>
          <p className="mt-1 text-sm text-muted">
            {isFirstSetup ? "One simple rule your guests can't forget. You can change it anytime." : "Changes apply to new visits. Rewards already earned keep their original terms."}
          </p>
        </div>
      )}

      <div className={cn("grid gap-8", embedded ? "xl:grid-cols-[minmax(0,1fr)_300px]" : "gap-5 lg:grid-cols-[minmax(0,1fr)_380px]")}>
        <div>
          <Card className={cn(embedded ? "border-0 bg-transparent p-0 shadow-none" : "p-5 sm:p-6")}>
            <form
              id={embedded?.formId}
              noValidate
              className={cn("grid", embedded ? "gap-6" : "gap-5")}
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <Field label="Reward" htmlFor="rewardTitle" error={errors.rewardTitle} hint="Type anything on your menu guests already love, or tap a suggestion.">
                <Input
                  {...fieldAria("rewardTitle", errors.rewardTitle, true)}
                  value={values.rewardTitle}
                  onChange={(e) => set("rewardTitle", e.target.value)}
                  onBlur={() => {
                    if (values.rewardTitle.trim().length < 2) setErrors((er) => ({ ...er, rewardTitle: "Name the reward, e.g. Free brownie" }));
                  }}
                  placeholder="e.g. Free karak chai with any meal"
                  maxLength={60}
                />
              </Field>
              <div className="-mt-3 flex flex-wrap gap-2">
                {REWARD_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => set("rewardTitle", s)}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                      values.rewardTitle === s ? "border-brand bg-brand-soft text-brand" : "border-line text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <div className={cn("grid sm:grid-cols-2", embedded ? "gap-6" : "gap-x-6 gap-y-4")}>
                <Field label="Visits to earn it" htmlFor="visitsRequired" error={errors.visitsRequired}>
                  <Stepper
                    id="visitsRequired"
                    value={values.visitsRequired}
                    min={2}
                    max={12}
                    onChange={(v) => set("visitsRequired", v)}
                  />
                </Field>
                <Field
                  label="Minimum bill"
                  htmlFor="minSpendRupees"
                  error={errors.minSpendRupees}
                  hint="Bills below this don't earn a stamp."
                >
                  <NumericInput
                    {...fieldAria("minSpendRupees", errors.minSpendRupees, true)}
                    kind="integer"
                    leading="Rs"
                    placeholder="1000"
                    maxLength={7}
                    value={values.minSpendRupees}
                    onValueChange={(v) => set("minSpendRupees", v)}
                  />
                </Field>
                <Field label="Visits count for" htmlFor="windowDays" hint="Older visits drop off the card.">
                  <Select
                    id="windowDays"
                    value={String(values.windowDays)}
                    onValueChange={(v) => set("windowDays", Number(v))}
                    options={WINDOW_OPTIONS.map((d) => ({ value: String(d), label: `${d} days` }))}
                  />
                </Field>
                <Field label="Reward valid for" htmlFor="rewardValidityDays" hint="Guests get reminders before it expires.">
                  <Select
                    id="rewardValidityDays"
                    value={String(values.rewardValidityDays)}
                    onValueChange={(v) => set("rewardValidityDays", Number(v))}
                    options={VALIDITY_OPTIONS.map((d) => ({ value: String(d), label: `${d} days` }))}
                  />
                </Field>
              </div>

              {/* What guests read, with the save button beside it so the form fits one screen. */}
              <div className={cn("grid gap-4", !embedded && "sm:grid-cols-[minmax(0,1fr)_auto] sm:items-stretch")}>
                <Notice tone="brand" className={cn(!embedded && "flex items-center")}>
                  <p>
                    Guests see: <span className="font-medium">&ldquo;Visit {values.visitsRequired} times within {values.windowDays} days
                    {minSpend > 0 ? ` (bills over ${formatMoney(minSpend * 100)})` : ""} and get a {values.rewardTitle.toLowerCase() || "reward"}.&rdquo;</span>
                  </p>
                </Notice>
                {embedded ? null : isFirstSetup ? (
                  <Button type="submit" size="lg" loading={pending}>
                    Launch my loyalty card <ArrowRight className="size-4" />
                  </Button>
                ) : (
                  <SaveButton dirty={dirty} justSaved={justSaved} loading={pending} size="lg" />
                )}
              </div>
            </form>
          </Card>
        </div>

        {embedded ? (
          <div>
            <p className="mb-3 text-[13px] font-medium text-muted">Live preview</p>
            {preview}
            <p className="mt-3 text-center text-xs text-subtle">This is what guests see after scanning your QR.</p>
          </div>
        ) : (
          <Card className="flex flex-col overflow-hidden">
            <div className="border-b border-line px-5 py-4">
              <p className="font-semibold">Live preview</p>
              <p className="text-[13px] text-muted">What guests see after scanning your QR.</p>
            </div>
            <div className="flex flex-1 flex-col justify-center bg-surface-2/60 p-5">{preview}</div>
          </Card>
        )}
      </div>
    </div>
  );
}

function Step({ label, done, active }: { label: string; done?: boolean; active?: boolean }) {
  return (
    <li className={cn("flex items-center gap-2", active ? "font-medium text-ink" : "text-muted")}>
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-full border text-[11px]",
          done && "border-success bg-success text-white",
          active && "border-brand text-brand",
        )}
      >
        {done ? <Check className="size-3" /> : null}
      </span>
      <span className="hidden sm:inline">{label}</span>
    </li>
  );
}

function Stepper({ id, value, min, max, onChange }: { id: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div className="flex h-10 items-center rounded-md border border-line bg-surface">
      <button
        type="button"
        aria-label="Fewer visits"
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="flex h-full w-10 items-center justify-center text-muted transition-colors hover:text-ink disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      <output id={id} aria-live="polite" className="flex-1 text-center text-sm font-semibold tabular-nums">
        {value} visits
      </output>
      <button
        type="button"
        aria-label="More visits"
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="flex h-full w-10 items-center justify-center text-muted transition-colors hover:text-ink disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </div>
  );
}

function Launched({ slug, guestUrl, qrSvg, restaurantName }: { slug: string; guestUrl: string; qrSvg: string; restaurantName: string }) {
  return (
    <div className="mx-auto max-w-3xl animate-fade-up text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft text-success">
        <PartyPopper className="size-6" />
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Your loyalty card is live</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        Put this QR on every table and at the counter. Try it now: scan it with your phone and join as your first guest.
      </p>

      <Card className="mx-auto mt-8 grid max-w-2xl gap-6 p-6 text-left sm:grid-cols-[200px_1fr] sm:items-center">
        <div className="rounded-lg border border-line bg-white p-4 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <div>
          <p className="font-semibold">{restaurantName}</p>
          <p className="mt-1 break-all font-mono text-xs text-muted">{guestUrl}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild>
              <Link href={`/app/${slug}/qr`}>
                <Printer className="size-4" /> Print QR poster
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <a href={guestUrl} target="_blank" rel="noreferrer">
                <ExternalLink className="size-4" /> Open guest page
              </a>
            </Button>
          </div>
        </div>
      </Card>

      <Button asChild variant="ghost" className="mt-6">
        <Link href={`/app/${slug}/stamp`}>
          Next: stamp your first visit <ArrowRight className="size-4" />
        </Link>
      </Button>
    </div>
  );
}

/** First-time setup done but not subscribed: the paywall, right after the owner has seen their card. */
function GoLive({ slug, guestUrl }: { slug: string; guestUrl: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <div className="mx-auto max-w-xl animate-fade-up text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
        <Check className="size-6" />
      </div>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">Your card is ready</h1>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">
        Go live to let guests join from your QR. You&apos;ll get your print-ready poster straight after.
      </p>

      <Card className="mt-8 p-6 text-left">
        <div className="flex items-baseline justify-between gap-4">
          <p className="font-semibold">Regulars Pro</p>
          <p>
            <span className="text-3xl font-semibold tracking-tight">$199</span>
            <span className="text-sm text-muted"> / month</span>
          </p>
        </div>
        <ul className="mt-4 grid gap-2 text-sm text-muted">
          {["Unlimited guests, branches and staff", "Cashier stamping and reward redemption", "WhatsApp reminders and win-back messages"].map((f) => (
            <li key={f} className="flex gap-2">
              <Check className="mt-0.5 size-4 shrink-0 text-success" /> {f}
            </li>
          ))}
        </ul>
        <Button
          size="lg"
          className="mt-6 w-full"
          loading={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await startCheckout(slug);
              if (result && !result.ok) toast.error(result.error);
            })
          }
        >
          <Sparkles className="size-4" /> Go live
        </Button>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted">
          <ShieldCheck className="size-3.5 text-success" /> 7-day full refund · cancel anytime
        </p>
      </Card>

      <a href={guestUrl} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        Preview what guests see <ExternalLink className="size-3.5" />
      </a>
    </div>
  );
}