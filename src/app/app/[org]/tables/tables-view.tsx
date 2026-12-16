"use client";

import {
  CircleDot,
  ClipboardList,
  Copy,
  Download,
  ExternalLink,
  MoreHorizontal,
  Pencil,
  Plus,
  Power,
  Printer,
  QrCode,
  Receipt,
  Search,
  Trash2,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Card, Notice, PageHeader } from "@/components/ui/misc";
import { NumericInput } from "@/components/ui/numeric-input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { addTables, deleteTable, updateTable } from "./actions";

interface Table {
  id: string;
  label: string;
  isActive: boolean;
  url: string;
  /** Orders placed from this table that aren't closed or cancelled yet. */
  openOrders: number;
  openTotalMinor: number;
}

interface Props {
  slug: string;
  orderingEnabled: boolean;
  isOwner: boolean;
  branches: { id: string; name: string; tables: Table[] }[];
}

/** "7" → "Table 7"; named tables ("Family Hall") read as they are. */
const tableName = (label: string) => (/^\d+$/.test(label) ? `Table ${label}` : label);

const FILTERS = [
  { value: "all", label: "All" },
  { value: "busy", label: "Busy" },
  { value: "free", label: "Free" },
  { value: "off", label: "Turned off" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];
const matches = (t: Table, f: Filter) =>
  f === "all" || (f === "off" ? !t.isActive : f === "busy" ? t.isActive && t.openOrders > 0 : t.isActive && t.openOrders === 0);

export function TablesView({ slug, orderingEnabled, isOwner, branches }: Props) {
  const [adding, setAdding] = useState<string | null>(null);
  const [qr, setQr] = useState<Table | null>(null);
  const [editing, setEditing] = useState<Table | null>(null);
  const [deleting, setDeleting] = useState<Table | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const all = branches.flatMap((b) => b.tables);
  const busy = all.filter((t) => t.isActive && t.openOrders > 0);
  const stats: { label: string; value: string; sub: string; icon: LucideIcon }[] = [
    { label: "Tables", value: String(all.length), sub: `${all.filter((t) => t.isActive).length} taking orders`, icon: QrCode },
    { label: "Busy now", value: String(busy.length), sub: busy.length ? "with open orders" : "every table is free", icon: CircleDot },
    { label: "Open orders", value: String(busy.reduce((n, t) => n + t.openOrders, 0)), sub: "not closed yet", icon: ClipboardList },
    { label: "Open bills", value: formatMoney(busy.reduce((n, t) => n + t.openTotalMinor, 0)), sub: "waiting to be paid", icon: Receipt },
  ];
  const q = query.trim().toLowerCase();
  const multiBranch = branches.length > 1;

  return (
    <div className="grid gap-5 animate-fade-up">
      <PageHeader
        title="Tables & QR codes"
        description={
          orderingEnabled
            ? "Every table has its own QR. Guests scan it to see your menu, order and collect stamps; orders arrive tagged with the table."
            : "Every table has its own QR. Guests scan it to see your menu and loyalty card."
        }
        actions={
          <div className="flex gap-2">
            {all.length > 0 && (
              <Button asChild variant="secondary">
                <Link href={`/app/${slug}/tables/print`} target="_blank">
                  <Printer className="size-4" /> Print all QR codes
                </Link>
              </Button>
            )}
            {!multiBranch && branches[0] && (
              <Button onClick={() => setAdding(branches[0]!.id)}>
                <Plus className="size-4" /> Add tables
              </Button>
            )}
          </div>
        }
      />

      {!orderingEnabled && (
        <Notice tone="brand">
          Table QR codes already show your menu and loyalty card. To take orders from them,{" "}
          {isOwner ? (
            <Link href={`/app/${slug}/settings`} className="font-medium underline underline-offset-2">
              turn on table ordering in Settings
            </Link>
          ) : (
            "ask the owner to turn on table ordering"
          )}
          .
        </Notice>
      )}

      {all.length > 0 && (
        <Card className="grid grid-cols-2 gap-px overflow-hidden bg-line lg:grid-cols-4">
          {stats.map(({ label, value, sub, icon: Icon }) => (
            <div key={label} className="flex items-start gap-3 bg-surface p-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Icon className="size-4" />
              </span>
              <div className="min-w-0">
                <p className="text-[13px] text-muted">{label}</p>
                <p className="text-xl font-semibold tabular-nums tracking-tight">{value}</p>
                <p className="truncate text-xs text-subtle">{sub}</p>
              </div>
            </div>
          ))}
        </Card>
      )}

      {all.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <Input
              type="search"
              aria-label="Find a table"
              placeholder="Find a table, e.g. 7"
              maxLength={20}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leading={<Search className="size-4" />}
            />
          </div>
          <div role="group" aria-label="Filter tables" className="flex max-w-full shrink-0 gap-0.5 overflow-x-auto rounded-lg border border-line bg-surface-2/60 p-1">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-offset-[-2px]",
                  filter === f.value ? "bg-surface text-ink shadow-card" : "text-muted hover:bg-surface hover:text-ink",
                )}
              >
                {f.label}
                <span className="text-xs tabular-nums text-subtle">{all.filter((t) => matches(t, f.value)).length}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {branches.map((b) => {
        const shown = b.tables.filter((t) => matches(t, filter) && (!q || t.label.toLowerCase().includes(q) || tableName(t.label).toLowerCase().includes(q)));
        const filtered = filter !== "all" || !!q;
        return (
          <section key={b.id} className="grid gap-3" aria-label={b.name}>
            {multiBranch && (
              <div className="flex items-center justify-between gap-3">
                <p className="font-semibold">
                  {b.name} <span className="font-normal text-muted">· {b.tables.length === 1 ? "1 table" : `${b.tables.length} tables`}</span>
                </p>
                <div className="flex gap-2">
                  {b.tables.length > 0 && (
                    <Button asChild variant="ghost" size="sm">
                      <Link href={`/app/${slug}/tables/print?branch=${b.id}`} target="_blank">
                        <Printer className="size-3.5" /> Print
                      </Link>
                    </Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => setAdding(b.id)}>
                    <Plus className="size-3.5" /> Add tables
                  </Button>
                </div>
              </div>
            )}

            {b.tables.length === 0 ? (
              <Card className="flex flex-col items-center px-6 py-14 text-center">
                <div className="flex size-12 items-center justify-center rounded-full bg-brand-soft text-brand">
                  <UtensilsCrossed className="size-5" />
                </div>
                <p className="mt-4 font-semibold">No tables yet</p>
                <p className="mt-1 max-w-sm text-sm text-muted">Add your tables, e.g. 1 to 12, then print a QR for each. Guests scan it at the table.</p>
                <Button className="mt-5" onClick={() => setAdding(b.id)}>
                  <Plus className="size-4" /> Add tables
                </Button>
              </Card>
            ) : shown.length === 0 ? (
              <Card className="px-6 py-10 text-center text-sm text-muted">No tables match. Try another filter or name.</Card>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {shown.map((t) => (
                  <TableCard
                    key={t.id}
                    slug={slug}
                    table={t}
                    orderingEnabled={orderingEnabled}
                    onShowQr={() => setQr(t)}
                    onEdit={() => setEditing(t)}
                    onDelete={() => setDeleting(t)}
                  />
                ))}
                {!filtered && (
                  <li>
                    <button
                      type="button"
                      onClick={() => setAdding(b.id)}
                      className="flex size-full min-h-[132px] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong text-sm font-medium text-muted transition-colors hover:border-brand hover:bg-brand-soft/40 hover:text-brand"
                    >
                      <Plus className="size-5" /> Add tables
                    </button>
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}

      <AddDialog slug={slug} branchId={adding} onClose={() => setAdding(null)} />
      <QrDialog table={qr} onClose={() => setQr(null)} />
      <EditDialog slug={slug} table={editing} onClose={() => setEditing(null)} />
      <DeleteDialog slug={slug} table={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}

/** QR drawn in the browser; small and cached per URL while the page is open. */
const qrCache = new Map<string, string>();
function useQrSvg(url: string | null) {
  // Bumped when a QR finishes drawing; the cache holds the result.
  const [, setDrawn] = useState(0);
  useEffect(() => {
    if (!url || qrCache.has(url)) return;
    let alive = true;
    void QRCode.toString(url, { type: "svg", errorCorrectionLevel: "H", margin: 0 }).then((s) => {
      qrCache.set(url, s);
      if (alive) setDrawn((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [url]);
  return url ? (qrCache.get(url) ?? null) : null;
}

function TableCard({
  slug,
  table,
  orderingEnabled,
  onShowQr,
  onEdit,
  onDelete,
}: {
  slug: string;
  table: Table;
  orderingEnabled: boolean;
  onShowQr: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const svg = useQrSvg(table.url);
  const name = tableName(table.label);
  const isBusy = table.isActive && table.openOrders > 0;
  const status = !table.isActive
    ? { label: "Turned off", dot: "bg-line-strong", text: "text-muted" }
    : isBusy
      ? { label: "Busy", dot: "bg-accent", text: "text-accent" }
      : { label: "Free", dot: "bg-success", text: "text-success" };

  return (
    <li className={cn("group flex flex-col rounded-xl border border-line bg-surface shadow-card transition-shadow hover:shadow-pop", !table.isActive && "bg-surface/60")}>
      <div className="flex items-center gap-4 p-4">
        <button
          type="button"
          onClick={onShowQr}
          aria-label={`Show QR for ${name}`}
          className={cn("size-[72px] shrink-0 rounded-lg border border-line bg-white p-1.5 transition-transform hover:scale-105 [&_svg]:size-full", !table.isActive && "opacity-50")}
        >
          {svg ? <span className="block size-full" dangerouslySetInnerHTML={{ __html: svg }} /> : <span className="block size-full animate-pulse rounded bg-surface-2" />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="break-words text-[17px] font-semibold leading-snug tracking-tight">{name}</p>
          <p className={cn("mt-1 inline-flex items-center gap-1.5 text-[13px] font-medium", status.text)}>
            <span className={cn("size-2 rounded-full", status.dot, isBusy && "animate-pulse")} />
            {status.label}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Options for ${name}`}
            className="flex size-8 shrink-0 items-center justify-center self-start rounded-md text-subtle transition hover:bg-surface-2 hover:text-ink data-[state=open]:bg-surface-2"
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onSelect={onShowQr}>
              <QrCode /> Show QR
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={table.url} target="_blank" rel="noreferrer">
                <ExternalLink /> Open as guest
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onEdit}>
              <Power /> {table.isActive ? "Turn off" : "Turn on"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-danger" onSelect={onDelete}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[13px]">
        {isBusy ? (
          <Link href={`/app/${slug}/orders`} className="font-medium text-ink hover:underline">
            {table.openOrders === 1 ? "1 open order" : `${table.openOrders} open orders`} · {formatMoney(table.openTotalMinor)}
          </Link>
        ) : (
          <span className="text-muted">{!table.isActive ? "Shows the menu, no orders" : orderingEnabled ? "Ready for orders" : "Shows menu and card"}</span>
        )}
        <div className="flex shrink-0 items-center">
          <Tooltip content="Copy link" side="top">
            <button
              type="button"
              aria-label={`Copy link for ${name}`}
              onClick={async () => {
                await navigator.clipboard.writeText(table.url);
                toast.success("Link copied");
              }}
              className="flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <Copy className="size-3.5" />
            </button>
          </Tooltip>
          <Tooltip content="Download QR" side="top">
            <button
              type="button"
              aria-label={`Download QR for ${name}`}
              disabled={!svg}
              onClick={() => downloadSvg(svg!, table.label)}
              className="flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
            >
              <Download className="size-3.5" />
            </button>
          </Tooltip>
        </div>
      </div>
    </li>
  );
}

function downloadSvg(svg: string, label: string) {
  const href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  Object.assign(document.createElement("a"), { href, download: `table-${label}-qr.svg` }).click();
  URL.revokeObjectURL(href);
}

function DeleteDialog({ slug, table, onClose }: { slug: string; table: Table | null; onClose: () => void }) {
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={!!table} onOpenChange={(o) => !o && onClose()}>
      {table && (
        <DialogContent title={`Delete ${tableName(table.label)}?`} description="Its printed QR stops working. Past orders keep their history.">
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                Keep it
              </Button>
            </DialogClose>
            <Button
              variant="danger"
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await deleteTable(slug, table.id);
                  if (res.ok) {
                    toast.success(`${tableName(table.label)} deleted`);
                    onClose();
                  } else toast.error(res.error);
                })
              }
            >
              Delete table
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function AddDialog({ slug, branchId, onClose }: { slug: string; branchId: string | null; onClose: () => void }) {
  const [mode, setMode] = useState<"range" | "single">("range");
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("10");
  const [label, setLabel] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const count = Number(to) - Number(from) + 1;
  const rangeError = mode === "range" && from && to && (count < 1 || count > 100) ? "Use a range of 1 to 100 tables" : undefined;

  return (
    <Dialog open={!!branchId} onOpenChange={(o) => !o && onClose()}>
      {branchId && (
        <DialogContent title="Add tables" description="Numbered tables in one go, or a single named one like Patio 2.">
          <form
            noValidate
            className="grid gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (rangeError) return;
              startTransition(async () => {
                const res = await addTables(slug, mode === "range" ? { branchId, from: Number(from), to: Number(to) } : { branchId, label });
                if (res.ok) {
                  toast.success(res.data.added ? `${res.data.added} ${res.data.added === 1 ? "table" : "tables"} added` : "Those tables already exist", {
                    description: res.data.skipped && res.data.added ? `${res.data.skipped} already existed` : undefined,
                  });
                  onClose();
                } else setErrors(res.fieldErrors ?? { label: res.error });
              });
            }}
          >
            <div role="tablist" className="flex gap-1 rounded-lg border border-line p-1">
              {(["range", "single"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={cn("flex-1 rounded-md py-1.5 text-[13px] font-medium transition-colors", mode === m ? "bg-brand-soft text-brand" : "text-muted hover:text-ink")}
                >
                  {m === "range" ? "Numbered range" : "One named table"}
                </button>
              ))}
            </div>
            {mode === "range" ? (
              <div className="grid grid-cols-2 gap-4">
                <Field label="From table" htmlFor="from">
                  <NumericInput id="from" kind="integer" maxLength={3} placeholder="1" value={from} onValueChange={setFrom} />
                </Field>
                <Field label="To table" htmlFor="to" error={rangeError ?? errors.to} success={!rangeError && count > 0 ? `${count} tables` : undefined}>
                  <NumericInput {...fieldAria("to", rangeError ?? errors.to)} kind="integer" maxLength={3} placeholder="12" value={to} onValueChange={setTo} />
                </Field>
              </div>
            ) : (
              <Field label="Table name" htmlFor="label" error={errors.label}>
                <Input
                  {...fieldAria("label", errors.label)}
                  autoFocus
                  maxLength={20}
                  placeholder="e.g. Patio 2"
                  value={label}
                  onChange={(e) => {
                    setLabel(e.target.value);
                    setErrors({});
                  }}
                />
              </Field>
            )}
            <div className="flex justify-end gap-2">
              <DialogClose asChild>
                <Button type="button" variant="secondary">
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" loading={pending} disabled={mode === "single" ? !label.trim() : !!rangeError || !from || !to}>
                Add
              </Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function QrDialog({ table, onClose }: { table: Table | null; onClose: () => void }) {
  const svg = useQrSvg(table?.url ?? null);

  return (
    <Dialog open={!!table} onOpenChange={(o) => !o && onClose()}>
      {table && (
        <DialogContent title={tableName(table.label)} description="Guests scan this to see the menu, order and collect stamps.">
          <div className="mx-auto w-56 rounded-xl border border-line bg-white p-4 [&_svg]:h-auto [&_svg]:w-full">
            {svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="aspect-square animate-pulse rounded bg-surface-2" />}
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!svg}
              onClick={() => downloadSvg(svg!, table.label)}
            >
              <Download className="size-3.5" /> SVG
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await navigator.clipboard.writeText(table.url);
                toast.success("Link copied");
              }}
            >
              <Copy className="size-3.5" /> Copy link
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a href={table.url} target="_blank" rel="noreferrer">
                <ExternalLink className="size-3.5" /> Open as guest
              </a>
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  );
}

function EditDialog({ slug, table, onClose }: { slug: string; table: Table | null; onClose: () => void }) {
  return (
    <Dialog open={!!table} onOpenChange={(o) => !o && onClose()}>
      {table && (
        <DialogContent title={tableName(table.label)} description="Turned-off tables can't take orders; their QR still shows the menu.">
          <EditForm key={table.id} slug={slug} table={table} onDone={onClose} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function EditForm({ slug, table, onDone }: { slug: string; table: Table; onDone: () => void }) {
  const [label, setLabel] = useState(table.label);
  const [active, setActive] = useState(table.isActive);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await updateTable(slug, table.id, { label, isActive: active });
          if (res.ok) {
            toast.success("Table saved");
            onDone();
          } else setError(res.fieldErrors?.label ?? res.error);
        });
      }}
    >
      <Field label="Name" htmlFor="t-label" error={error ?? undefined}>
        <Input {...fieldAria("t-label", error ?? undefined)} maxLength={20} placeholder="e.g. 7" value={label} onChange={(e) => setLabel(e.target.value)} />
      </Field>
      <label className="flex cursor-pointer items-center justify-between rounded-lg border border-line p-3 text-sm">
        <span className="font-medium">Taking orders</span>
        <Switch checked={active} onCheckedChange={setActive} label="Taking orders" />
      </label>
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" loading={pending} disabled={!label.trim()}>
          Save
        </Button>
      </div>
    </form>
  );
}
