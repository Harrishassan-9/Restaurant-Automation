"use client";

import { ArrowRight, Clock, CreditCard, Gift, LogOut, QrCode, Ticket } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { StampCard } from "@/components/loyalty/stamp-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Notice } from "@/components/ui/misc";
import { OtpInput } from "@/components/ui/otp-input";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney, formatRelativeDays } from "@/lib/format";
import type { GuestCard } from "@/lib/guest/card";
import { cn } from "@/lib/utils";
import { checkInAgain, guestSignOut, refreshGuestCard, requestGuestCode, verifyGuest } from "./actions";
import { STRINGS, type Lang, type Strings } from "./i18n";

const POLL_MS = 3000;
const LANG_COOKIE = "guest_lang";

type Step = { name: "intro" } | { name: "phone" } | { name: "code"; phone: string; codeLength: number; devCode?: string };

/**
 * The guest's side. Designed for anyone: big type, one action per screen,
 * icons on every step, English or Urdu.
 */
export function GuestExperience({ branchCode, initialCard, remembered, initialLang }: { branchCode: string; initialCard: GuestCard; remembered: boolean; initialLang: Lang }) {
  const [card, setCard] = useState(initialCard);
  const [step, setStep] = useState<Step>({ name: "intro" });
  const [limitReached, setLimitReached] = useState(false);
  const [justStamped, setJustStamped] = useState<number | undefined>();
  const [lang, setLang] = useState<Lang>(initialLang);
  const t = STRINGS[lang];

  // Remembered per phone in a cookie the server reads, so there is no flash of the wrong language.
  const chooseLang = (next: Lang) => {
    setLang(next);
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  };
  const { restaurant, program, member } = card;

  // Detect a visit recorded by the cashier and celebrate it.
  const lastVisitAt = useRef(member?.last_visit?.created_at ?? null);
  const applyCard = useCallback(
    (next: GuestCard) => {
      const visit = next.member?.last_visit;
      if (visit && visit.created_at !== lastVisitAt.current) {
        lastVisitAt.current = visit.created_at;
        if (visit.reward_id) toast.success(t.rewardUnlocked);
        else if (visit.result === "counted") {
          setJustStamped(Math.max(0, (next.member?.progress?.stamps ?? 1) - 1));
          toast.success(t.stampAdded);
        } else toast(t.visitNoStamp, { description: visit.result === "below_minimum_spend" ? t.belowMin : t.alreadyToday });
      }
      setCard(next);
    },
    [t],
  );

  const pending = member?.pending_check_in;
  useEffect(() => {
    if (!pending) return;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const result = await refreshGuestCard({ branch: branchCode });
      if (result.ok && result.data) applyCard(result.data);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [pending, branchCode, applyCard]);

  return (
    <Shell card={card} t={t} lang={lang} onLang={chooseLang}>
      {!program ? (
        <Panel className="text-center">
          <p className="text-xl font-semibold">{t.comingSoon}</p>
          <p className="mt-2 text-base text-muted">{t.comingSoonBody}</p>
        </Panel>
      ) : (
        <>
          <StampCard
            restaurantName={restaurant.name}
            brandColor={restaurant.brand_color}
            rewardTitle={program.reward_title}
            visitsRequired={program.visits_required}
            stamps={member?.progress?.stamps ?? 0}
            animateStamp={justStamped}
            className="animate-fade-up"
          />
          {limitReached ? (
            <Notice tone="warning" className="text-base">
              {t.notOpen(restaurant.name)}
            </Notice>
          ) : member ? (
            <MemberView card={card} t={t} branchCode={branchCode} onCard={applyCard} onLimit={() => setLimitReached(true)} />
          ) : (
            <JoinFlow
              card={card}
              t={t}
              step={step}
              setStep={setStep}
              branchCode={branchCode}
              remembered={remembered}
              onJoined={(next, limit) => {
                if (limit) setLimitReached(true);
                lastVisitAt.current = next.member?.last_visit?.created_at ?? null;
                setCard(next);
              }}
            />
          )}
        </>
      )}
    </Shell>
  );
}

function Shell({ card, t, lang, onLang, children }: { card: GuestCard; t: Strings; lang: Lang; onLang: (l: Lang) => void; children: ReactNode }) {
  return (
    <div dir={lang === "ur" ? "rtl" : "ltr"} lang={lang} className={cn("mx-auto flex min-h-dvh max-w-md flex-col px-4 pb-8 pt-5", lang === "ur" && "leading-loose")}>
      <header className="mb-5 flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">{card.restaurant.name}</p>
          <p className="truncate text-sm text-muted">{card.branch.name}</p>
        </div>
        <div dir="ltr" role="group" aria-label="Language" className="flex shrink-0 rounded-full border border-line bg-surface p-0.5 text-sm">
          {(["en", "ur"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => onLang(l)}
              aria-pressed={lang === l}
              className={cn("rounded-full px-3 py-1.5 font-medium transition-colors", lang === l ? "bg-ink text-canvas" : "text-muted")}
            >
              {l === "en" ? "EN" : "اردو"}
            </button>
          ))}
        </div>
      </header>

      <div className="grid gap-4">{children}</div>

      <div className="mt-auto flex items-center justify-between pt-10 text-sm text-subtle">
        <span className="flex items-center gap-1.5">
          {t.poweredBy} <LogoMark className="size-4" /> <span className="font-medium text-muted">Regulars</span>
        </span>
        {card.member && (
          <button
            type="button"
            onClick={async () => {
              await guestSignOut();
              window.location.reload();
            }}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:text-ink"
          >
            <LogOut className="size-4" /> {t.notYou}
          </button>
        )}
      </div>
    </div>
  );
}

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-2xl border border-line bg-surface p-5 shadow-card animate-fade-up", className)}>{children}</div>;
}

function BigButton(props: React.ComponentProps<typeof Button>) {
  return <Button size="lg" {...props} className={cn("h-14 w-full rounded-xl text-[17px]", props.className)} />;
}

function JoinFlow({
  card,
  t,
  step,
  setStep,
  branchCode,
  remembered,
  onJoined,
}: {
  card: GuestCard;
  t: Strings;
  step: Step;
  setStep: (s: Step) => void;
  branchCode: string;
  remembered: boolean;
  onJoined: (card: GuestCard, limitReached?: boolean) => void;
}) {
  const program = card.program!;
  const [phone, setPhone] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = () =>
    startTransition(async () => {
      setError(null);
      const result = await requestGuestCode({ branch: branchCode, phone });
      if (result.ok) {
        setCode("");
        setStep({ name: "code", ...result.data });
      } else setError(result.fieldErrors?.phone ? t.invalidNumber : result.error);
    });

  const verify = (value = code) => {
    if (step.name !== "code" || value.length !== step.codeLength) return;
    startTransition(async () => {
      setError(null);
      const result = await verifyGuest({ branch: branchCode, phone: step.phone, code: value, marketingOptIn: optIn });
      if (result.ok) onJoined(result.data.card, result.data.limitReached);
      else {
        setError(result.error);
        setCode("");
      }
    });
  };

  const joinRemembered = () =>
    startTransition(async () => {
      const result = await checkInAgain({ branch: branchCode });
      if (result.ok) onJoined(result.data.card, result.data.limitReached);
      else setStep({ name: "phone" });
    });

  if (step.name === "intro") {
    return (
      <Panel>
        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand">
            <Gift className="size-6" />
          </span>
          <p className="text-xl font-semibold leading-snug">{t.visitsToReward(program.visits_required, program.reward_title)}</p>
        </div>
        {program.min_spend_minor > 0 && <p className="mt-3 text-base text-muted">{t.stampOver(formatMoney(program.min_spend_minor))}</p>}

        <ol className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            { icon: QrCode, label: t.step1 },
            { icon: CreditCard, label: t.step2 },
            { icon: Gift, label: t.step3 },
          ].map(({ icon: Icon, label }) => (
            <li key={label} className="rounded-xl bg-canvas px-2 py-3">
              <Icon className="mx-auto size-6 text-brand" />
              <p className="mt-1.5 text-sm font-medium">{label}</p>
            </li>
          ))}
        </ol>

        <BigButton className="mt-5" loading={pending} onClick={remembered ? joinRemembered : () => setStep({ name: "phone" })}>
          {t.join} <ArrowRight className="size-5 rtl:rotate-180" />
        </BigButton>
        <p className="mt-3 text-center text-sm text-muted">{t.joinHint}</p>
      </Panel>
    );
  }

  if (step.name === "phone") {
    return (
      <Panel>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <label htmlFor="phone" className="text-lg font-semibold">
            {t.yourNumber}
          </label>
          <div dir="ltr" className={cn("flex h-14 items-center overflow-hidden rounded-xl border-2 bg-surface transition-colors focus-within:border-brand", error ? "border-danger" : "border-line")}>
            <span className="flex h-full items-center border-r border-line bg-canvas px-4 text-lg font-medium text-muted">+92</span>
            <input
              id="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              placeholder="300 1234567"
              value={phone}
              onChange={(e) => {
                const clean = e.target.value.replace(/[^\d\s]/g, "");
                if (clean !== e.target.value) toast.warning(t.digitsOnly, { id: "digits-only", duration: 1800 });
                setPhone(clean);
                setError(null);
              }}
              maxLength={13}
              aria-invalid={!!error || undefined}
              aria-describedby="phone-hint"
              className="h-full min-w-0 flex-1 bg-transparent px-4 text-xl tracking-wide outline-none placeholder:text-subtle"
              autoFocus
            />
          </div>
          <p id="phone-hint" className={cn("text-sm", error ? "text-danger" : "text-muted")}>
            {error ?? t.numberHint}
          </p>
          <Checkbox id="optIn" checked={optIn} onCheckedChange={setOptIn} className="[&_label]:text-sm">
            {t.optIn(card.restaurant.name)}
          </Checkbox>
          <BigButton type="submit" loading={pending} disabled={phone.replace(/\D/g, "").length < 10}>
            {t.sendCode}
          </BigButton>
        </form>
      </Panel>
    );
  }

  return (
    <Panel>
      <p className="text-lg font-semibold">{t.enterCode}</p>
      <p className="mt-1 text-base text-muted" dir="ltr">
        {t.sentTo(step.phone.replace(/^\+92/, "0"))}
      </p>
      {step.devCode && (
        <Notice tone="brand" className="mt-4 text-sm">
          {t.demoCode}{" "}
          <button
            type="button"
            className="font-mono text-base font-semibold tracking-widest underline decoration-dotted"
            onClick={() => {
              setCode(step.devCode!);
              verify(step.devCode);
            }}
          >
            {step.devCode}
          </button>
        </Notice>
      )}
      <div dir="ltr" className="mt-5">
        <OtpInput length={step.codeLength} value={code} onChange={setCode} onComplete={verify} invalid={!!error} disabled={pending} autoFocus />
      </div>
      {error && <Notice className="mt-4 text-sm">{error}</Notice>}
      <BigButton className="mt-5" loading={pending} disabled={code.length !== step.codeLength} onClick={() => verify()}>
        {t.getCard}
      </BigButton>
      <button type="button" onClick={() => setStep({ name: "phone" })} className="mt-3 w-full py-2 text-sm text-muted hover:text-ink">
        {t.otherNumber}
      </button>
    </Panel>
  );
}

function MemberView({
  card,
  t,
  branchCode,
  onCard,
  onLimit,
}: {
  card: GuestCard;
  t: Strings;
  branchCode: string;
  onCard: (c: GuestCard) => void;
  onLimit: () => void;
}) {
  const member = card.member!;
  const program = card.program!;
  const progress = member.progress;
  const [pending, startTransition] = useTransition();

  const getCode = () =>
    startTransition(async () => {
      const result = await checkInAgain({ branch: branchCode });
      if (result.ok) {
        if (result.data.limitReached) onLimit();
        onCard(result.data.card);
      } else if (result.code === "signed_out") window.location.reload();
      else toast.error(result.error);
    });

  return (
    <>
      {member.rewards.map((r) => (
        <div key={r.id} className="rounded-2xl border-2 border-dashed border-success/40 bg-success-soft p-5 animate-fade-up">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success text-white">
              <Gift className="size-6" />
            </span>
            <div className="min-w-0">
              <p className="text-lg font-semibold">{r.title}</p>
              <p className="text-sm text-muted">
                {t.rewardReady} · {t.expires} {formatDate(r.expires_at)}
              </p>
            </div>
          </div>
          <p className="mt-3 text-base font-medium">{t.rewardShow}</p>
        </div>
      ))}

      {member.pending_check_in ? (
        <Panel className="text-center">
          <p className="flex items-center justify-center gap-2 text-base font-medium text-muted">
            <Ticket className="size-5 text-brand" /> {t.showCashier}
          </p>
          <p dir="ltr" className="mt-4 font-mono text-6xl font-semibold tracking-[0.25em]" aria-live="polite">
            {member.pending_check_in.code}
          </p>
          <p className="mt-5 inline-flex items-center gap-2 text-sm text-muted">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-success" />
            </span>
            {t.waiting}
          </p>
        </Panel>
      ) : (
        <Panel>
          <p className="text-lg font-semibold">
            {progress && progress.remaining > 0 ? t.toGo(progress.remaining, program.reward_title) : t.newCard}
          </p>
          <p className="mt-1 text-base text-muted">{t.getCodeHint}</p>
          <BigButton className="mt-4" loading={pending} onClick={getCode}>
            <Ticket className="size-5" /> {t.getCode}
          </BigButton>
        </Panel>
      )}

      {progress?.oldest_stamp_expires_at && progress.stamps > 0 && (
        <p className="flex items-center justify-center gap-1.5 text-sm text-muted">
          <Clock className="size-4" />
          {t.oldestExpires(formatRelativeDays(progress.oldest_stamp_expires_at))}
        </p>
      )}
    </>
  );
}
