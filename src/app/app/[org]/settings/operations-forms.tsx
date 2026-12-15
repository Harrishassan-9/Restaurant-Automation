"use client";

import { Cake, Receipt, UserPlus, UtensilsCrossed } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Card, Notice } from "@/components/ui/misc";
import { NumericInput } from "@/components/ui/numeric-input";
import { SaveButton, useDirtyForm } from "@/components/ui/save-button";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toaster";
import { formatMoney } from "@/lib/format";
import { omit } from "@/lib/utils";
import { TAX_AUTHORITIES, type TaxAuthority } from "@/lib/validation/settings";
import { updateRewardSettings, updateTaxSettings } from "./actions";

export type TaxValues = {
  orderingEnabled: boolean;
  taxAuthority: TaxAuthority;
  ntn: string;
  strn: string;
  cashRate: string;
  cardRate: string;
  serviceCharge: string;
  invoicePrefix: string;
};

export type RewardValues = {
  birthdayEnabled: boolean;
  birthdayTitle: string;
  birthdayValidityDays: number;
  referralEnabled: boolean;
  referralTitle: string;
  referralValidityDays: number;
};

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <Card className="grid gap-6 p-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div>
        <div className="flex items-center gap-2">
          <span className="text-brand">{icon}</span>
          <p className="font-semibold">{title}</p>
        </div>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div>{children}</div>
    </Card>
  );
}

function Footer({ dirty, justSaved, pending, onReset }: { dirty: boolean; justSaved: boolean; pending: boolean; onReset: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <SaveButton dirty={dirty} justSaved={justSaved} loading={pending} />
      {dirty && !pending && (
        <button type="button" onClick={onReset} className="text-sm text-muted transition-colors hover:text-ink">
          Discard changes
        </button>
      )}
    </div>
  );
}

/** Example bill shown live under the tax form, so owners see what guests will pay. */
function Example({ v }: { v: TaxValues }) {
  const pct = (s: string) => (Number.isFinite(Number(s)) ? Number(s) : 0);
  const sub = 2_000_00;
  const svc = Math.round((sub * pct(v.serviceCharge)) / 100);
  const taxed = v.taxAuthority !== "none";
  const cash = taxed ? Math.round(((sub + svc) * pct(v.cashRate)) / 100) : 0;
  const card = taxed ? Math.round(((sub + svc) * pct(v.cardRate)) / 100) : 0;
  return (
    <div className="rounded-lg border border-line bg-canvas p-3 text-[13px]">
      <p className="font-medium">On a Rs 2,000 bill</p>
      <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 text-muted">
        <span>Service charge</span>
        <span className="text-right tabular-nums">{formatMoney(svc)}</span>
        <span>Total paid in cash</span>
        <span className="text-right font-medium tabular-nums text-ink">{formatMoney(sub + svc + cash)}</span>
        <span>Total paid by card / Raast</span>
        <span className="text-right font-medium tabular-nums text-ink">{formatMoney(sub + svc + card)}</span>
      </div>
    </div>
  );
}

export function TaxForm({ slug, initial }: { slug: string; initial: TaxValues }) {
  const form = useDirtyForm(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const v = form.values;
  const change = <K extends keyof TaxValues>(k: K, value: TaxValues[K]) => {
    form.set(k, value);
    setErrors((e) => omit(e, k));
  };
  const taxed = v.taxAuthority !== "none";

  return (
    <>
      <Section icon={<UtensilsCrossed className="size-4" />} title="Table ordering" description="Guests scan the QR on their table, browse your menu and order from their phone.">
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            startTransition(async () => {
              const res = await updateTaxSettings(slug, v);
              if (res.ok) {
                form.markSaved();
                toast.success("Settings saved");
              } else {
                setErrors(res.fieldErrors ?? {});
                if (!res.fieldErrors) toast.error(res.error);
              }
            });
          }}
        >
          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-line p-3.5">
            <span>
              <span className="block text-sm font-medium">Take orders from table QR codes</span>
              <span className="text-[13px] text-muted">Orders appear on the Orders screen. Guests always see your menu.</span>
            </span>
            <Switch checked={v.orderingEnabled} onCheckedChange={(c) => change("orderingEnabled", c)} label="Take orders from table QR codes" />
          </label>

          <div className="mt-2 flex items-center gap-2">
            <Receipt className="size-4 text-brand" />
            <p className="font-semibold">Tax invoices</p>
          </div>
          <Field label="Tax authority" htmlFor="authority" hint="Where your restaurant is registered for sales tax on services.">
            <Select id="authority" value={v.taxAuthority} onValueChange={(x) => change("taxAuthority", x as TaxAuthority)} options={TAX_AUTHORITIES} />
          </Field>
          {taxed && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="NTN" htmlFor="ntn" error={errors.ntn}>
                  <Input {...fieldAria("ntn", errors.ntn)} placeholder="e.g. 1234567-8" maxLength={20} value={v.ntn} onChange={(e) => change("ntn", e.target.value)} />
                </Field>
                <Field label="Provincial / sales tax registration" htmlFor="strn" optional error={errors.strn}>
                  <Input {...fieldAria("strn", errors.strn)} placeholder="e.g. P1234567" maxLength={20} value={v.strn} onChange={(e) => change("strn", e.target.value)} />
                </Field>
                <Field label="Tax rate, cash" htmlFor="cash" error={errors.cashRate}>
                  <NumericInput {...fieldAria("cash", errors.cashRate)} kind="money" placeholder="e.g. 16" maxLength={5} trailing={<span className="text-xs">%</span>} value={v.cashRate} onValueChange={(x) => change("cashRate", x)} />
                </Field>
                <Field label="Tax rate, card and digital" htmlFor="card" error={errors.cardRate}>
                  <NumericInput {...fieldAria("card", errors.cardRate)} kind="money" placeholder="e.g. 5" maxLength={5} trailing={<span className="text-xs">%</span>} value={v.cardRate} onValueChange={(x) => change("cardRate", x)} />
                </Field>
              </div>
              <Notice tone="brand">Provinces often tax card and digital payments at a lower rate than cash. Confirm your current rates with your tax adviser.</Notice>
            </>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Service charge" htmlFor="svc" optional error={errors.serviceCharge}>
              <NumericInput {...fieldAria("svc", errors.serviceCharge)} kind="money" placeholder="e.g. 5" maxLength={5} trailing={<span className="text-xs">%</span>} value={v.serviceCharge} onValueChange={(x) => change("serviceCharge", x)} />
            </Field>
            <Field label="Invoice prefix" htmlFor="prefix" error={errors.invoicePrefix} hint={`Invoices are numbered ${v.invoicePrefix || "INV"}-000001, -000002…`}>
              <Input
                {...fieldAria("prefix", errors.invoicePrefix, true)}
                placeholder="INV"
                maxLength={8}
                value={v.invoicePrefix}
                onChange={(e) => change("invoicePrefix", e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
              />
            </Field>
          </div>
          <Example v={v} />
          <Footer dirty={form.dirty} justSaved={form.justSaved} pending={pending} onReset={form.reset} />
        </form>
      </Section>
    </>
  );
}

const VALIDITY = [7, 14, 30, 60, 90].map((d) => ({ value: String(d), label: `${d} days` }));

export function RewardsForm({ slug, initial }: { slug: string; initial: RewardValues }) {
  const form = useDirtyForm(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const v = form.values;
  const change = <K extends keyof RewardValues>(k: K, value: RewardValues[K]) => {
    form.set(k, value);
    setErrors((e) => omit(e, k));
  };

  return (
    <Section icon={<Cake className="size-4" />} title="Extra rewards" description="On top of the stamp card. Both bring guests back on days they wouldn't have come.">
      <form
        noValidate
        className="grid gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await updateRewardSettings(slug, v);
            if (res.ok) {
              form.markSaved();
              toast.success("Rewards saved");
            } else {
              setErrors(res.fieldErrors ?? {});
              if (!res.fieldErrors) toast.error(res.error);
            }
          });
        }}
      >
        <div className="grid gap-4 rounded-lg border border-line p-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="flex items-center gap-2 text-sm font-medium">
                <Cake className="size-4 text-brand" /> Birthday reward
              </span>
              <span className="text-[13px] text-muted">Guests add their birthday on their card. The reward appears 3 days before.</span>
            </span>
            <Switch checked={v.birthdayEnabled} onCheckedChange={(c) => change("birthdayEnabled", c)} label="Birthday reward" />
          </label>
          {v.birthdayEnabled && (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
              <Field label="Reward" htmlFor="bday" error={errors.birthdayTitle}>
                <Input {...fieldAria("bday", errors.birthdayTitle)} placeholder="e.g. Free slice of cake" maxLength={60} value={v.birthdayTitle} onChange={(e) => change("birthdayTitle", e.target.value)} />
              </Field>
              <Field label="Valid for" htmlFor="bdayDays">
                <Select id="bdayDays" value={String(v.birthdayValidityDays)} onValueChange={(x) => change("birthdayValidityDays", Number(x))} options={VALIDITY.filter((o) => Number(o.value) <= 60)} />
              </Field>
            </div>
          )}
        </div>

        <div className="grid gap-4 rounded-lg border border-line p-4">
          <label className="flex cursor-pointer items-center justify-between gap-4">
            <span>
              <span className="flex items-center gap-2 text-sm font-medium">
                <UserPlus className="size-4 text-brand" /> Referral reward
              </span>
              <span className="text-[13px] text-muted">Guests share their link on WhatsApp. When a friend&apos;s first bill is stamped, they earn this.</span>
            </span>
            <Switch checked={v.referralEnabled} onCheckedChange={(c) => change("referralEnabled", c)} label="Referral reward" />
          </label>
          {v.referralEnabled && (
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
              <Field label="Reward" htmlFor="ref" error={errors.referralTitle}>
                <Input {...fieldAria("ref", errors.referralTitle)} placeholder="e.g. Free cold coffee" maxLength={60} value={v.referralTitle} onChange={(e) => change("referralTitle", e.target.value)} />
              </Field>
              <Field label="Valid for" htmlFor="refDays">
                <Select id="refDays" value={String(v.referralValidityDays)} onValueChange={(x) => change("referralValidityDays", Number(x))} options={VALIDITY} />
              </Field>
            </div>
          )}
        </div>
        <Footer dirty={form.dirty} justSaved={form.justSaved} pending={pending} onReset={form.reset} />
      </form>
    </Section>
  );
}
