"use client";

import { AlertTriangle, ArrowRight, Check, CheckCircle2, Delete, Gift, PartyPopper, RotateCcw, Smartphone } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { NumericInput } from "@/components/ui/numeric-input";
import { Badge, Card, Notice } from "@/components/ui/misc";
import { OtpInput } from "@/components/ui/otp-input";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney, pluralize } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { cn, initials } from "@/lib/utils";
import { previewCheckIn, redeemReward, stampVisit, type CheckInPreview, type StampResult } from "./actions";

interface Props {
  slug: string;
  program: { rewardTitle: string; minSpendMinor: number; visitsRequired: number } | null;
  canSetup: boolean;
}

const STEPS = ["Guest code", "Bill amount", "Done"] as const;

export function StampTerminal({ slug, program, canSetup }: Props) {
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<CheckInPreview | null>(null);
  const [bill, setBill] = useState("");
  const [result, setResult] = useState<StampResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [redeemed, setRedeemed] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const billRef = useRef<HTMLInputElement>(null);

  if (!program) {
    return (
      <Card className="flex flex-col items-center px-6 py-14 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Gift className="size-6" />
        </div>
        <p className="mt-4 font-semibold">Your loyalty card isn&apos;t set up yet</p>
        <p className="mt-1 max-w-sm text-sm text-muted">
          {canSetup ? "Set the reward and rules first, then you can start stamping visits." : "The owner sets up the loyalty card. Stamping starts once it's ready."}
        </p>
        {canSetup && (
          <Button asChild className="mt-5">
            <Link href={`/app/${slug}/setup`}>
              Set up loyalty card <ArrowRight className="size-4" />
            </Link>
          </Button>
        )}
      </Card>
    );
  }

  const step = result ? 2 : preview ? 1 : 0;

  const reset = () => {
    setCode("");
    setPreview(null);
    setBill("");
    setResult(null);
    setError(null);
    setRedeemed([]);
  };

  const lookup = (value: string) =>
    startTransition(async () => {
      setError(null);
      const res = await previewCheckIn(slug, value);
      if (res.ok) {
        setPreview(res.data);
        requestAnimationFrame(() => billRef.current?.focus());
      } else {
        setError(res.error);
        setCode("");
      }
    });

  const changeCode = (next: string) => {
    setCode(next);
    setError(null);
    if (next.length === 4) lookup(next);
  };

  const stamp = () =>
    startTransition(async () => {
      setError(null);
      const res = await stampVisit(slug, { code, billRupees: Number(bill.replace(/,/g, "")) });
      if (res.ok) setResult(res.data);
      else setError(res.error);
    });

  const redeem = (rewardId: string) =>
    startTransition(async () => {
      const res = await redeemReward(slug, rewardId);
      if (res.ok) {
        setRedeemed((r) => [...r, rewardId]);
        toast.success(`${res.data.title} redeemed`, { description: "Don't include it in the bill amount." });
      } else toast.error(res.error);
    });

  return (
    <Card className="overflow-hidden xl:flex xl:h-full xl:flex-col">
      {/* Step rail */}
      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5 sm:px-6">
        <ol className="flex min-w-0 flex-1 items-center gap-2 text-sm">
          {STEPS.map((label, i) => (
            <li key={label} className="flex items-center gap-2" aria-current={i === step ? "step" : undefined}>
              {i > 0 && <span className="hidden h-px w-6 bg-line-strong sm:block" aria-hidden="true" />}
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition-colors",
                  i < step ? "bg-brand text-white" : i === step ? "bg-brand-soft text-brand ring-1 ring-brand/40" : "bg-surface-2 text-subtle",
                )}
              >
                {i < step ? <Check className="size-3.5" /> : i + 1}
              </span>
              <span className={cn("hidden sm:inline", i === step ? "font-medium text-ink" : "text-muted")}>{label}</span>
            </li>
          ))}
        </ol>
        {step > 0 && (
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw className="size-3.5" /> Start over
          </Button>
        )}
      </div>

      {/* Fills the column on a laptop, content centred under the step rail */}
      <div className="xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:justify-center xl:overflow-y-auto">
      {result ? (
        <ResultView result={result} rewardTitle={program.rewardTitle} onNext={reset} />
      ) : preview ? (
        <div className="grid animate-fade-up gap-6 p-5 sm:p-6 lg:grid-cols-2 lg:gap-8">
          <GuestPanel
            preview={preview}
            rewardTitle={program.rewardTitle}
            redeemed={redeemed}
            pending={pending}
            onRedeem={redeem}
          />
          <BillForm
            billRef={billRef}
            bill={bill}
            setBill={setBill}
            minSpendMinor={program.minSpendMinor}
            error={error}
            pending={pending}
            onSubmit={stamp}
          />
        </div>
      ) : (
        <div className="grid items-center gap-8 p-5 sm:p-8 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10">
          <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
            <div className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
              <Smartphone className="size-6" />
            </div>
            <p className="mt-4 text-lg font-semibold tracking-tight">Enter the guest&apos;s code</p>
            <p className="mt-1 max-w-sm text-sm text-muted">
              The guest opens their card on their phone and taps &ldquo;Get my code&rdquo;. Codes work for 30 minutes.
            </p>
            <div className="mt-6 w-full max-w-[300px]">
              <OtpInput
                length={4}
                value={code}
                onChange={(v) => {
                  setCode(v);
                  setError(null);
                }}
                onComplete={lookup}
                invalid={!!error}
                disabled={pending}
                autoFocus
                label="Check-in code"
              />
            </div>
            {error && <Notice className="mt-4 w-full max-w-[300px] text-left">{error}</Notice>}
            <p className="mt-4 text-xs text-subtle" aria-live="polite">{pending ? "Looking up the code…" : "Type on the keyboard or tap the keys."}</p>
          </div>
          <Keypad code={code} disabled={pending} onChange={changeCode} />
        </div>
      )}
      </div>
    </Card>
  );
}

/** Big touch keys for tablets at the counter; the boxes above still take keyboard input. */
function Keypad({ code, disabled, onChange }: { code: string; disabled: boolean; onChange: (next: string) => void }) {
  const key = "flex h-14 items-center justify-center rounded-lg border border-line bg-surface text-xl font-semibold tabular-nums transition-[background-color,transform] hover:bg-surface-2 active:scale-[0.97] disabled:opacity-50";
  return (
    <div className="mx-auto grid w-full max-w-[300px] grid-cols-3 gap-2 lg:max-w-none" aria-label="Keypad">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} type="button" className={key} disabled={disabled || code.length >= 4} onClick={() => onChange(code + d)}>
          {d}
        </button>
      ))}
      <button type="button" className={cn(key, "text-sm font-medium text-muted")} disabled={disabled || !code} onClick={() => onChange("")}>
        Clear
      </button>
      <button type="button" className={key} disabled={disabled || code.length >= 4} onClick={() => onChange(code + "0")}>
        0
      </button>
      <button type="button" className={cn(key, "text-muted")} disabled={disabled || !code} onClick={() => onChange(code.slice(0, -1))} aria-label="Delete last digit">
        <Delete className="size-5" />
      </button>
    </div>
  );
}

function GuestPanel({
  preview,
  rewardTitle,
  redeemed,
  pending,
  onRedeem,
}: {
  preview: CheckInPreview;
  rewardTitle: string;
  redeemed: string[];
  pending: boolean;
  onRedeem: (id: string) => void;
}) {
  const { customer, progress } = preview;
  const name = customer.display_name ?? formatPkMobile(customer.phone_e164);
  const next = progress ? progress.stamps + 1 : 0;
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-brand-soft text-base font-semibold text-brand">
          {customer.display_name ? initials(customer.display_name) || "G" : "G"}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-semibold tracking-tight">{name}</p>
          <p className="text-[13px] text-muted">
            {customer.display_name && `${formatPkMobile(customer.phone_e164)} · `}
            {customer.first_visit ? "First visit" : pluralize(customer.counted_visits, "stamped visit")}
          </p>
        </div>
        {customer.first_visit && <Badge tone="brand">New</Badge>}
      </div>

      {progress && (
        <div className="mt-5 rounded-lg border border-line bg-canvas/60 p-4">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <p className="font-medium">
              {progress.stamps} of {progress.visits_required} stamps
            </p>
            <p className="text-[13px] text-muted">
              {next >= progress.visits_required ? `This stamp unlocks a ${rewardTitle.toLowerCase()}` : `${pluralize(progress.remaining, "stamp")} to go`}
            </p>
          </div>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {Array.from({ length: progress.visits_required }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-2.5 flex-1 rounded-full",
                  i < progress.stamps ? "bg-brand" : i === progress.stamps ? "bg-brand/30 animate-pulse" : "bg-surface-2",
                )}
              />
            ))}
          </div>
        </div>
      )}

      {preview.rewards.length > 0 && (
        <div className="mt-4 grid gap-2">
          <p className="text-[13px] font-medium text-muted">Ready to redeem</p>
          {preview.rewards.map((r) => {
            const done = redeemed.includes(r.id);
            return (
              <div key={r.id} className="flex items-center gap-3 rounded-lg border border-success/30 bg-success-soft px-3 py-2.5">
                <Gift className="size-4 text-success" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{r.title}</p>
                  <p className="text-xs text-muted">Expires {formatDate(r.expires_at)}</p>
                </div>
                <Button size="sm" variant={done ? "ghost" : "secondary"} disabled={done || pending} onClick={() => onRedeem(r.id)}>
                  {done ? (
                    <>
                      <CheckCircle2 className="size-3.5 text-success" /> Redeemed
                    </>
                  ) : (
                    "Redeem now"
                  )}
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function BillForm({
  billRef,
  bill,
  setBill,
  minSpendMinor,
  error,
  pending,
  onSubmit,
}: {
  billRef: RefObject<HTMLInputElement | null>;
  bill: string;
  setBill: (v: string) => void;
  minSpendMinor: number;
  error: string | null;
  pending: boolean;
  onSubmit: () => void;
}) {
  const billMinor = Math.round(Number(bill.replace(/,/g, "") || 0) * 100);
  const belowMin = bill !== "" && billMinor < minSpendMinor;
  return (
    <form
      noValidate
      className="grid content-start gap-4 lg:border-l lg:border-line lg:pl-8"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <Field
        label="Bill amount"
        htmlFor="bill"
        hint={minSpendMinor > 0 ? `Before tax and service charge. Minimum for a stamp: ${formatMoney(minSpendMinor)}.` : "Before tax and service charge."}
      >
        <NumericInput
          {...fieldAria("bill", undefined, true)}
          ref={billRef}
          kind="money"
          leading="Rs"
          placeholder="e.g. 2,450"
          maxLength={12}
          value={bill}
          onValueChange={setBill}
          className="h-14 text-2xl font-semibold tabular-nums"
        />
      </Field>
      {belowMin && (
        <p className="flex items-center gap-1.5 text-[13px] text-warning">
          <AlertTriangle className="size-3.5" /> Below the minimum, so the visit is recorded without a stamp.
        </p>
      )}
      {error && <Notice>{error}</Notice>}
      <Button type="submit" size="lg" className="h-14 text-base" loading={pending} disabled={!bill}>
        {belowMin ? "Record visit" : "Stamp visit"}
      </Button>
    </form>
  );
}

function ResultView({ result, rewardTitle, onNext }: { result: StampResult; rewardTitle: string; onNext: () => void }) {
  const p = result.progress;
  const content = result.reward_unlocked
    ? {
        icon: PartyPopper,
        tone: "bg-success-soft text-success",
        title: `${result.reward_unlocked.title} unlocked!`,
        body: "The guest's card is complete. They can redeem it on their next visit.",
      }
    : result.result === "counted"
      ? {
          icon: CheckCircle2,
          tone: "bg-success-soft text-success",
          title: "Stamp added",
          body: p ? `${pluralize(p.remaining, "visit")} to go for a ${rewardTitle.toLowerCase()}.` : "",
        }
      : result.result === "below_minimum_spend"
        ? { icon: AlertTriangle, tone: "bg-warning-soft text-warning", title: "Visit recorded, no stamp", body: "The bill was below the minimum spend." }
        : { icon: AlertTriangle, tone: "bg-warning-soft text-warning", title: "Already stamped today", body: "One stamp per guest per day. The visit is still recorded." };

  const Icon = content.icon;
  return (
    <div className="flex flex-col items-center px-5 py-10 text-center animate-fade-up sm:px-6 sm:py-12">
      <div className={cn("flex size-16 items-center justify-center rounded-full", content.tone)}>
        <Icon className="size-8" />
      </div>
      <p className="mt-4 text-2xl font-semibold tracking-tight">{content.title}</p>
      <p className="mt-1 text-sm text-muted">{content.body}</p>
      {p && !result.reward_unlocked && (
        <div className="mt-6 flex w-full max-w-xs gap-1.5" aria-hidden="true">
          {Array.from({ length: p.visits_required }, (_, i) => (
            <span key={i} className={cn("h-2.5 flex-1 rounded-full", i < p.stamps ? "bg-brand" : "bg-surface-2")} />
          ))}
        </div>
      )}
      <Button size="lg" className="mt-8 h-14 w-full max-w-xs text-base" onClick={onNext} autoFocus>
        Next guest <ArrowRight className="size-4" />
      </Button>
    </div>
  );
}
