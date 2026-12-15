"use client";

import { Ban, Check, MoreHorizontal, Pencil, X } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, fieldAria } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Card, Notice } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { renameCustomer, voidVisit } from "./actions";

export interface VisitRow {
  id: string;
  createdAt: string;
  billMinor: number;
  result: "counted" | "below_minimum_spend" | "daily_limit_reached";
  usedForReward: boolean;
  branch: string | null;
  voided: boolean;
  voidReason: string | null;
}

export function CustomerName({
  slug,
  customerId,
  initial,
  phone,
  canEdit,
}: {
  slug: string;
  customerId: string;
  initial: string;
  phone: string;
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [pending, startTransition] = useTransition();

  if (!editing) {
    return (
      <h1 className="group flex items-center gap-2 text-2xl font-semibold tracking-tight">
        {saved || phone}
        {canEdit && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-sm p-1 text-subtle opacity-60 transition hover:bg-surface-2 hover:text-ink group-hover:opacity-100"
            aria-label={saved ? "Edit name" : "Add a name"}
          >
            <Pencil className="size-4" />
          </button>
        )}
        {!saved && canEdit && (
          <button type="button" onClick={() => setEditing(true)} className="text-sm font-medium text-brand hover:underline">
            Add a name
          </button>
        )}
      </h1>
    );
  }

  const dirty = value.trim() !== saved;
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!dirty) return setEditing(false);
        startTransition(async () => {
          const res = await renameCustomer(slug, { customerId, displayName: value });
          if (res.ok) {
            setSaved(value.trim());
            setEditing(false);
            toast.success("Name saved");
          } else toast.error(res.error);
        });
      }}
    >
      <Input
        aria-label="Guest name"
        autoFocus
        maxLength={80}
        placeholder="e.g. Ayesha (table 4 regular)"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && (setValue(saved), setEditing(false))}
        className="h-10 w-72 text-base"
      />
      <Button type="submit" size="icon" loading={pending} disabled={!dirty} aria-label="Save name">
        <Check className="size-4" />
      </Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Cancel" onClick={() => (setValue(saved), setEditing(false))}>
        <X className="size-4" />
      </Button>
    </form>
  );
}

const RESULT_BADGE: Record<VisitRow["result"], { label: string; tone: "brand" | "neutral" }> = {
  counted: { label: "Stamped", tone: "brand" },
  below_minimum_spend: { label: "Below minimum", tone: "neutral" },
  daily_limit_reached: { label: "Already today", tone: "neutral" },
};

export function VisitHistory({ slug, customerId, visits, canVoid }: { slug: string; customerId: string; visits: VisitRow[]; canVoid: boolean }) {
  const [voiding, setVoiding] = useState<VisitRow | null>(null);

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <p className="font-semibold">Visit history</p>
        <span className="text-[13px] text-muted">{visits.length === 100 ? "Last 100" : visits.length}</span>
      </div>
      {visits.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-muted">Joined, but hasn&apos;t had a bill stamped yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {visits.map((v) => {
            const badge = RESULT_BADGE[v.result];
            const voidable = canVoid && !v.voided && !v.usedForReward;
            return (
              <li key={v.id} className={cn("flex items-center gap-3 px-5 py-3", v.voided && "bg-canvas/60")}>
                <div className="min-w-0 flex-1">
                  <p className={cn("text-sm font-medium tabular-nums", v.voided && "text-muted line-through")}>{formatMoney(v.billMinor)}</p>
                  <p className="truncate text-xs text-muted">
                    {formatDate(v.createdAt, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" })}
                    {v.branch ? ` · ${v.branch}` : ""}
                    {v.voided && v.voidReason ? ` · Voided: ${v.voidReason}` : ""}
                  </p>
                </div>
                {v.voided ? (
                  <Badge tone="danger">Voided</Badge>
                ) : v.usedForReward ? (
                  <Badge tone="success">Used for reward</Badge>
                ) : (
                  <Badge tone={badge.tone}>{badge.label}</Badge>
                )}
                {voidable ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label="Visit actions">
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      <DropdownMenuItem className="text-danger" onSelect={() => setVoiding(v)}>
                        <Ban /> Void this visit
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : (
                  canVoid && <span className="size-9" />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={!!voiding} onOpenChange={(o) => !o && setVoiding(null)}>
        {voiding && (
          <DialogContent
            title="Void this visit?"
            description={`${formatMoney(voiding.billMinor)} on ${formatDate(voiding.createdAt, { day: "numeric", month: "short" })}. ${
              voiding.result === "counted" ? "The guest loses this stamp. " : ""
            }The reason is saved in your audit log.`}
          >
            <VoidForm slug={slug} customerId={customerId} visit={voiding} onDone={() => setVoiding(null)} />
          </DialogContent>
        )}
      </Dialog>
    </Card>
  );
}

function VoidForm({ slug, customerId, visit, onDone }: { slug: string; customerId: string; visit: VisitRow; onDone: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const remaining = 3 - reason.trim().length;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const res = await voidVisit(slug, { visitId: visit.id, customerId, reason });
          if (res.ok) {
            toast.success("Visit voided");
            onDone();
          } else setError(res.fieldErrors?.reason ?? res.error);
        });
      }}
    >
      <Field
        label="Reason"
        htmlFor="void-reason"
        error={error ?? undefined}
        hint={remaining > 0 ? "A few words is enough." : `${reason.trim().length}/200`}
      >
        <Textarea
          {...fieldAria("void-reason", error ?? undefined, true)}
          autoFocus
          maxLength={200}
          placeholder="e.g. Stamped the wrong guest, bill was refunded"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError(null);
          }}
        />
      </Field>
      {visit.result === "counted" && <Notice tone="warning">Only stamps that haven&apos;t unlocked a reward can be voided.</Notice>}
      <div className="flex justify-end gap-2">
        <DialogClose asChild>
          <Button type="button" variant="secondary">
            Keep visit
          </Button>
        </DialogClose>
        <Button type="submit" variant="danger" loading={pending} disabled={remaining > 0}>
          Void visit
        </Button>
      </div>
    </form>
  );
}
