"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/*
 * Small, dependency-free SVG charts for dashboards.
 *
 * Conventions (shared by every chart here):
 *   - one y-axis, starting at zero; 3 recessive gridlines; values in text ink
 *   - series colors come from theme tokens (--brand, --accent) so dark mode
 *     uses its own validated steps; identity is never color-only (legend)
 *   - hover/focus shows a tooltip; a visually hidden table carries the data
 *     for screen readers
 */

export interface Series {
  key: string;
  label: string;
  /** CSS color, normally a theme token: "var(--brand)". */
  color: string;
}

export interface Datum {
  label: string;
  /** Short label for the x-axis; defaults to `label`. */
  short?: string;
  values: Record<string, number>;
}

interface ChartProps {
  data: Datum[];
  series: Series[];
  height?: number;
  format?: (n: number) => string;
  className?: string;
  /** Accessible name, e.g. "Visits per day, last 30 days". */
  title: string;
  /** Shown instead of a flat chart when every value is zero. */
  empty?: string;
}

const PAD = { top: 12, right: 8, bottom: 26, left: 44 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.floor(entry!.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Rounded "nice" maximum and 3 ticks (0, mid, max). */
function niceScale(max: number) {
  if (max <= 0) return { max: 4, ticks: [0, 2, 4] };
  const raw = max / 2;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  return { max: step * 2, ticks: [0, step, step * 2] };
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

/** Every n-th x label so they never collide. */
const labelEvery = (count: number, width: number) => Math.max(1, Math.ceil(count / Math.max(2, Math.floor(width / 56))));

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  // Flip to the left of the cursor near the right edge.
  const left = x > width - 170;
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute z-10 min-w-36 rounded-md border border-line bg-surface px-3 py-2 text-xs shadow-pop"
      style={{ top: Math.max(0, y - 8), left: left ? undefined : x + 12, right: left ? width - x + 12 : undefined }}
    >
      {children}
    </div>
  );
}

function Legend({ series }: { series: Series[] }) {
  if (series.length < 2) return null;
  return (
    <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted">
      {series.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

const isEmpty = (data: Datum[], series: Series[]) => data.every((d) => series.every((s) => !d.values[s.key]));

/** Replaces an all-zero chart, whose axis would read "0, 0, 0" and say nothing. */
function EmptyChart({ height, message }: { height: number; message: string }) {
  return (
    <div className="flex items-center justify-center rounded-md border border-dashed border-line px-6 text-center text-sm text-muted" style={{ height }}>
      {message}
    </div>
  );
}

function DataTable({ title, data, series, format }: { title: string; data: Datum[]; series: Series[]; format: (n: number) => string }) {
  // The wrapper is what hides it: a <table> ignores the 1px height of sr-only,
  // stretches to its full row height and makes the page scroll past its layout.
  return (
    <div className="sr-only">
      <table>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>Period</th>
            {series.map((s) => (
              <th key={s.key}>{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <td>{d.label}</td>
              {series.map((s) => (
                <td key={s.key}>{format(d.values[s.key] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function YAxis({ ticks, scaleY, width, format }: { ticks: number[]; scaleY: (v: number) => number; width: number; format: (n: number) => string }) {
  return (
    <g aria-hidden="true">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={width - PAD.right} y1={scaleY(t)} y2={scaleY(t)} stroke="var(--line)" strokeDasharray={t === 0 ? undefined : "3 3"} />
          <text x={PAD.left - 8} y={scaleY(t)} dy="0.32em" textAnchor="end" className="fill-subtle text-[11px] tabular-nums">
            {format(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

/**
 * Bars over time; with two series the bars stack (e.g. new vs returning).
 * Stacked segments are separated by a 2px surface gap.
 */
export function BarChart({ data, series, height = 220, format = (n) => compact.format(n), className, title, empty = "Nothing to show for this period yet." }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();

  const totals = data.map((d) => series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0));
  const { max, ticks } = niceScale(Math.max(...totals, 0));
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const band = data.length ? innerW / data.length : 0;
  const barW = Math.max(2, Math.min(28, band - Math.max(2, band * 0.28)));
  const scaleY = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const every = labelEvery(data.length, innerW);

  if (isEmpty(data, series)) return <EmptyChart height={height} message={empty} />;

  return (
    <figure className={cn("relative", className)} aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="sr-only">
        {title}
      </figcaption>
      <Legend series={series} />
      <div ref={ref} className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={title} className="block overflow-visible">
            <YAxis ticks={ticks} scaleY={scaleY} width={width} format={format} />
            {data.map((d, i) => {
              const cx = PAD.left + band * i + band / 2;
              let acc = 0;
              return (
                <g key={d.label} opacity={hover === null || hover === i ? 1 : 0.45} className="transition-opacity duration-150">
                  {series.map((s, si) => {
                    const v = d.values[s.key] ?? 0;
                    if (v <= 0) return null;
                    const y0 = scaleY(acc);
                    acc += v;
                    const y1 = scaleY(acc);
                    const top = si === series.length - 1 || series.slice(si + 1).every((n) => !(d.values[n.key] > 0));
                    const gap = acc - v > 0 ? 2 : 0; // surface gap between stacked fills
                    const h = Math.max(1, y0 - y1 - gap);
                    const r = top ? Math.min(4, barW / 2, h) : 0;
                    const x = cx - barW / 2;
                    const yTop = y0 - gap - h;
                    // Rounded top only, square at the baseline.
                    const path = `M${x},${yTop + h} V${yTop + r} Q${x},${yTop} ${x + r},${yTop} H${x + barW - r} Q${x + barW},${yTop} ${x + barW},${yTop + r} V${yTop + h} Z`;
                    return <path key={s.key} d={path} fill={s.color} />;
                  })}
                  {i % every === 0 && (
                    <text x={cx} y={height - 8} textAnchor="middle" className="fill-subtle text-[11px]" aria-hidden="true">
                      {d.short ?? d.label}
                    </text>
                  )}
                  {/* Hit target: the full column, wider than the mark. */}
                  <rect
                    x={PAD.left + band * i}
                    y={PAD.top}
                    width={band}
                    height={innerH}
                    fill="transparent"
                    onMouseEnter={() => setHover(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                    tabIndex={-1}
                  />
                </g>
              );
            })}
          </svg>
        )}
        {hover !== null && data[hover] && (
          <Tooltip x={PAD.left + band * hover + band / 2} y={scaleY(totals[hover]!)} width={width}>
            <p className="mb-1 font-medium text-ink">{data[hover]!.label}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center gap-2 text-muted">
                <span className="size-2 rounded-[2px]" style={{ background: s.color }} />
                <span className="flex-1">{s.label}</span>
                <span className="font-medium tabular-nums text-ink">{format(data[hover]!.values[s.key] ?? 0)}</span>
              </p>
            ))}
          </Tooltip>
        )}
      </div>
      <DataTable title={title} data={data} series={series} format={format} />
    </figure>
  );
}

/** A single trend line with a soft area fill and a crosshair tooltip. */
export function TrendChart({ data, series, height = 220, format = (n) => compact.format(n), className, title, empty = "Nothing to show for this period yet." }: ChartProps) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();
  const s = series[0]!;

  const values = data.map((d) => d.values[s.key] ?? 0);
  const { max, ticks } = niceScale(Math.max(...values, 0));
  const innerW = Math.max(0, width - PAD.left - PAD.right);
  const innerH = height - PAD.top - PAD.bottom;
  const step = data.length > 1 ? innerW / (data.length - 1) : 0;
  const x = (i: number) => PAD.left + step * i;
  const scaleY = (v: number) => PAD.top + innerH - (v / max) * innerH;
  const every = labelEvery(data.length, innerW);

  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i)},${scaleY(v)}`).join(" ");
  const area = `${line} L${x(values.length - 1)},${scaleY(0)} L${x(0)},${scaleY(0)} Z`;

  if (isEmpty(data, series)) return <EmptyChart height={height} message={empty} />;

  return (
    <figure className={cn("relative", className)} aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="sr-only">
        {title}
      </figcaption>
      <div
        ref={ref}
        className="relative"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          if (!step) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const i = Math.round((e.clientX - rect.left - PAD.left) / step);
          setHover(Math.min(data.length - 1, Math.max(0, i)));
        }}
      >
        {width > 0 && data.length > 0 && (
          <svg width={width} height={height} role="img" aria-label={title} className="block overflow-visible">
            <defs>
              <linearGradient id={`${id}-g`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.18" />
                <stop offset="100%" stopColor={s.color} stopOpacity="0" />
              </linearGradient>
            </defs>
            <YAxis ticks={ticks} scaleY={scaleY} width={width} format={format} />
            <path d={area} fill={`url(#${id}-g)`} />
            <path d={line} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {data.map((d, i) =>
              i % every === 0 ? (
                <text key={d.label} x={x(i)} y={height - 8} textAnchor="middle" className="fill-subtle text-[11px]" aria-hidden="true">
                  {d.short ?? d.label}
                </text>
              ) : null,
            )}
            {hover !== null && (
              <g aria-hidden="true">
                <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={scaleY(0)} stroke="var(--line-strong)" />
                <circle cx={x(hover)} cy={scaleY(values[hover]!)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
          </svg>
        )}
        {hover !== null && data[hover] && (
          <Tooltip x={x(hover)} y={scaleY(values[hover]!)} width={width}>
            <p className="mb-1 font-medium text-ink">{data[hover]!.label}</p>
            <p className="flex items-center gap-2 text-muted">
              <span className="h-0.5 w-3 rounded-full" style={{ background: s.color }} />
              <span className="flex-1">{s.label}</span>
              <span className="font-medium tabular-nums text-ink">{format(values[hover]!)}</span>
            </p>
          </Tooltip>
        )}
      </div>
      <DataTable title={title} data={data} series={series} format={format} />
    </figure>
  );
}

/** Proportion bar (e.g. how guests' visits are distributed), labelled, no legend needed. */
export function SplitBar({ parts, format = (n) => String(n) }: { parts: { label: string; value: number; color: string }[]; format?: (n: number) => string }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface-2">
        {parts.map((p) =>
          p.value > 0 ? <div key={p.label} title={`${p.label}: ${format(p.value)}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} /> : null,
        )}
      </div>
      <ul className="mt-3 grid gap-1.5 text-[13px]">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-2">
            <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} />
            <span className="flex-1 text-muted">{p.label}</span>
            <span className="font-medium tabular-nums">{format(p.value)}</span>
            <span className="w-10 text-right text-xs tabular-nums text-subtle">{Math.round((p.value / total) * 100)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
