"use client";

import { Cake, Check, ChefHat, Copy, CreditCard, FileText, Gift, HandPlatter, Receipt, Send, Stamp, Star, UserPlus } from "lucide-react";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney } from "@/lib/format";
import type { GuestCard } from "@/lib/guest/card";
import type { GuestOrder, GuestVisit } from "@/lib/guest/ordering";
import { cn } from "@/lib/utils";
import { saveBirthday, sendFeedback } from "./actions";
import { tableName, type Strings } from "./i18n";

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-line bg-surface p-5 shadow-card animate-fade-up", className)}>{children}</div>;
}

// -----------------------------------------------------------------------------
// Orders
// -----------------------------------------------------------------------------

/** Bills stamped on the card: at the counter, by the waiter, or a closed table order. */
function VisitHistory({ visits, t }: { visits: GuestVisit[]; t: Strings }) {
  return (
    <Panel className="p-0">
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-brand-soft text-brand">
          <Stamp className="size-5" />
        </span>
        <div>
          <p className="text-lg font-semibold">{t.yourVisits}</p>
          <p className="text-sm text-muted">{t.yourVisitsHint}</p>
        </div>
      </div>
      <ul className="divide-y divide-line">
        {visits.map((v) => {
          const status = v.reward_unlocked
            ? { icon: Gift, text: t.visitReward, tone: "text-accent" }
            : v.result === "counted"
              ? { icon: Check, text: t.visitStamped, tone: "text-success" }
              : { icon: Receipt, text: v.result === "below_minimum_spend" ? t.visitBelowMin : t.visitSameDay, tone: "text-muted" };
          const Icon = status.icon;
          return (
            <li key={v.id} className="px-5 py-3.5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-base font-medium" dir="ltr">
                  {formatDate(v.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </p>
                <p className="text-base font-semibold tabular-nums" dir="ltr">
                  {formatMoney(v.bill_amount_minor)}
                </p>
              </div>
              <div className="mt-1 flex items-center justify-between gap-3 text-sm">
                <span className={cn("inline-flex items-center gap-1.5 font-medium", status.tone)}>
                  <Icon className="size-4" /> {status.text}
                </span>
                <span className="shrink-0 whitespace-nowrap text-muted">{v.order_number ? t.orderNo(v.order_number) : t.atCounter}</span>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

const STEPS: GuestOrder["status"][] = ["placed", "accepted", "ready", "served"];
const STEP_ICON = { placed: Send, accepted: ChefHat, ready: HandPlatter, served: Check } as const;

export function GuestOrders({ orders, visits, t, branchCode }: { orders: GuestOrder[]; visits: GuestVisit[]; t: Strings; branchCode: string }) {
  if (orders.length === 0 && visits.length === 0) {
    return (
      <Panel className="text-center">
        <Receipt className="mx-auto size-8 text-subtle" />
        <p className="mt-3 text-base text-muted">{t.noOrders}</p>
      </Panel>
    );
  }
  return (
    <div className="grid gap-4">
      {orders.map((o) => {
        const stepIndex = o.status === "closed" ? STEPS.length : STEPS.indexOf(o.status);
        return (
          <Panel key={o.id}>
            <div className="flex items-center justify-between gap-3">
              <p className="text-lg font-semibold" dir="ltr">
                #{o.number}
                {o.table ? <span className="ms-2 text-sm font-medium text-muted">{tableName(t, o.table)}</span> : null}
              </p>
              <span
                className={cn(
                  "rounded-full px-3 py-1 text-sm font-semibold",
                  o.status === "cancelled" ? "bg-danger-soft text-danger" : o.status === "closed" ? "bg-success-soft text-success" : "bg-brand-soft text-brand",
                )}
              >
                {t.status[o.status]}
              </span>
            </div>

            {o.status !== "cancelled" && o.status !== "closed" && (
              <ol className="mt-4 grid grid-cols-4 gap-1" aria-label={t.status[o.status]}>
                {STEPS.map((s, i) => {
                  const Icon = STEP_ICON[s as keyof typeof STEP_ICON];
                  const done = i <= stepIndex;
                  return (
                    <li key={s} className="flex flex-col items-center gap-1.5 text-center">
                      <span className={cn("flex size-10 items-center justify-center rounded-full transition-colors", done ? "bg-brand text-brand-ink" : "bg-surface-2 text-subtle", i === stepIndex && "ring-4 ring-brand/20")}>
                        <Icon className="size-5" />
                      </span>
                      <span className={cn("text-[11px] leading-tight", done ? "font-medium text-ink" : "text-subtle")}>{t.status[s]}</span>
                    </li>
                  );
                })}
              </ol>
            )}

            <ul className="mt-4 grid gap-1.5 border-t border-line pt-3 text-base">
              {o.items.map((i, idx) => (
                <li key={idx} className="flex justify-between gap-3">
                  <span>
                    <span className="font-medium tabular-nums">{i.quantity}×</span> {i.name}
                  </span>
                  <span className="tabular-nums text-muted" dir="ltr">
                    {formatMoney(i.line_total_minor)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
              <span className="font-semibold">{t.orderTotal}</span>
              <span className="text-lg font-semibold tabular-nums" dir="ltr">
                {formatMoney(o.total_minor)}
              </span>
            </div>
            {o.status !== "closed" && o.status !== "cancelled" && (
              <>
                <p className="mt-1 text-sm text-muted">{t.taxNote}</p>
                {/* Not built yet (needs a licensed payment partner): shown so guests know it's coming, never clickable. */}
                <div aria-disabled="true" className="relative mt-5 flex h-14 cursor-not-allowed items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong bg-surface-2/60 text-[17px] font-semibold text-muted">
                  <span className="absolute -top-2.5 end-4 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white shadow-card">{t.liveSoon}</span>
                  <CreditCard className="size-5" /> {t.payHere}
                </div>
                <p className="mt-2 text-center text-sm text-subtle">{t.payHereHint}</p>
              </>
            )}
            {o.invoice_no && (
              <Button asChild variant="secondary" className="mt-4 h-12 w-full rounded-xl text-base">
                <a href={`/r/${branchCode}/invoice/${o.id}`} target="_blank" rel="noreferrer">
                  <FileText className="size-5" /> {t.invoice} {o.invoice_no}
                </a>
              </Button>
            )}
          </Panel>
        );
      })}
      {visits.length > 0 && <VisitHistory visits={visits} t={t} />}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Birthday
// -----------------------------------------------------------------------------

export function BirthdayCard({ card, t, branchCode, onCard }: { card: GuestCard; t: Strings; branchCode: string; onCard: (c: GuestCard) => void }) {
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [pending, startTransition] = useTransition();
  const daysIn = month ? new Date(2024, Number(month), 0).getDate() : 31;

  return (
    <Panel>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent">
          <Cake className="size-6" />
        </span>
        <div>
          <p className="text-lg font-semibold leading-snug">{t.birthdayTitle(card.extras.birthday_title ?? "")}</p>
          <p className="mt-1 text-sm text-muted">{t.birthdayBody}</p>
        </div>
      </div>
      <div dir="ltr" className="mt-4 grid grid-cols-[1fr_96px] gap-2">
        <Select
          value={month}
          onValueChange={(v) => {
            setMonth(v);
            if (Number(day) > new Date(2024, Number(v), 0).getDate()) setDay("");
          }}
          placeholder={t.month}
          options={t.months.map((m, i) => ({ value: String(i + 1), label: m }))}
          className="h-12 text-base"
        />
        <Select value={day} onValueChange={setDay} placeholder={t.day} options={Array.from({ length: daysIn }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} className="h-12 text-base" />
      </div>
      <p className="mt-2 text-xs text-subtle">{t.birthdayLocked}</p>
      <Button
        size="lg"
        className="mt-3 h-12 w-full rounded-xl text-base"
        disabled={!month || !day}
        loading={pending}
        onClick={() =>
          startTransition(async () => {
            const res = await saveBirthday({ branch: branchCode, month: Number(month), day: Number(day) });
            if (res.ok) {
              toast.success(t.birthdaySaved);
              onCard(res.data.card);
            } else toast.error(res.error);
          })
        }
      >
        {t.saveBirthday}
      </Button>
    </Panel>
  );
}

// -----------------------------------------------------------------------------
// Referral
// -----------------------------------------------------------------------------

export function ReferralCard({ card, t, branchCode }: { card: GuestCard; t: Strings; branchCode: string }) {
  const member = card.member!;
  // Origin is only known in the browser; the server renders without it (no hydration mismatch).
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );
  const link = `${origin}/r/${branchCode}?ref=${member.referral_code}`;
  const message = t.referMessage(card.restaurant.name, link);
  return (
    <Panel>
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <UserPlus className="size-6" />
        </span>
        <div>
          <p className="text-lg font-semibold leading-snug">{t.referTitle(card.extras.referral_title ?? "")}</p>
          <p className="mt-1 text-sm text-muted">{t.referBody}</p>
          {member.referrals_qualified > 0 && <p className="mt-1.5 text-sm font-medium text-success">{t.referred(member.referrals_qualified)}</p>}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
        <Button asChild size="lg" className="h-12 rounded-xl text-base">
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
            <Send className="size-5" /> {t.shareWhatsApp}
          </a>
        </Button>
        <Button
          variant="secondary"
          size="lg"
          className="h-12 rounded-xl"
          aria-label={t.copyLink}
          onClick={async () => {
            await navigator.clipboard.writeText(link);
            toast.success(t.linkCopied);
          }}
        >
          <Copy className="size-5" />
        </Button>
      </div>
    </Panel>
  );
}

// -----------------------------------------------------------------------------
// Feedback (+ Google review prompt for happy guests)
// -----------------------------------------------------------------------------

export function FeedbackCard({ card, t, branchCode }: { card: GuestCard; t: Strings; branchCode: string }) {
  const visit = card.member!.last_visit!;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();
  const reviewUrl = card.branch.google_review_url;

  if (sent) {
    return (
      <Panel className="text-center">
        <p className="text-lg font-semibold">{t.thanks}</p>
        {rating >= 4 && reviewUrl && (
          <>
            <p className="mt-1 text-base text-muted">{t.reviewAsk}</p>
            <Button asChild size="lg" className="mt-4 h-12 w-full rounded-xl text-base">
              <a href={reviewUrl} target="_blank" rel="noreferrer">
                <Star className="size-5" /> {t.reviewButton}
              </a>
            </Button>
          </>
        )}
      </Panel>
    );
  }

  return (
    <Panel>
      <p className="text-lg font-semibold">{t.feedbackTitle}</p>
      <div dir="ltr" role="radiogroup" aria-label={t.feedbackTitle} className="mt-3 flex justify-between gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} / 5`}
            onClick={() => setRating(n)}
            className="flex size-12 items-center justify-center rounded-xl transition-transform active:scale-95"
          >
            <Star className={cn("size-8 transition-colors", n <= rating ? "fill-accent text-accent" : "text-line-strong")} />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="mt-3 grid gap-3 animate-fade-up">
          <Textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} placeholder={t.feedbackPlaceholder} className="text-base" />
          <Button
            size="lg"
            className="h-12 w-full rounded-xl text-base"
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await sendFeedback({ branch: branchCode, visitId: visit.id, rating, comment });
                if (res.ok) setSent(true);
                else toast.error(res.error);
              })
            }
          >
            {t.sendFeedback}
          </Button>
        </div>
      )}
    </Panel>
  );
}

export function ExtrasNotice({ children }: { children: React.ReactNode }) {
  return <Notice tone="brand" className="text-base">{children}</Notice>;
}
