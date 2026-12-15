"use client";

import { Copy, Download, ExternalLink, EyeOff, MoreHorizontal, Pencil, Plus, Printer, QrCode, Trash2, UtensilsCrossed } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { addTables, deleteTable, updateTable } from "./actions";

interface Table {
  id: string;
  label: string;
  isActive: boolean;
  url: string;
}

interface Props {
  slug: string;
  orderingEnabled: boolean;
  isOwner: boolean;
  branches: { id: string; name: string; tables: Table[] }[];
}

export function TablesView({ slug, orderingEnabled, isOwner, branches }: Props) {
  const [adding, setAdding] = useState<string | null>(null);
  const [qr, setQr] = useState<Table | null>(null);
  const [editing, setEditing] = useState<Table | null>(null);
  const total = branches.reduce((n, b) => n + b.tables.length, 0);

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Tables & QR codes"
        description="Every table gets its own QR. Guests see your menu and loyalty card; with ordering on, orders arrive tagged with the table."
        actions={
          total > 0 && (
            <Button asChild variant="secondary">
              <Link href={`/app/${slug}/tables/print`} target="_blank">
                <Printer className="size-4" /> Print all QR codes
              </Link>
            </Button>
          )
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

      {branches.map((b) => (
        <Card key={b.id} className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div>
              <p className="font-semibold">{b.name}</p>
              <p className="text-[13px] text-muted">{b.tables.length === 1 ? "1 table" : `${b.tables.length} tables`}</p>
            </div>
            <div className="flex gap-2">
              {b.tables.length > 0 && (
                <Button asChild variant="ghost" size="sm">
                  <Link href={`/app/${slug}/tables/print?branch=${b.id}`} target="_blank">
                    <Printer className="size-3.5" /> Print
                  </Link>
                </Button>
              )}
              <Button size="sm" onClick={() => setAdding(b.id)}>
                <Plus className="size-3.5" /> Add tables
              </Button>
            </div>
          </div>
          {b.tables.length === 0 ? (
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-brand-soft text-brand">
                <UtensilsCrossed className="size-5" />
              </div>
              <p className="mt-3 font-medium">No tables yet</p>
              <p className="mt-1 max-w-xs text-sm text-muted">Add your tables, e.g. 1 to 12, then print a QR for each.</p>
              <Button size="sm" className="mt-4" onClick={() => setAdding(b.id)}>
                <Plus className="size-3.5" /> Add tables
              </Button>
            </div>
          ) : (
            <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 lg:grid-cols-6">
              {b.tables.map((t) => (
                <li key={t.id} className={cn("group relative rounded-lg border border-line bg-canvas p-3 transition-colors hover:border-line-strong", !t.isActive && "opacity-60")}>
                  <button type="button" onClick={() => setQr(t)} className="flex w-full flex-col items-center gap-1.5 text-center" aria-label={`Show QR for table ${t.label}`}>
                    <QrCode className="size-6 text-brand" />
                    <span className="text-sm font-semibold">Table {t.label}</span>
                    {!t.isActive && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                        <EyeOff className="size-3" /> Off
                      </span>
                    )}
                  </button>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`Options for table ${t.label}`}
                      className="absolute right-1 top-1 flex size-7 items-center justify-center rounded-sm text-subtle opacity-0 transition hover:bg-surface hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
                    >
                      <MoreHorizontal className="size-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
                      <DropdownMenuItem onSelect={() => setQr(t)}>
                        <QrCode /> Show QR
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setEditing(t)}>
                        <Pencil /> Rename or turn off
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DeleteItem slug={slug} table={t} />
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ))}

      <AddDialog slug={slug} branchId={adding} onClose={() => setAdding(null)} />
      <QrDialog table={qr} onClose={() => setQr(null)} />
      <EditDialog slug={slug} table={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function DeleteItem({ slug, table }: { slug: string; table: Table }) {
  const [, startTransition] = useTransition();
  return (
    <DropdownMenuItem
      className="text-danger"
      onSelect={() =>
        startTransition(async () => {
          const res = await deleteTable(slug, table.id);
          if (res.ok) toast.success(`Table ${table.label} deleted`);
          else toast.error(res.error);
        })
      }
    >
      <Trash2 /> Delete
    </DropdownMenuItem>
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
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    if (!table) return;
    let alive = true;
    void QRCode.toString(table.url, { type: "svg", errorCorrectionLevel: "H", margin: 0 }).then((s) => alive && setSvg(s));
    return () => {
      alive = false;
      setSvg(null);
    };
  }, [table]);

  return (
    <Dialog open={!!table} onOpenChange={(o) => !o && onClose()}>
      {table && (
        <DialogContent title={`Table ${table.label}`} description="Guests scan this to see the menu, order and collect stamps.">
          <div className="mx-auto w-56 rounded-xl border border-line bg-white p-4 [&_svg]:h-auto [&_svg]:w-full">
            {svg ? <div dangerouslySetInnerHTML={{ __html: svg }} /> : <div className="aspect-square animate-pulse rounded bg-surface-2" />}
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={!svg}
              onClick={() => {
                const href = URL.createObjectURL(new Blob([svg!], { type: "image/svg+xml" }));
                Object.assign(document.createElement("a"), { href, download: `table-${table.label}-qr.svg` }).click();
                URL.revokeObjectURL(href);
              }}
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
        <DialogContent title={`Table ${table.label}`} description="Turned-off tables can't take orders; their QR still shows the menu.">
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
