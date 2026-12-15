"use client";

import {
  Banknote,
  BellRing,
  ChefHat,
  CircleCheck,
  Clock,
  CreditCard,
  FileText,
  HandPlatter,
  Lock,
  QrCode,
  Smartphone,
  Stamp,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, fieldAria } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney } from "@/lib/format";
import type { BoardOrder, PaymentMethod } from "@/lib/orders/queries";
import { formatPkMobile } from "@/lib/phone";
import { cn } from "@/lib/utils";
import { closeOrder, refreshBoard, setOrderStatus } from "./actions";

const POLL_MS = 5000;

interface Tax {
  taxed: boolean;
  cashBps: number;
  cardBps: number;
  serviceBps: number;
}

interface Props {
  slug: string;
  branchName: string;
  initial: BoardOrder[];
  canSetUp: boolean;
  isOwner: boolean;
  isPro: boolean;
  orderingEnabled: boolean;
  hasTables: boolean;
  tax: Tax;
}

const COLUMNS: { status: BoardOrder["status"]; title: string; icon: LucideIcon; next?: { status: "accepted" | "ready" | "served"; label: string } }[] = [
  { status: "placed", title: "New", icon: BellRing, next: { status: "accepted", label: "Accept" } },
  { status: "accepted", title: "In the kitchen", icon: ChefHat, next: { status: "ready", label: "Mark ready" } },
  { status: "ready", title: "Ready", icon: HandPlatter, next: { status: "served", label: "Served" } },
  { status: "served", title: "Served · to pay", icon: Banknote },
];

const METHODS: { value: PaymentMethod; label: string; icon: LucideIcon; card: boolean }[] = [
  { value: "cash", label: "Cash", icon: Banknote, card: false },
  { value: "card", label: "Card", icon: CreditCard, card: true },
  { value: "raast", label: "Raast", icon: QrCode, card: true },
  { value: "easypaisa", label: "Easypaisa", icon: Smartphone, card: true },
  { value: "jazzcash", label: "JazzCash", icon: Smartphone, card: true },
];

function minutesAgo(iso: string, now: number) {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  return m < 1 ? "just now" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** A short two-tone chime (Web Audio, no asset to load). */
function chime() {
  try {
    const ctx = new AudioContext();
    [880, 1320].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.3);
    });
    setTimeout(() => void ctx.close(), 1000);
  } catch {
    // Audio blocked until the user interacts with the page; the toast still shows.
  }
}

export function OrdersBoard({ slug, branchName, initial, canSetUp, isOwner, isPro, orderingEnabled, hasTables, tax }: Props) {
  const [orders, setOrders] = useState(initial);
  const [sound, setSound] = useState(true);
  const [paying, setPaying] = useState<BoardOrder | null>(null);
  const [cancelling, setCancelling] = useState<BoardOrder | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef(new Set(initial.map((o) => o.id)));
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  const apply = useCallback((next: BoardOrder[]) => {
    const fresh = next.filter((o) => o.status === "placed" && !seen.current.has(o.id));
    for (const o of next) seen.current.add(o.id);
    if (fresh.length) {
      if (soundRef.current) chime();
      toast.success(fresh.length === 1 ? `New order #${fresh[0]!.number}${fresh[0]!.table ? ` · Table ${fresh[0]!.table}` : ""}` : `${fresh.length} new orders`);
    }
    setOrders(next);
  }, []);

  useEffect(() => {
    const id = setInterval(async () => {
      setNow(Date.now());
      if (document.visibilityState !== "visible") return;
      const res = await refreshBoard(slug);
      if (res.ok) apply(res.data);
    }, POLL_MS);
    return () => clearInterval(id);
  }, [slug, apply]);

  const refresh = async () => {
    const res = await refreshBoard(slug);
    if (res.ok) apply(res.data);
  };

  const open = orders.filter((o) => !["closed", "cancelled"].includes(o.status));
  const finished = orders.filter((o) => ["closed", "cancelled"].includes(o.status));
  const takings = finished.filter((o) => o.status === "closed").reduce((s, o) => s + o.totalMinor, 0);

  if (!isPro || !orderingEnabled || !hasTables) {
    return (
      <div className="grid gap-6 animate-fade-up">
        <PageHeader title="Orders" description="Guests order from the QR on their table. Orders land here, live." />
        <Card className="mx-auto grid w-full max-w-xl gap-4 p-8 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
            {isPro ? <UtensilsCrossed className="size-5" /> : <Lock className="size-5" />}
          </div>
          <p className="text-lg font-semibold">{!isPro ? "Table ordering comes with Pro" : "Set up table ordering"}</p>
          <ol className="mx-auto grid gap-2 text-left text-sm text-muted">
            <li className="flex items-center gap-2">
              {hasTables ? <CircleCheck className="size-4 text-success" /> : <span className="size-4 rounded-full border border-line-strong" />} Add your tables and print their QR codes
            </li>
            <li className="flex items-center gap-2">
              {orderingEnabled ? <CircleCheck className="size-4 text-success" /> : <span className="size-4 rounded-full border border-line-strong" />} Turn on table ordering in Settings
            </li>
            <li className="flex items-center gap-2">
              {isPro ? <CircleCheck className="size-4 text-success" /> : <span className="size-4 rounded-full border border-line-strong" />} Be live on Pro
            </li>
          </ol>
          {canSetUp && (
            <div className="flex flex-wrap justify-center gap-2">
              {!hasTables && (
                <Button asChild>
                  <Link href={`/app/${slug}/tables`}>Add tables</Link>
                </Button>
              )}
              {isOwner && !orderingEnabled && (
                <Button asChild variant={hasTables ? "primary" : "secondary"}>
                  <Link href={`/app/${slug}/settings`}>Open settings</Link>
                </Button>
              )}
              {isOwner && !isPro && (
                <Button asChild variant="secondary">
                  <Link href={`/app/${slug}/billing`}>Go live</Link>
                </Button>
              )}
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Orders"
        description={`${branchName} · updates every few seconds`}
        actions={
          <Button variant="ghost" size="sm" onClick={() => setSound((s) => !s)} aria-pressed={sound}>
            {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />} {sound ? "Sound on" : "Sound off"}
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const list = open.filter((o) => o.status === col.status).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
          const Icon = col.icon;
          return (
            <section key={col.status} aria-label={col.title} className="flex min-h-64 flex-col rounded-xl border border-line bg-surface-2/50">
              <header className="flex items-center gap-2 px-4 py-3">
                <Icon className="size-4 text-brand" />
                <h2 className="text-sm font-semibold">{col.title}</h2>
                <span className="ml-auto rounded-full bg-surface px-2 text-xs font-medium tabular-nums text-muted">{list.length}</span>
              </header>
              <div className="grid content-start gap-3 px-3 pb-3">
                {list.length === 0 && <p className="px-1 py-6 text-center text-[13px] text-subtle">Nothing here</p>}
                {list.map((o) => (
                  <OrderCard key={o.id} order={o} now={now} slug={slug} next={col.next} onPay={() => setPaying(o)} onCancel={() => setCancelling(o)} onChanged={refresh} />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <p className="font-semibold">Finished today</p>
          <p className="text-[13px] text-muted">
            Takings <span className="font-semibold tabular-nums text-ink">{formatMoney(takings)}</span>
          </p>
        </div>
        {finished.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-muted">Closed bills and their invoices appear here.</p>
        ) : (
          <ul className="divide-y divide-line">
            {finished.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="w-14 font-semibold tabular-nums">#{o.number}</span>
                <span className="w-20 text-muted">{o.table ? `Table ${o.table}` : "—"}</span>
                <span className="min-w-0 flex-1 truncate text-muted">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</span>
                {o.status === "cancelled" ? (
                  <Badge tone="danger">Cancelled</Badge>
                ) : (
                  <>
                    <Badge className="capitalize">{o.paymentMethod}</Badge>
                    <span className="w-24 text-right font-medium tabular-nums">{formatMoney(o.totalMinor)}</span>
                    {o.invoiceNo && (
                      <Button asChild variant="ghost" size="sm">
                        <a href={`/app/${slug}/orders/${o.id}/invoice`} target="_blank" rel="noreferrer">
                          <FileText className="size-3.5" /> {o.invoiceNo}
                        </a>
                      </Button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <PayDialog key={paying?.id ?? "none"} slug={slug} order={paying} tax={tax} onClose={() => setPaying(null)} onDone={refresh} />
      <CancelDialog slug={slug} order={cancelling} onClose={() => setCancelling(null)} onDone={refresh} />
    </div>
  );
}

function OrderCard({
  order,
  now,
  slug,
  next,
  onPay,
  onCancel,
  onChanged,
}: {
  order: BoardOrder;
  now: number;
  slug: string;
  next?: { status: "accepted" | "ready" | "served"; label: string };
  onPay: () => void;
  onCancel: () => void;
  onChanged: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const late = now - new Date(order.statusChangedAt).getTime() > 15 * 60_000 && order.status !== "served";
  return (
    <article className={cn("rounded-lg border bg-surface p-3.5 shadow-card animate-fade-up", order.status === "placed" ? "border-brand/40" : "border-line")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-semibold">
            #{order.number}
            {order.table && <span className="rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-semibold text-brand">Table {order.table}</span>}
          </p>
          <p className={cn("mt-0.5 flex items-center gap-1 text-xs", late ? "font-medium text-warning" : "text-muted")}>
            <Clock className="size-3" /> {minutesAgo(order.createdAt, now)}
            {order.customer && ` · ${order.customer.name ?? formatPkMobile(order.customer.phone)}`}
          </p>
        </div>
        <button type="button" onClick={onCancel} aria-label={`Cancel order ${order.number}`} className="rounded-sm p-1 text-subtle transition-colors hover:bg-surface-2 hover:text-danger">
          <X className="size-4" />
        </button>
      </div>
      <ul className="mt-2.5 grid gap-1 text-sm">
        {order.items.map((i, idx) => (
          <li key={idx}>
            <span className="font-medium tabular-nums">{i.quantity}×</span> {i.name}
            {i.note && <span className="block pl-5 text-xs text-warning">{i.note}</span>}
          </li>
        ))}
      </ul>
      {order.note && <p className="mt-2 rounded-md bg-warning-soft px-2 py-1 text-xs text-warning">{order.note}</p>}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-3">
        <span className="text-sm font-semibold tabular-nums">{formatMoney(order.subtotalMinor)}</span>
        {next ? (
          <Button
            size="sm"
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                const res = await setOrderStatus(slug, { orderId: order.id, status: next.status });
                if (res.ok) onChanged();
                else toast.error(res.error);
              })
            }
          >
            {next.label}
          </Button>
        ) : (
          <Button size="sm" onClick={onPay}>
            <Banknote className="size-3.5" /> Take payment
          </Button>
        )}
      </div>
    </article>
  );
}

function PayDialog({ slug, order, tax, onClose, onDone }: { slug: string; order: BoardOrder | null; tax: Tax; onClose: () => void; onDone: () => void }) {
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [stamp, setStamp] = useState(true);
  const [result, setResult] = useState<{ invoiceNo: string; totalMinor: number; stamped: string | null } | null>(null);
  const [pending, startTransition] = useTransition();

  if (!order) return <Dialog open={false} />;
  // Preview only: the database recomputes every amount when the bill is closed.
  const service = Math.round((order.subtotalMinor * tax.serviceBps) / 10000);
  const rate = !tax.taxed ? 0 : METHODS.find((m) => m.value === method)!.card ? tax.cardBps : tax.cashBps;
  const taxMinor = Math.round(((order.subtotalMinor + service) * rate) / 10000);
  const total = order.subtotalMinor + service + taxMinor;

  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={result ? "Bill closed" : `Take payment · #${order.number}`} className="max-w-lg">
        {result ? (
          <div className="grid gap-4">
            <Notice tone="success">
              Invoice <span className="font-semibold">{result.invoiceNo}</span> · {formatMoney(result.totalMinor)}
              {result.stamped === "counted" ? " · stamp added to the guest's card" : ""}
            </Notice>
            <div className="flex flex-wrap justify-end gap-2">
              <Button asChild variant="secondary">
                <a href={`/app/${slug}/orders/${order.id}/invoice`} target="_blank" rel="noreferrer">
                  <FileText className="size-4" /> Invoice PDF
                </a>
              </Button>
              <DialogClose asChild>
                <Button>Done</Button>
              </DialogClose>
            </div>
          </div>
        ) : (
          <div className="grid gap-5">
            <fieldset>
              <legend className="mb-2 text-[13px] font-medium">Payment method</legend>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {METHODS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={method === value}
                    onClick={() => setMethod(value)}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-lg border p-2.5 text-xs font-medium transition-colors",
                      method === value ? "border-brand bg-brand-soft text-brand" : "border-line text-muted hover:border-line-strong hover:text-ink",
                    )}
                  >
                    <Icon className="size-5" /> {label}
                  </button>
                ))}
              </div>
            </fieldset>
            <dl className="grid gap-1.5 rounded-lg border border-line bg-canvas p-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted">Subtotal</dt>
                <dd className="tabular-nums">{formatMoney(order.subtotalMinor)}</dd>
              </div>
              {service > 0 && (
                <div className="flex justify-between">
                  <dt className="text-muted">Service charge</dt>
                  <dd className="tabular-nums">{formatMoney(service)}</dd>
                </div>
              )}
              {tax.taxed && (
                <div className="flex justify-between">
                  <dt className="text-muted">Sales tax {(rate / 100).toString()}%</dt>
                  <dd className="tabular-nums">{formatMoney(taxMinor)}</dd>
                </div>
              )}
              <div className="mt-1 flex justify-between border-t border-line pt-2 text-base font-semibold">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatMoney(total)}</dd>
              </div>
            </dl>
            {order.customer && (
              <Checkbox id="stamp" checked={stamp} onCheckedChange={setStamp}>
                <span className="inline-flex items-center gap-1.5">
                  <Stamp className="size-3.5 text-brand" /> Add this bill to {order.customer.name ?? formatPkMobile(order.customer.phone)}&apos;s loyalty card
                </span>
              </Checkbox>
            )}
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button variant="secondary">Cancel</Button>
              </DialogClose>
              <Button
                loading={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await closeOrder(slug, { orderId: order.id, method, stamp });
                    if (res.ok) {
                      setResult(res.data);
                      onDone();
                    } else toast.error(res.error);
                  })
                }
              >
                Close bill · {formatMoney(total)}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CancelDialog({ slug, order, onClose, onDone }: { slug: string; order: BoardOrder | null; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog
      open={!!order}
      onOpenChange={(o) => {
        if (!o) {
          onClose();
          setReason("");
          setError(null);
        }
      }}
    >
      {order && (
        <DialogContent title={`Cancel order #${order.number}?`} description={formatDate(order.createdAt, { hour: "numeric", minute: "2-digit" })}>
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              startTransition(async () => {
                const res = await setOrderStatus(slug, { orderId: order.id, status: "cancelled", reason });
                if (res.ok) {
                  toast.success(`Order #${order.number} cancelled`);
                  onDone();
                  onClose();
                  setReason("");
                } else setError(res.fieldErrors?.reason ?? res.error);
              });
            }}
          >
            <Field label="Reason" htmlFor="cancel-reason" error={error ?? undefined} hint="Saved in your audit log.">
              <Textarea
                {...fieldAria("cancel-reason", error ?? undefined, true)}
                autoFocus
                maxLength={200}
                placeholder="e.g. Guest left, item ran out"
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setError(null);
                }}
              />
            </Field>
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  Keep order
                </Button>
              </DialogClose>
              <Button type="submit" variant="danger" loading={pending} disabled={reason.trim().length < 3}>
                Cancel order
              </Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}
