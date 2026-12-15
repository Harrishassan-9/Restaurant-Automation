"use client";

import { Minus, Plus, ShoppingBag, Star, UtensilsCrossed } from "lucide-react";
import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { formatMoney } from "@/lib/format";
import type { GuestMenuCategory, GuestMenuItem } from "@/lib/guest/ordering";
import { cn } from "@/lib/utils";
import type { Strings } from "./i18n";

export type Cart = Record<string, number>;

const TAG_LABEL: Record<string, string> = {
  bestseller: "Bestseller",
  new: "New",
  spicy: "Spicy",
  vegetarian: "Vegetarian",
  "contains-nuts": "Contains nuts",
  "sugar-free": "Sugar free",
};

/** The e-menu: category chips that scroll to their section, item cards, and (at a table) add-to-order steppers. */
export function GuestMenu({
  menu,
  t,
  cart,
  onCart,
  canOrder,
  notice,
}: {
  menu: GuestMenuCategory[];
  t: Strings;
  cart: Cart;
  onCart: (next: Cart) => void;
  canOrder: boolean;
  notice: ReactNode;
}) {
  const [active, setActive] = useState(menu[0]?.id ?? null);
  const sections = useRef(new Map<string, HTMLElement>());

  if (menu.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center animate-fade-up">
        <UtensilsCrossed className="mx-auto size-8 text-subtle" />
        <p className="mt-3 text-base text-muted">{t.menuEmpty}</p>
      </div>
    );
  }

  const setQty = (id: string, qty: number) => {
    const next = { ...cart };
    if (qty <= 0) delete next[id];
    else next[id] = Math.min(20, qty);
    onCart(next);
  };

  return (
    <div className="grid gap-4 animate-fade-up">
      {notice}
      <nav aria-label={t.tabMenu} className="sticky top-[57px] z-10 -mx-4 flex gap-2 overflow-x-auto border-b border-line bg-canvas/95 px-4 py-2.5 backdrop-blur">
        {menu.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => {
              setActive(c.id);
              sections.current.get(c.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            aria-current={active === c.id ? "true" : undefined}
            className={cn(
              "h-10 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
              active === c.id ? "border-ink bg-ink text-canvas" : "border-line bg-surface text-muted",
            )}
          >
            {c.name}
          </button>
        ))}
      </nav>

      {menu.map((c) => (
        <section
          key={c.id}
          ref={(el) => {
            if (el) sections.current.set(c.id, el);
          }}
          className="scroll-mt-32"
          aria-labelledby={`cat-${c.id}`}
        >
          <h2 id={`cat-${c.id}`} className="text-lg font-semibold">
            {c.name}
          </h2>
          {c.description && <p className="text-sm text-muted">{c.description}</p>}
          <ul className="mt-3 grid gap-3">
            {c.items.map((item) => (
              <MenuRow key={item.id} item={item} t={t} qty={cart[item.id] ?? 0} canOrder={canOrder} onQty={(q) => setQty(item.id, q)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MenuRow({ item, t, qty, canOrder, onQty }: { item: GuestMenuItem; t: Strings; qty: number; canOrder: boolean; onQty: (q: number) => void }) {
  return (
    <li className={cn("flex gap-3 rounded-2xl border border-line bg-surface p-3 shadow-card", !item.isAvailable && "opacity-60")}>
      <div className="min-w-0 flex-1 py-0.5">
        <p className="flex items-start gap-1.5 text-base font-semibold leading-snug">
          {item.isFeatured && <Star className="mt-0.5 size-4 shrink-0 fill-accent text-accent" aria-label={t.featured} />}
          {item.name}
        </p>
        {item.description && <p className="mt-1 line-clamp-2 text-sm text-muted">{item.description}</p>}
        {item.tags.length > 0 && (
          <p className="mt-1.5 flex flex-wrap gap-1">
            {item.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted">
                {TAG_LABEL[tag] ?? tag}
              </span>
            ))}
          </p>
        )}
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-base font-semibold tabular-nums" dir="ltr">
            {formatMoney(item.priceMinor)}
          </span>
          {!item.isAvailable ? (
            <span className="text-sm font-medium text-muted">{t.soldOut}</span>
          ) : canOrder ? (
            qty === 0 ? (
              <button
                type="button"
                onClick={() => onQty(1)}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-semibold text-brand-ink active:scale-[0.98]"
              >
                <Plus className="size-4" /> {t.add}
              </button>
            ) : (
              <Stepper qty={qty} onQty={onQty} label={item.name} />
            )
          ) : null}
        </div>
      </div>
      {item.imageUrl && (
        <div className="relative size-24 shrink-0 overflow-hidden rounded-xl bg-surface-2">
          <Image src={item.imageUrl} alt="" fill sizes="96px" className="object-cover" />
        </div>
      )}
    </li>
  );
}

export function Stepper({ qty, onQty, label }: { qty: number; onQty: (q: number) => void; label: string }) {
  return (
    <div dir="ltr" className="inline-flex h-11 items-center rounded-xl border border-line bg-surface">
      <button type="button" onClick={() => onQty(qty - 1)} aria-label={`Fewer ${label}`} className="flex size-11 items-center justify-center text-ink">
        <Minus className="size-4" />
      </button>
      <span className="w-6 text-center text-base font-semibold tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button type="button" onClick={() => onQty(qty + 1)} disabled={qty >= 20} aria-label={`More ${label}`} className="flex size-11 items-center justify-center text-ink disabled:opacity-40">
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Sticky bar that opens the order sheet. */
export function CartBar({ count, totalMinor, t, onOpen }: { count: number; totalMinor: number; t: Strings; onOpen: () => void }) {
  if (count === 0) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-3 backdrop-blur animate-fade-up">
      <button
        type="button"
        onClick={onOpen}
        className="mx-auto flex h-14 w-full max-w-md items-center justify-between gap-3 rounded-xl bg-brand px-5 text-[17px] font-semibold text-brand-ink shadow-pop active:scale-[0.99]"
      >
        <span className="flex items-center gap-2">
          <ShoppingBag className="size-5" /> {t.viewOrder(count)}
        </span>
        <span dir="ltr" className="tabular-nums">
          {formatMoney(totalMinor)}
        </span>
      </button>
    </div>
  );
}
