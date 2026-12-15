"use client";

import { AlertTriangle, ArrowRight, CheckCircle2, Gift, PartyPopper, RotateCcw, UserRound } from "lucide-react";
import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { NumericInput } from "@/components/ui/numeric-input";
import { Badge, Card, Notice } from "@/components/ui/misc";
import { OtpInput } from "@/components/ui/otp-input";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney, pluralize } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { previewCheckIn, redeemReward, stampVisit, type CheckInPreview, type StampResult } from "./actions";

interface Props {
  slug: string;
  branchName: string;
  program: { rewardTitle: string; minSpendMinor: number } | null;
  canSetup: boolean;
}

export function StampTerminal({ slug, branchName, program, canSetup }: Props) {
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
      <Card className="mx-auto max-w-lg p-8 text-center">
        <p className="font-semibold">Your loyalty card isn&apos;t set up yet</p>
        <p className="mt-1 text-sm text-muted">Set the reward and rules first, then you can start stamping visits.</p>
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

  const billMinor = Math.round(Number(bill.replace(/,/g, "") || 0) * 100);
  const belowMin = bill !== "" && billMinor < program.minSpendMinor;

  return (
    <div className="mx-auto max-w-lg">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Stamp a visit</h1>
          <p className="mt-1 text-sm text-muted">{branchName}</p>
        </div>
        {(preview || result) && (
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw className="size-3.5" /> Next guest
          </Button>
        )}
      </div>

      {result ? (
        <ResultCard result={result} rewardTitle={program.rewardTitle} onNext={reset} />
      ) : (
        <Card className="overflow-hidden">
          <div className="p-5 sm:p-6">
            <p className="text-sm font-medium">Guest&apos;s check-in code</p>
            <p className="mt-0.5 text-[13px] text-muted">The 4 digits on the guest&apos;s phone.</p>
            <div className="mt-4 max-w-[260px]">
              <OtpInput
                length={4}
                value={code}
                onChange={(v) => {
                  setCode(v);
                  setError(null);
                  if (preview) setPreview(null);
                }}
                onComplete={lookup}
                invalid={!!error && !preview}
                disabled={pending && !preview}
                autoFocus
                label="Check-in code"
              />
            </div>
            {error && !preview && <Notice className="mt-4">{error}</Notice>}
          </div>

          {preview && (
            <div className="border-t border-line bg-canvas/60 p-5 animate-fade-up sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-muted">
                  <UserRound className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{preview.customer.display_name ?? formatPkMobile(preview.customer.phone_e164)}</p>
                  <p className="text-xs text-muted">
                    {preview.customer.first_visit ? "First visit" : `${pluralize(preview.customer.counted_visits, "stamped visit")}`}
                  </p>
                </div>
                {preview.progress && (
                  <Badge tone="brand">
                    {preview.progress.stamps}/{preview.progress.visits_required} stamps
                  </Badge>
                )}
              </div>

              {preview.rewards.length > 0 && (
                <div className="mt-4 grid gap-2">
                  {preview.rewards.map((r) => {
                    const done = redeemed.includes(r.id);
                    return (
                      <div key={r.id} className="flex items-center gap-3 rounded-lg border border-success/30 bg-success-soft px-3 py-2.5">
                        <Gift className="size-4 text-success" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">{r.title}</p>
                          <p className="text-xs text-muted">Expires {formatDate(r.expires_at)}</p>
                        </div>
                        <Button size="sm" variant={done ? "ghost" : "secondary"} disabled={done || pending} onClick={() => redeem(r.id)}>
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

              <form
                noValidate
                className="mt-5 grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  stamp();
                }}
              >
                <Field
                  label="Bill amount"
                  htmlFor="bill"
                  hint={
                    program.minSpendMinor > 0
                      ? `Before tax and service charge. Minimum for a stamp: ${formatMoney(program.minSpendMinor)}.`
                      : "Before tax and service charge."
                  }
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
                    className="text-lg font-semibold tabular-nums"
                  />
                </Field>
                {belowMin && (
                  <p className="flex items-center gap-1.5 text-[13px] text-warning">
                    <AlertTriangle className="size-3.5" /> Below the minimum, so the visit is recorded without a stamp.
                  </p>
                )}
                {error && <Notice>{error}</Notice>}
                <Button type="submit" size="lg" loading={pending} disabled={!bill}>
                  {belowMin ? "Record visit" : "Stamp visit"}
                </Button>
              </form>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function ResultCard({ result, rewardTitle, onNext }: { result: StampResult; rewardTitle: string; onNext: () => void }) {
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
    <Card className="p-8 text-center animate-fade-up">
      <div className={cn("mx-auto flex size-14 items-center justify-center rounded-full", content.tone)}>
        <Icon className="size-7" />
      </div>
      <p className="mt-4 text-xl font-semibold tracking-tight">{content.title}</p>
      <p className="mt-1 text-sm text-muted">{content.body}</p>
      {p && !result.reward_unlocked && (
        <div className="mx-auto mt-5 flex max-w-xs justify-center gap-1.5">
          {Array.from({ length: p.visits_required }, (_, i) => (
            <span key={i} className={cn("h-2 flex-1 rounded-full", i < p.stamps ? "bg-brand" : "bg-surface-2")} />
          ))}
        </div>
      )}
      <Button size="lg" className="mt-7 w-full" onClick={onNext} autoFocus>
        Next guest
      </Button>
    </Card>
  );
}
