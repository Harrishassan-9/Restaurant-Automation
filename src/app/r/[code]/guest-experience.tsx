"use client";

import { ArrowLeft, ArrowRight, Cake, Clock, CreditCard, Gift, QrCode, Receipt, Repeat, Ticket, UserPlus, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/logo";
import { StampCard } from "@/components/loyalty/stamp-card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Notice } from "@/components/ui/misc";
import { OtpInput } from "@/components/ui/otp-input";
import { PhoneInput } from "@/components/ui/phone-input";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney, formatRelativeDays } from "@/lib/format";
import type { GuestCard } from "@/lib/guest/card";
import type { GuestMenuCategory, GuestOrder, GuestVisit } from "@/lib/guest/ordering";
import { menuImageUrl } from "@/lib/menu-image";
import { formatPhone, normalizePhone } from "@/lib/phone";
import { cn, initials } from "@/lib/utils";
import { checkInAgain, placeOrder, refreshGuestCard, refreshOrders, refreshVisits, requestGuestCode, signInRegular, verifyGuest } from "./actions";
import { BirthdayCard, FeedbackCard, GuestOrders, ReferralCard } from "./guest-extras";
import { CartBar, GuestMenu, Stepper, type Cart } from "./guest-menu";
import { LANGS, STRINGS, tableName, type Lang, type Strings } from "./i18n";

const POLL_MS = 3000;
const ORDER_POLL_MS = 5000;
const LANG_COOKIE = "guest_lang";

type Step = { name: "intro" } | { name: "phone" } | { name: "code"; phone: string; codeLength: number; devCode?: string };
type Tab = "card" | "menu" | "orders";
type Entry = "welcome" | "new" | "regular";

interface Props {
  branchCode: string;
  initialCard: GuestCard;
  remembered: boolean;
  initialLang: Lang;
  menu: GuestMenuCategory[];
  table: { label: string; code: string } | null;
  initialOrders: GuestOrder[];
  initialVisits: GuestVisit[];
  refCode: string | null;
}

/**
 * The guest's side. Designed for anyone: big type, one action per screen,
 * icons on every step, English, Urdu or Roman Urdu. At a table it opens on
 * the menu; ordering is one sheet away.
 */
export function GuestExperience({ branchCode, initialCard, remembered: initialRemembered, initialLang, menu, table, initialOrders, initialVisits, refCode }: Props) {
  const [card, setCard] = useState(initialCard);
  const [remembered, setRemembered] = useState(initialRemembered);
  const [step, setStep] = useState<Step>({ name: "intro" });
  // Every scan starts on the welcome screen (new here, or a regular?), unless the guest is in the
  // middle of a sitting at this table: their own open orders here. Each table QR is its own sitting.
  // "Just show me the menu": the visit stays menu + orders, even after verifying to order.
  const [browseOnly, setBrowseOnly] = useState(false);
  const inSitting = !!table && initialOrders.length > 0;
  const [entry, setEntry] = useState<Entry | null>(() => (!inSitting && initialCard.program ? "welcome" : null));
  const [limitReached, setLimitReached] = useState(false);
  const [justStamped, setJustStamped] = useState<number | undefined>();
  const [lang, setLang] = useState<Lang>(initialLang);
  const [tab, setTab] = useState<Tab>(table ? "menu" : initialOrders.some(isOpen) ? "orders" : "card");
  const [orders, setOrders] = useState(initialOrders);
  const [visits, setVisits] = useState(initialVisits);
  const [cart, setCart] = useState<Cart>({});
  const [cartOpen, setCartOpen] = useState(false);
  const t = STRINGS[lang];

  // Remembered per phone in a cookie the server reads, so there is no flash of the wrong language.
  const chooseLang = (next: Lang) => {
    setLang(next);
    document.cookie = `${LANG_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  };
  const { restaurant, program, member } = card;
  const canOrder = !!table && restaurant.ordering_enabled;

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
        // The cashier just recorded a bill: show it under "My orders" too.
        void refreshVisits({ branch: branchCode }).then((res) => res.ok && setVisits(res.data));
      }
      setCard(next);
    },
    [t, branchCode],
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

  // Follow open orders until they're paid or cancelled.
  const hasOpen = orders.some(isOpen);
  useEffect(() => {
    if (!hasOpen) return;
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const res = await refreshOrders({ branch: branchCode, table: table?.code ?? null });
      if (!res.ok) return;
      // At a table the list only holds the open sitting: empty means staff closed or cancelled the
      // last order, so the sitting is done and the next guest action starts fresh from the welcome screen.
      if (table && res.data.length === 0) {
        setOrders([]);
        setCart({});
        setCartOpen(false);
        setBrowseOnly(false);
        toast.success(t.sittingDone);
        if (card.program) {
          setEntry("welcome");
          setStep({ name: "intro" });
        } else setTab("menu");
        return;
      }
      setOrders((prev) => {
        for (const o of res.data) {
          const before = prev.find((p) => p.id === o.id);
          if (before && before.status !== o.status && (o.status === "ready" || o.status === "closed")) toast.success(`#${o.number}: ${t.status[o.status]}`);
        }
        return res.data;
      });
      // Closing a bill can stamp the card: refresh it too.
      const c = await refreshGuestCard({ branch: branchCode });
      if (c.ok && c.data) applyCard(c.data);
    }, ORDER_POLL_MS);
    return () => clearInterval(id);
  }, [hasOpen, branchCode, table, card.program, t, applyCard]);

  const items = useMemo(() => menu.flatMap((c) => c.items), [menu]);
  const cartLines = Object.entries(cart)
    .map(([id, qty]) => ({ item: items.find((i) => i.id === id)!, qty }))
    .filter((l) => l.item);
  const cartCount = cartLines.reduce((n, l) => n + l.qty, 0);
  const cartTotal = cartLines.reduce((n, l) => n + l.qty * l.item.priceMinor, 0);

  const tabs: { id: Tab; label: string; icon: LucideIcon; badge?: number }[] = [
    ...(browseOnly ? [] : [{ id: "card" as const, label: t.tabCard, icon: Gift }]),
    ...(menu.length > 0 || table ? [{ id: "menu" as const, label: t.tabMenu, icon: UtensilsCrossed }] : []),
    ...(table || orders.length > 0 || visits.length > 0 ? [{ id: "orders" as const, label: t.tabOrders, icon: Receipt, badge: orders.filter(isOpen).length || undefined }] : []),
  ];

  return (
    <Shell card={card} t={t} lang={lang} onLang={chooseLang} table={table} minimal={entry === "welcome"} centered={!!entry} bottomPad={!entry && tab === "menu" && cartCount > 0}>
      {entry === "welcome" ? (
        <WelcomeGate
          card={card}
          t={t}
          table={table}
          rtl={lang === "ur"}
          hasMenu={menu.length > 0}
          onPick={(mode) => {
            // Both choices always confirm the number with a code, even on a remembered phone:
            // it's how we know this is a new guest registering, or the same regular as before.
            setEntry(mode);
            setStep({ name: "phone" });
          }}
          onMenu={() => {
            setBrowseOnly(true);
            setEntry(null);
            setTab("menu");
          }}
        />
      ) : entry ? (
        <JoinFlow
          card={card}
          t={t}
          step={step}
          setStep={setStep}
          branchCode={branchCode}
          remembered={false}
          refCode={refCode}
          mode={entry}
          onBack={() => {
            setEntry("welcome");
            setStep({ name: "intro" });
          }}
          onNewInstead={() => {
            setEntry("new");
            setStep({ name: "phone" });
          }}
          onJoined={(next, limit) => {
            if (limit) setLimitReached(true);
            lastVisitAt.current = next.member?.last_visit?.created_at ?? null;
            setRemembered(true);
            setCard(next);
            setEntry(null);
            // A regular's past bills show under "My orders" once they've confirmed their number.
            void refreshVisits({ branch: branchCode }).then((res) => res.ok && setVisits(res.data));
            // At a table the next thing they want is the menu; otherwise their card and code.
            setTab(table && menu.length > 0 ? "menu" : "card");
          }}
        />
      ) : (
        <>
      {/* Back to the welcome screen from "Just show me the menu", until an order here starts a sitting. */}
      {browseOnly && !(table && orders.length > 0) && (
        <button
          type="button"
          onClick={() => {
            setBrowseOnly(false);
            setEntry("welcome");
          }}
          className="inline-flex items-center gap-2 self-start py-1 text-base font-medium text-muted transition-colors hover:text-ink"
        >
          <ArrowLeft className={cn("size-5", lang === "ur" && "rotate-180")} /> {t.back}
        </button>
      )}
      {tabs.length > 1 && (
        <nav role="tablist" aria-label={card.restaurant.name} className="grid grid-flow-col gap-1 rounded-2xl border border-line bg-surface p-1">
          {tabs.map(({ id, label, icon: Icon, badge }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn(
                "relative flex h-12 items-center justify-center gap-1.5 rounded-xl text-[15px] font-semibold transition-colors",
                tab === id ? "bg-ink text-canvas" : "text-muted",
              )}
            >
              <Icon className="size-[18px]" /> {label}
              {badge ? <span className="absolute end-2 top-1.5 flex size-5 items-center justify-center rounded-full bg-accent text-[11px] text-white">{badge}</span> : null}
            </button>
          ))}
        </nav>
      )}

      {tab === "menu" ? (
        <GuestMenu
          menu={menu}
          t={t}
          cart={cart}
          onCart={setCart}
          canOrder={canOrder}
          notice={!table ? <Notice tone="brand" className="text-base">{t.orderOnlyAtTable}</Notice> : !restaurant.ordering_enabled ? <Notice tone="brand" className="text-base">{t.orderingOff}</Notice> : null}
        />
      ) : tab === "orders" ? (
        <GuestOrders orders={orders} visits={visits} t={t} branchCode={branchCode} />
      ) : !program ? (
        <Panel className="text-center">
          <p className="text-xl font-semibold">{t.comingSoon}</p>
          <p className="mt-2 text-base text-muted">{t.comingSoonBody}</p>
        </Panel>
      ) : (
        <>
          <StampCard
            restaurantName={restaurant.name}
            logoUrl={menuImageUrl(restaurant.logo_path)}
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
            <MemberView card={card} t={t} branchCode={branchCode} refCode={refCode} onCard={applyCard} onLimit={() => setLimitReached(true)} />
          ) : (
            <JoinFlow
              card={card}
              t={t}
              step={step}
              setStep={setStep}
              branchCode={branchCode}
              remembered={remembered}
              refCode={refCode}
              onJoined={(next, limit) => {
                if (limit) setLimitReached(true);
                lastVisitAt.current = next.member?.last_visit?.created_at ?? null;
                setRemembered(true);
                setCard(next);
                void refreshVisits({ branch: branchCode }).then((res) => res.ok && setVisits(res.data));
              }}
            />
          )}
        </>
      )}

        </>
      )}

      {!entry && tab === "menu" && canOrder && <CartBar count={cartCount} totalMinor={cartTotal} t={t} onOpen={() => setCartOpen(true)} />}

      <OrderSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        t={t}
        lines={cartLines}
        totalMinor={cartTotal}
        onQty={(id, q) =>
          setCart((c) => {
            const next = { ...c };
            if (q <= 0) delete next[id];
            else next[id] = Math.min(20, q);
            return next;
          })
        }
        card={card}
        branchCode={branchCode}
        table={table}
        remembered={remembered}
        refCode={refCode}
        onJoined={(next) => {
          lastVisitAt.current = next.member?.last_visit?.created_at ?? null;
          setRemembered(true);
          setCard(next);
        }}
        onPlaced={(nextOrders, number) => {
          setOrders(nextOrders);
          setCart({});
          setCartOpen(false);
          setTab("orders");
          toast.success(t.orderPlaced(number));
        }}
        onItemGone={() => setCartOpen(false)}
      />
    </Shell>
  );
}

const isOpen = (o: GuestOrder) => o.status !== "closed" && o.status !== "cancelled";

function Shell({
  card,
  t,
  lang,
  onLang,
  table,
  minimal,
  centered,
  bottomPad,
  children,
}: {
  card: GuestCard;
  t: Strings;
  lang: Lang;
  onLang: (l: Lang) => void;
  table: { label: string } | null;
  /** Welcome screen: its heading already names the restaurant and table. */
  minimal?: boolean;
  /** Welcome and sign-in steps: one card in the middle of the screen. */
  centered?: boolean;
  bottomPad: boolean;
  children: ReactNode;
}) {
  // Branches are often named "Daily Delhi · Islamabad": don't say the restaurant twice.
  const name = card.restaurant.name;
  const branch = card.branch.name.startsWith(name) ? card.branch.name.slice(name.length).replace(/^[\s·,-]+/, "") : card.branch.name;
  const where = [branch, table ? tableName(t, table.label) : ""].filter(Boolean).join(" · ");
  return (
    <div dir={lang === "ur" ? "rtl" : "ltr"} lang={lang === "roman" ? "ur-Latn" : lang} className={cn("mx-auto flex min-h-dvh max-w-md flex-col px-4 pt-0", bottomPad ? "pb-28" : "pb-8", lang === "ur" && "leading-loose")}>
      <header className={cn("sticky top-0 z-20 -mx-4 mb-4 flex items-center gap-3 px-4 py-2.5", minimal ? "justify-center bg-transparent pt-4" : "border-b border-line bg-canvas/95 backdrop-blur")}>
        <div className={cn("min-w-0 flex-1", minimal && "hidden")}>
          {minimal ? null : (
            <>
              <p className="truncate text-base font-semibold">{name}</p>
              {where && <p className="truncate text-sm text-muted">{where}</p>}
            </>
          )}
        </div>
        <div dir="ltr" role="group" aria-label="Language" className="flex shrink-0 rounded-full border border-line bg-surface p-0.5 text-[13px]">
          {LANGS.map((l) => (
            <button
              key={l.value}
              type="button"
              onClick={() => onLang(l.value)}
              aria-pressed={lang === l.value}
              className={cn("rounded-full px-2.5 py-1.5 font-medium transition-colors", lang === l.value ? "bg-ink text-canvas" : "text-muted")}
            >
              {l.label}
            </button>
          ))}
        </div>
      </header>

      <div className={cn("grid gap-4", (minimal || centered) && "flex-1", centered && !minimal && "content-center")}>{children}</div>

      <p className="mt-auto flex items-center justify-center gap-1.5 pt-10 text-sm text-subtle">
        {t.poweredBy} <LogoMark className="size-4" /> <span className="font-medium text-muted">Regulars</span>
      </p>
    </div>
  );
}

const PANEL = "rounded-2xl border border-line bg-surface p-5 shadow-card animate-fade-up";

function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn(PANEL, className)}>{children}</div>;
}

function BigButton(props: React.ComponentProps<typeof Button>) {
  return <Button size="lg" {...props} className={cn("h-14 w-full rounded-xl text-[17px]", props.className)} />;
}

// -----------------------------------------------------------------------------
// Order sheet: review, note, verify if needed, place.
// -----------------------------------------------------------------------------

function OrderSheet({
  open,
  onOpenChange,
  t,
  lines,
  totalMinor,
  onQty,
  card,
  branchCode,
  table,
  remembered,
  refCode,
  onJoined,
  onPlaced,
  onItemGone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  t: Strings;
  lines: { item: GuestMenuCategory["items"][number]; qty: number }[];
  totalMinor: number;
  onQty: (id: string, qty: number) => void;
  card: GuestCard;
  branchCode: string;
  table: { label: string; code: string } | null;
  remembered: boolean;
  refCode: string | null;
  onJoined: (c: GuestCard) => void;
  onPlaced: (orders: GuestOrder[], number: number) => void;
  onItemGone: () => void;
}) {
  const [note, setNote] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [step, setStep] = useState<Step>({ name: "phone" });
  const [pending, startTransition] = useTransition();

  const submit = () =>
    startTransition(async () => {
      if (!table) return;
      // A remembered guest who isn't a member yet joins first, so the bill can earn a stamp.
      if (!card.member && card.program && remembered) {
        const joined = await checkInAgain({ branch: branchCode, ref: refCode ?? undefined });
        if (joined.ok) onJoined(joined.data.card);
      }
      const res = await placeOrder({
        branch: branchCode,
        table: table.code,
        note: note || undefined,
        items: lines.map((l) => ({ id: l.item.id, qty: l.qty })),
      });
      if (res.ok) {
        setNote("");
        onPlaced(res.data.orders, res.data.number);
      } else if (res.code === "signed_out") {
        setVerifying(true);
      } else {
        toast.error(res.error);
        if (res.code === "item_unavailable") onItemGone();
      }
    });

  const needsVerify = !remembered || verifying;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={t.yourOrder}
        description={table ? tableName(t, table.label) : undefined}
        className="bottom-0 top-auto max-h-[92dvh] max-w-md translate-y-0 overflow-y-auto rounded-b-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-b-xl"
      >
        {needsVerify ? (
          <div className="grid gap-3">
            <p className="text-base text-muted">{t.verifyToOrder}</p>
            <JoinFlow
              card={card}
              t={t}
              step={step}
              setStep={setStep}
              branchCode={branchCode}
              remembered={false}
              refCode={refCode}
              compact
              onJoined={(next) => {
                onJoined(next);
                setVerifying(false);
              }}
            />
          </div>
        ) : (
          <div className="grid gap-4">
            <ul className="grid gap-3">
              {lines.map(({ item, qty }) => (
                <li key={item.id} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-medium">{item.name}</p>
                    <p className="text-sm tabular-nums text-muted" dir="ltr">
                      {formatMoney(item.priceMinor * qty)}
                    </p>
                  </div>
                  <Stepper qty={qty} onQty={(q) => onQty(item.id, q)} label={item.name} />
                </li>
              ))}
            </ul>
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder={t.notePlaceholder} className="text-base" />
            <p className="text-sm text-muted">{t.taxNote}</p>
            <BigButton loading={pending} disabled={lines.length === 0} onClick={submit}>
              {t.placeOrder(formatMoney(totalMinor))}
            </BigButton>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// Welcome: new here or a regular?
// -----------------------------------------------------------------------------

function WelcomeGate({
  card,
  t,
  table,
  rtl,
  hasMenu,
  onPick,
  onMenu,
}: {
  card: GuestCard;
  t: Strings;
  table: { label: string } | null;
  rtl: boolean;
  hasMenu: boolean;
  onPick: (mode: "new" | "regular") => void;
  onMenu: () => void;
}) {
  const program = card.program;
  const logo = menuImageUrl(card.restaurant.logo_path);
  const choices = [
    // Regulars first: most scans at a restaurant come from people who've been before.
    { mode: "regular" as const, icon: Repeat, title: t.imRegular, hint: t.imRegularHint },
    { mode: "new" as const, icon: UserPlus, title: t.imNew, hint: t.imNewHint },
  ];
  return (
    <div className="relative flex h-full flex-col items-center justify-center pb-6 text-center">
      {/* Soft brand glow behind the greeting */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-10 -z-10 mx-auto aspect-square max-w-80 rounded-full bg-brand/10 blur-3xl" />

      <div className="flex flex-col items-center animate-fade-up">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- storage URL, same as menu photos
          <img src={logo} alt={card.restaurant.name} className="size-20 rounded-[26px] border border-line bg-surface object-cover shadow-card" />
        ) : (
          <span className="flex size-20 items-center justify-center rounded-[26px] bg-brand text-[26px] font-semibold tracking-tight text-brand-ink shadow-card">
            {initials(card.restaurant.name)}
          </span>
        )}
        {table && (
          <p className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand">
            <span className="size-1.5 rounded-full bg-brand" /> {tableName(t, table.label)}
          </p>
        )}
        <h1 className={cn("max-w-xs text-balance text-[30px] font-semibold leading-[1.15] tracking-tight", table ? "mt-2" : "mt-6")}>{t.welcomeTo(card.restaurant.name)}</h1>
        {program && (
          <p className="mt-3 flex max-w-xs items-center justify-center gap-2 text-balance text-base text-muted">
            <Gift className="size-4 shrink-0 text-accent" /> {t.visitsForReward(program.visits_required)}
          </p>
        )}
      </div>

      <p className="mt-10 text-sm font-medium text-muted animate-fade-up [animation-delay:80ms]">{t.welcomeAsk}</p>
      <div className="mt-3 grid w-full gap-3 animate-fade-up [animation-delay:120ms]">
        {choices.map(({ mode, icon: Icon, title, hint }) => {
          const primary = mode === "regular";
          return (
            <button
              key={mode}
              type="button"
              onClick={() => onPick(mode)}
              className={cn(
                "flex min-h-[84px] w-full items-center gap-4 rounded-3xl px-5 text-start shadow-card transition-transform active:scale-[0.98]",
                primary ? "bg-brand text-brand-ink" : "border border-line bg-surface",
              )}
            >
              <span className={cn("flex size-12 shrink-0 items-center justify-center rounded-full", primary ? "bg-white/15" : "bg-brand-soft text-brand")}>
                <Icon className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[17px] font-semibold leading-tight">{title}</span>
                <span className={cn("mt-1 block text-sm leading-snug", primary ? "opacity-85" : "text-muted")}>{hint}</span>
              </span>
              <ArrowRight className={cn("size-5 shrink-0", primary ? "opacity-85" : "text-subtle", rtl && "rotate-180")} />
            </button>
          );
        })}
      </div>

      {hasMenu && (
        <button
          type="button"
          onClick={onMenu}
          className="mt-6 inline-flex items-center gap-1.5 py-2 text-base font-medium text-muted transition-colors hover:text-ink animate-fade-up [animation-delay:160ms]"
        >
          {t.justMenu} <ArrowRight className={cn("size-4", rtl && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
// -----------------------------------------------------------------------------
// Joining the card (phone → code)
// -----------------------------------------------------------------------------

function JoinFlow({
  card,
  t,
  step,
  setStep,
  branchCode,
  remembered,
  refCode,
  compact,
  mode,
  onBack,
  onNewInstead,
  onJoined,
}: {
  card: GuestCard;
  t: Strings;
  step: Step;
  setStep: (s: Step) => void;
  branchCode: string;
  remembered: boolean;
  refCode: string | null;
  compact?: boolean;
  /** Came from the welcome screen: new guests also give a name, regulars just sign in. */
  mode?: "new" | "regular";
  onBack?: () => void;
  /** "I'm a regular" with a number we don't know: switch to joining, keeping the number. */
  onNewInstead?: () => void;
  onJoined: (card: GuestCard, limitReached?: boolean) => void;
}) {
  const program = card.program;
  const [phone, setPhone] = useState("");
  const [unknown, setUnknown] = useState(false);
  const [name, setName] = useState("");
  const [optIn, setOptIn] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  // In the order sheet the form sits directly in the dialog; on the card it's a panel.
  const wrap = compact ? "" : PANEL;

  const send = () =>
    startTransition(async () => {
      setError(null);
      setUnknown(false);
      // Regulars: the number must be on the card; on their own phone they're in without a code.
      if (mode === "regular") {
        const res = await signInRegular({ branch: branchCode, phone });
        if (!res.ok) {
          if (res.code === "unknown_number") {
            setUnknown(true);
            setError(t.unknownNumber);
          } else setError(res.fieldErrors?.phone ? t.invalidNumber : res.error);
          return;
        }
        if (res.data.kind === "in") return onJoined(res.data.card);
        setCode("");
        setStep({ name: "code", phone: res.data.phone, codeLength: res.data.codeLength, devCode: res.data.devCode });
        return;
      }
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
      const result = await verifyGuest({ branch: branchCode, phone: step.phone, code: value, marketingOptIn: optIn, ref: refCode ?? undefined, name: mode === "new" ? name : undefined });
      if (result.ok) onJoined(result.data.card, result.data.limitReached);
      else {
        setError(result.error);
        setCode("");
      }
    });
  };

  const joinRemembered = () =>
    startTransition(async () => {
      const result = await checkInAgain({ branch: branchCode, ref: refCode ?? undefined });
      if (result.ok) onJoined(result.data.card, result.data.limitReached);
      else setStep({ name: "phone" });
    });

  if (step.name === "intro" && program) {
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

  // From the welcome screen the steps read centred like it; in the order sheet they stay compact.
  const centred = !!mode && !compact;

  if (step.name !== "code") {
    return (
      <div className={wrap}>
        <form
          noValidate
          className={cn("grid gap-4", centred && "text-center")}
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          {mode && (
            <div className={cn(centred && "mb-1")}>
              <p className="text-2xl font-semibold">{mode === "regular" ? t.welcomeBack : t.newTitle}</p>
              <p className="mt-1 text-base text-muted">{mode === "regular" ? t.signInHint : program ? t.visitsToReward(program.visits_required, program.reward_title) : t.joinHint}</p>
            </div>
          )}
          {mode === "new" && (
            <div className="grid gap-2">
              <label htmlFor="guest-name" className="text-lg font-semibold">
                {t.yourName} <span className="text-sm font-normal text-subtle">({t.optional})</span>
              </label>
              <input
                id="guest-name"
                autoComplete="given-name"
                placeholder={t.namePlaceholder}
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-14 rounded-xl border-2 border-line bg-surface px-4 text-lg outline-none transition-colors placeholder:text-subtle focus:border-brand"
              />
            </div>
          )}
          <label htmlFor={compact ? "sheet-phone" : "phone"} className="text-lg font-semibold">
            {t.yourNumber}
          </label>
          <PhoneInput
            id={compact ? "sheet-phone" : "phone"}
            size="lg"
            invalid={!!error}
            countryLabel={t.countryCode}
            value={phone}
            onValueChange={(v) => {
              setPhone(v);
              setError(null);
              setUnknown(false);
            }}
            maxLength={16}
            aria-describedby={error || !centred ? "phone-hint" : undefined}
            autoFocus={mode !== "new"}
          />
          {/* The heading above already says a code is coming; only repeat it in the order sheet. */}
          {(error || !centred) && (
            <p id="phone-hint" className={cn("text-sm", error ? "text-danger" : "text-muted")}>
              {error ?? t.numberHint}
            </p>
          )}
          {unknown && onNewInstead && (
            <button type="button" onClick={onNewInstead} className="mx-auto inline-flex items-center gap-1.5 text-base font-semibold text-brand">
              <UserPlus className="size-5" /> {t.joinAsNew}
            </button>
          )}
          {mode !== "regular" && (
            <Checkbox id={compact ? "sheet-optIn" : "optIn"} className={cn("[&_label]:text-sm", centred && "text-start")} checked={optIn} onCheckedChange={setOptIn}>
              {t.optIn(card.restaurant.name)}
            </Checkbox>
          )}
          <BigButton type="submit" loading={pending} disabled={!normalizePhone(phone)}>
            {mode === "regular" ? t.signInContinue : t.sendCode}
          </BigButton>
          {onBack && (
            <button type="button" onClick={onBack} className="w-full py-2 text-base text-muted hover:text-ink">
              {t.back}
            </button>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className={cn(wrap, centred && "text-center")}>
      <p className="text-lg font-semibold">{t.enterCode}</p>
      <p className="mt-1 text-base text-muted" dir="ltr">
        {t.sentTo(formatPhone(step.phone))}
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
    </div>
  );
}

// -----------------------------------------------------------------------------
// Member: rewards, check-in code, extras
// -----------------------------------------------------------------------------

const REWARD_ICON = { stamps: Gift, birthday: Cake, referral: UserPlus } as const;

function MemberView({
  card,
  t,
  branchCode,
  refCode,
  onCard,
  onLimit,
}: {
  card: GuestCard;
  t: Strings;
  branchCode: string;
  refCode: string | null;
  onCard: (c: GuestCard) => void;
  onLimit: () => void;
}) {
  const member = card.member!;
  const program = card.program!;
  const progress = member.progress;
  const [pending, startTransition] = useTransition();
  const visit = member.last_visit;
  const [openedAt] = useState(() => Date.now());
  const askFeedback = !!visit && !visit.has_feedback && openedAt - new Date(visit.created_at).getTime() < 3 * 86_400_000;

  const getCode = () =>
    startTransition(async () => {
      const result = await checkInAgain({ branch: branchCode, ref: refCode ?? undefined });
      if (result.ok) {
        if (result.data.limitReached) onLimit();
        onCard(result.data.card);
      } else if (result.code === "signed_out") window.location.reload();
      else toast.error(result.error);
    });

  return (
    <>
      {member.rewards.map((r) => {
        const Icon = REWARD_ICON[r.kind] ?? Gift;
        return (
          <div key={r.id} className="rounded-2xl border-2 border-dashed border-success/40 bg-success-soft p-5 animate-fade-up">
            <div className="flex items-center gap-3">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-success text-white">
                <Icon className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-lg font-semibold">{r.title}</p>
                <p className="text-sm text-muted">
                  {r.kind === "birthday" ? `${t.kindBirthday} · ` : r.kind === "referral" ? `${t.kindReferral} · ` : ""}
                  {t.rewardReady} · {t.expires} {formatDate(r.expires_at)}
                </p>
              </div>
            </div>
            <p className="mt-3 text-base font-medium">{t.rewardShow}</p>
          </div>
        );
      })}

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
          <p className="text-lg font-semibold">{progress && progress.remaining > 0 ? t.toGo(progress.remaining, program.reward_title) : t.newCard}</p>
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

      {askFeedback && <FeedbackCard card={card} t={t} branchCode={branchCode} />}
      {card.extras.birthday_enabled && !member.has_birthday && <BirthdayCard card={card} t={t} branchCode={branchCode} onCard={onCard} />}
      {card.extras.referral_enabled && <ReferralCard card={card} t={t} branchCode={branchCode} />}
    </>
  );
}
