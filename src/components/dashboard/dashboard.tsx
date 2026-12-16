import { CircleCheck, Gift, Info, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Tooltip } from "@/components/ui/tooltip";
import { formatDate, isoDaysAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Sparkline } from "./dashboard-client";

/*
 * Dashboard building blocks shared by the admin overview and the restaurant
 * overview. Pages using them must sit inside a TooltipProvider.
 */

const num = (n: number) => n.toLocaleString("en-US");

export interface PipelineRow {
  label: string;
  value: number;
  /** Shown on hover: what the number counts. */
  hint: string;
}

/** Headline number with a trend line and a hoverable breakdown. */
export function PipelineCard({
  icon: Icon,
  color,
  label,
  info,
  link,
  value,
  sub,
  spark,
  sparkEmpty,
  rows,
}: {
  icon: LucideIcon;
  color: string;
  label: string;
  info: string;
  link?: { href: string; label: string };
  value: string;
  sub: string;
  spark: number[];
  /** Shown instead of a flat line when every point is zero. */
  sparkEmpty: string;
  rows: PipelineRow[];
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <Card className="flex flex-col p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-md" style={{ background: color, color: "var(--surface)" }}>
            <Icon className="size-3.5" />
          </span>
          <p className="font-semibold">{label}</p>
          <Tooltip content={info} side="top">
            <Info className="size-3.5 text-subtle" aria-label={`About ${label}`} />
          </Tooltip>
        </div>
        {link && (
          <Link href={link.href} className="text-[13px] text-muted transition-colors hover:text-ink">
            {link.label}
          </Link>
        )}
      </div>

      <div className="mt-4 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[32px] font-semibold leading-none tracking-tight tabular-nums">{value}</p>
          <p className="mt-2 text-[13px] text-muted">{sub}</p>
        </div>
        <Sparkline values={spark} color={color} emptyLabel={sparkEmpty} />
      </div>

      <dl className="mt-4 grid gap-1 border-t border-line pt-3 text-[13px]">
        {rows.map((r) => (
          <Tooltip
            key={r.label}
            side="top"
            content={
              <span className="block max-w-56">
                <span className="font-medium">
                  {r.label}: {num(r.value)}
                </span>
                <span className="mt-0.5 block opacity-75">{r.hint}</span>
              </span>
            }
          >
            <div
              tabIndex={0}
              className="-mx-2 grid grid-cols-[minmax(0,8.5rem)_1fr_2.5rem] items-center gap-3 rounded-md px-2 py-1 outline-none transition-colors hover:bg-surface-2/60 focus-visible:bg-surface-2/60"
            >
              <dt className="truncate text-muted">{r.label}</dt>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${r.value > 0 ? Math.max(4, (r.value / max) * 100) : 0}%`, background: color }} />
              </div>
              <dd className="text-right font-medium tabular-nums">{num(r.value)}</dd>
            </div>
          </Tooltip>
        ))}
      </dl>
    </Card>
  );
}

export type TaskTone = "brand" | "warning" | "danger";

export interface DashboardTask {
  key: string;
  title: string;
  /** The restaurant, guest or sender the task is about. */
  subject: string;
  tag: { label: string; tone: TaskTone };
  href: string;
  cta: string;
}

const toneText: Record<TaskTone, string> = { brand: "text-brand", warning: "text-warning", danger: "text-danger" };

/** "Needs you": everything worth acting on, scrolling inside the card. */
export function TaskList({ tasks, info, allClear, className }: { tasks: DashboardTask[]; info: string; allClear: string; className?: string }) {
  return (
    <Card id="needs-you" className={cn("flex scroll-mt-20 flex-col", className)}>
      <div className="flex items-center gap-2 border-b border-line px-5 py-4">
        <p className="font-semibold">Needs you</p>
        <span className="tabular-nums text-muted">{tasks.length}</span>
        <Tooltip content={info} side="top">
          <Info className="size-3.5 text-subtle" aria-label="What shows up here" />
        </Tooltip>
      </div>
      {tasks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
          <CircleCheck className="size-8 text-success" />
          <p className="font-medium">All clear</p>
          <p className="max-w-xs text-sm text-muted">{allClear}</p>
        </div>
      ) : (
        <ul className="max-h-[260px] divide-y divide-line overflow-y-auto" tabIndex={0} aria-label="Tasks">
          {tasks.map((t) => (
            <li key={t.key} className="flex items-start gap-3 px-5 py-3.5">
              <span className="mt-0.5 size-[18px] shrink-0 rounded-full border-[1.5px] border-line-strong" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{t.title}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px]">
                  <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-line px-1.5 py-0.5">
                    <span className="flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-brand text-[10px] font-semibold text-brand-ink">
                      {t.subject.trim()[0]?.toUpperCase()}
                    </span>
                    <span className="truncate">{t.subject}</span>
                  </span>
                  <span className={cn("font-medium", toneText[t.tag.tone])}>{t.tag.label}</span>
                </div>
              </div>
              <Button asChild variant="secondary" size="sm">
                <Link href={t.href}>{t.cta}</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export interface ActivityItem {
  id: string;
  at: string;
  /** "Amna K." */
  who: string;
  /** "at Kahwa House" or "Stamped" */
  what?: string;
  amount: string;
  reward?: boolean;
  /** e.g. "Below minimum" for visits that didn't earn a stamp. */
  note?: string;
}

const dayLabel = (iso: string) => formatDate(iso, { weekday: "short", day: "numeric", month: "short" });

/** Newest first, grouped by day; scrolls inside its card so the page never grows with it. */
export function ActivityFeed({ items, empty, className }: { items: ActivityItem[]; empty: ReactNode; className?: string }) {
  if (items.length === 0) return <p className="flex flex-1 items-center justify-center px-6 py-12 text-center text-sm text-muted">{empty}</p>;
  const today = dayLabel(isoDaysAgo(0));
  const yesterday = dayLabel(isoDaysAgo(1));
  const groups: { day: string; items: ActivityItem[] }[] = [];
  for (const f of items) {
    const day = dayLabel(f.at);
    if (groups.at(-1)?.day === day) groups.at(-1)!.items.push(f);
    else groups.push({ day, items: [f] });
  }
  return (
    <div className={cn("max-h-[232px] overflow-y-auto px-5 pb-3", className)} tabIndex={0} aria-label="Latest activity">
      {groups.map((g) => (
        <section key={g.day}>
          <p className="sticky top-0 z-10 bg-surface pb-1.5 pt-3 text-xs font-medium text-subtle">{g.day === today ? "Today" : g.day === yesterday ? "Yesterday" : g.day}</p>
          <ol className="grid">
            {g.items.map((f) => (
              <li key={f.id} className="grid grid-cols-[48px_14px_minmax(0,1fr)_auto] items-center gap-2 py-1.5 text-sm">
                <span className="text-right text-[13px] tabular-nums text-muted">{formatDate(f.at, { hour: "numeric", minute: "2-digit" })}</span>
                <span className={cn("size-2 justify-self-center rounded-full", f.reward ? "bg-accent" : f.note ? "bg-line-strong" : "bg-brand")} aria-hidden="true" />
                <p className="truncate">
                  <span className="font-medium">{f.who}</span>
                  {f.what && <span className="text-muted"> {f.what}</span>}
                </p>
                <span className="flex items-center gap-3 text-[13px] text-muted">
                  {f.reward && (
                    <span className="inline-flex items-center gap-1 text-accent">
                      <Gift className="size-3.5" /> Reward
                    </span>
                  )}
                  {f.note && <span className="text-subtle">{f.note}</span>}
                  <span className="tabular-nums">{f.amount}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
