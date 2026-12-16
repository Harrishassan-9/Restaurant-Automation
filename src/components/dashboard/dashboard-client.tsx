"use client";

import { ChevronRight, CircleCheck, Circle, Clock } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const subscribe = () => () => {};

/** Greets by the viewer's local time; the server renders a neutral line so hydration matches. */
export function Greeting({ name }: { name: string | null }) {
  const hour = useSyncExternalStore(
    subscribe,
    () => new Date().getHours(),
    () => null,
  );
  const part = hour === null ? null : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = name?.trim().split(/\s+/)[0];
  return (
    <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
      {part ?? "Welcome back"}
      {first ? `, ${first}` : ""}
    </h1>
  );
}

/** Tiny trend line for a stat card. Decorative: the numbers next to it carry the meaning. */
export function Sparkline({ values, color, emptyLabel }: { values: number[]; color: string; emptyLabel: string }) {
  const id = useId();
  const w = 120;
  const h = 40;
  if (values.length < 2 || values.every((v) => v === 0)) {
    return <span className="flex h-10 w-[120px] shrink-0 items-end justify-end pb-0.5 text-xs text-subtle">{emptyLabel}</span>;
  }
  // Scaled to the series' own range, so a running total shows its steps; a flat series sits mid-height.
  const min = Math.min(...values);
  const range = Math.max(...values) - min;
  const step = w / (values.length - 1);
  const pts = values.map((v, i) => [i * step, range === 0 ? h / 2 : h - 2 - ((v - min) / range) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const last = pts.at(-1)!;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0 overflow-visible">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={3} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
    </svg>
  );
}

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true });

/** Pakistan time, where every restaurant on the platform operates. Ticks once a minute. */
export function LocalTime() {
  const now = useSyncExternalStore(
    (onChange) => {
      const id = setInterval(onChange, 30_000);
      return () => clearInterval(id);
    },
    () => timeFmt.format(Math.floor(Date.now() / 60_000) * 60_000),
    () => null,
  );
  return (
    <div className="flex h-9 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[13px]">
      <Clock className="size-3.5 text-subtle" />
      <span className="font-medium">Pakistan</span>
      <span className="tabular-nums text-muted">{now ?? "PKT"}</span>
    </div>
  );
}

export interface SetupStripItem {
  label: string;
  done: boolean;
  hint: string;
}

/** Launch checklist for the platform itself, collapsed to a progress bar. */
export function SetupStrip({ items }: { items: SetupStripItem[] }) {
  const [open, setOpen] = useState(false);
  const done = items.filter((i) => i.done).length;
  if (done === items.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center gap-4 px-5 py-3.5 text-left"
      >
        <span className="text-sm font-semibold">Launch checklist</span>
        <span className="hidden h-1.5 w-44 overflow-hidden rounded-full bg-surface-2 sm:block">
          <span className="block h-full rounded-full bg-brand" style={{ width: `${(done / items.length) * 100}%` }} />
        </span>
        <span className="shrink-0 text-sm text-muted">
          {done} of {items.length} done
        </span>
        <ChevronRight className={cn("ml-auto size-4 text-subtle transition-transform", open && "rotate-90")} />
      </button>
      {open && (
        <ul className="grid gap-x-8 gap-y-2.5 border-t border-line px-5 py-4 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((i) => (
            <li key={i.label} className="flex items-start gap-2.5 text-sm">
              {i.done ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /> : <Circle className="mt-0.5 size-4 shrink-0 text-subtle" />}
              <span>
                <span className={i.done ? "text-muted line-through decoration-line-strong" : "font-medium"}>{i.label}</span>
                {!i.done && <span className="block text-[13px] text-muted">{i.hint}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
