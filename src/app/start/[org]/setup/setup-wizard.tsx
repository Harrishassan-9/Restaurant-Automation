"use client";

import { ArrowLeft, ArrowRight, Check, ChevronRight, Copy, Download, ExternalLink, FileUp, ImagePlus, Mail, Plus, Printer, QrCode, Send, Smartphone, Stamp, Trash2, UtensilsCrossed, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { updateBranch } from "@/app/app/[org]/branches/actions";
import { deleteCategory, deleteItem, saveCategory, saveItem } from "@/app/app/[org]/menu/actions";
import { addTables, deleteTable } from "@/app/app/[org]/tables/actions";
import { ProgramForm } from "@/app/app/[org]/setup/program-form";
import { LogoField } from "@/app/app/[org]/settings/settings-forms";
import { inviteMember } from "@/app/app/[org]/team/actions";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/misc";
import { NumericInput } from "@/components/ui/numeric-input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatMoney, parseMoneyToMinor } from "@/lib/format";
import { menuImageUrl, resizeForUpload } from "@/lib/menu-image";
import { SETUP_COPY, SETUP_STEPS, type SetupStep } from "@/lib/setup/steps";
import { cn } from "@/lib/utils";
import { CITIES } from "@/lib/validation/auth";
import { branchSchema } from "@/lib/validation/branch";
import type { ProgramInput } from "@/lib/validation/loyalty";
import { MENU_IMAGE_MAX_BYTES, MENU_IMAGE_TYPES } from "@/lib/validation/menu";
import { finishSetup, goToStep, skipSetup } from "../actions";

interface Props {
  slug: string;
  step: SetupStep;
  done: Record<SetupStep, boolean>;
  restaurantName: string;
  logoPath: string | null;
  guestUrl: string;
  qrSvg: string;
  program: ProgramInput | null;
  branch: { id: string; name: string; address: string; city: string; googleMapsUrl: string };
  menu: { id: string; name: string; items: { id: string; name: string; priceMinor: number; imageUrl: string | null }[] }[];
  tables: { id: string; label: string; url: string; svg: string }[];
}

const STEP_INTRO: Record<SetupStep, string> = {
  card: "One simple rule your guests can't forget: the reward, how many visits it takes, and the smallest bill that earns a stamp. You can change it anytime.",
  details: "Guests see your logo when they scan, and your address on their card with a tap for directions.",
  qr: "Tell us how many tables you have and we'll make a QR code for each one. Print them and put one on every table.",
  team: "Each cashier signs in with their own email, so every stamp is tracked to a person. You can also do this later from Team.",
  menu: "Start with a few favourites, with a photo if you have one. You can add more categories and labels in the full menu builder anytime.",
  "first-stamp": "Try the whole loop once on yourself. It takes a minute and you'll know exactly what guests see.",
};

/** Steps whose form is saved by the footer's "Next step" button. */
const FORM_STEPS: SetupStep[] = ["card", "details"];
const FORM_ID = "setup-step-form";

export function SetupWizard(props: Props) {
  const { slug, step, done } = props;
  const router = useRouter();
  const [navigating, startNav] = useTransition();
  const [finishing, startFinish] = useTransition();
  const [skipping, startSkip] = useTransition();
  const [saving, setSaving] = useState(false);
  const index = SETUP_STEPS.indexOf(step);
  const isLast = index === SETUP_STEPS.length - 1;
  const busy = navigating || finishing || skipping || saving;

  const go = (target: SetupStep) =>
    startNav(async () => {
      // Saved server-side first, so signing out now resumes on this step.
      const res = await goToStep(slug, target);
      if (!res.ok) return void toast.error(res.error);
      router.push(`/start/${slug}/setup?step=${target}`, { scroll: true });
    });
  const next = () => (isLast ? finish() : go(SETUP_STEPS[index + 1]!));
  const finish = () =>
    startFinish(async () => {
      const res = await finishSetup(slug);
      if (res && !res.ok) toast.error(res.error);
    });
  const skip = () =>
    startSkip(async () => {
      const res = await skipSetup(slug);
      if (res && !res.ok) toast.error(res.error);
    });

  return (
    <div className="mx-auto grid max-w-6xl gap-6 px-4 pb-8 pt-8 sm:px-8 sm:pt-10 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10 lg:pb-10">
      {/* Rail */}
      <aside className="lg:sticky lg:top-26 lg:self-start">
        <p className="text-[13px] text-muted">Setting up</p>
        <p className="truncate font-semibold">{props.restaurantName}</p>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line lg:hidden">
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${((index + 1) / SETUP_STEPS.length) * 100}%` }} />
        </div>
        <ol className="mt-5 hidden lg:grid">
          {SETUP_STEPS.map((s, i) => {
            const current = s === step;
            const last = i === SETUP_STEPS.length - 1;
            return (
              <li key={s} className="relative pb-1.5">
                {!last && <span aria-hidden className={cn("absolute bottom-0 left-[22px] top-9 w-px", done[s] ? "bg-brand" : "bg-line-strong")} />}
                <button
                  type="button"
                  onClick={() => !current && go(s)}
                  disabled={busy}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "relative flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                    current ? "bg-surface font-medium text-ink shadow-card ring-1 ring-line" : "text-muted hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums",
                      done[s]
                        ? "bg-brand text-brand-ink"
                        : current
                          ? "border border-brand bg-surface text-brand ring-2 ring-brand/20"
                          : "border border-line-strong bg-canvas text-subtle",
                    )}
                  >
                    {done[s] ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  {SETUP_COPY[s].title}
                </button>
              </li>
            );
          })}
        </ol>
        <p className="mt-6 hidden max-w-56 text-[13px] leading-relaxed text-subtle lg:block">
          Skip any step and finish it later from Settings.
        </p>
      </aside>

      {/* Step */}
      <div key={step} className="min-w-0">
        <Card className="animate-fade-up p-5 sm:p-8">
          <p className="text-sm text-muted">
            Step {index + 1} of {SETUP_STEPS.length}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight">{SETUP_COPY[step].title}</h1>
          <p className="mt-2 max-w-2xl text-muted">{STEP_INTRO[step]}</p>

          <div className="mt-7">
            {step === "card" && (
              <ProgramForm
                slug={slug}
                restaurantName={props.restaurantName}
                logoUrl={menuImageUrl(props.logoPath)}
                isLive
                guestUrl={props.guestUrl}
                qrSvg={props.qrSvg}
                initial={props.program}
                embedded={{ formId: FORM_ID, onSaved: next, onPending: setSaving }}
              />
            )}
            {step === "details" && <DetailsStep slug={slug} branch={props.branch} restaurantName={props.restaurantName} logoPath={props.logoPath} onDone={next} onPending={setSaving} />}
            {step === "qr" && <QrStep slug={slug} branchId={props.branch.id} guestUrl={props.guestUrl} qrSvg={props.qrSvg} tables={props.tables} />}
            {step === "team" && <TeamStep slug={slug} />}
            {step === "menu" && <MenuStep slug={slug} menu={props.menu} />}
            {step === "first-stamp" && <FirstStampStep slug={slug} guestUrl={props.guestUrl} />}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6">
            <Button variant="secondary" disabled={index === 0 || busy} onClick={() => go(SETUP_STEPS[index - 1]!)}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button variant="ghost" loading={skipping} disabled={busy && !skipping} onClick={skip}>
              Skip setup
            </Button>
            <Button
              className="ml-auto"
              type={FORM_STEPS.includes(step) ? "submit" : "button"}
              form={FORM_STEPS.includes(step) ? FORM_ID : undefined}
              loading={saving || navigating || finishing}
              disabled={skipping}
              onClick={FORM_STEPS.includes(step) ? undefined : next}
            >
              {isLast ? "Finish setup" : "Next step"} {!isLast && <ArrowRight className="size-4" />}
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------------------- */

function StepCard({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={className}>{children}</div>;
}

function DetailsStep({
  slug,
  branch,
  restaurantName,
  logoPath,
  onDone,
  onPending,
}: {
  slug: string;
  branch: Props["branch"];
  restaurantName: string;
  logoPath: string | null;
  onDone: () => void;
  onPending: (pending: boolean) => void;
}) {
  const [values, setValues] = useState({
    name: branch.name,
    address: branch.address,
    city: (CITIES.some((c) => c.value === branch.city) ? branch.city : "Lahore") as (typeof CITIES)[number]["value"],
    googleMapsUrl: branch.googleMapsUrl,
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();
  const live = branchSchema.safeParse(values);
  const liveErrors: Record<string, string> = {};
  if (!live.success) for (const i of live.error.issues) liveErrors[String(i.path[0])] ??= i.message;
  const addressMissing = touched.address && !values.address.trim() ? "Add your street address so guests can find you" : undefined;
  const err = (k: string) => (k === "address" ? (addressMissing ?? (touched[k] ? liveErrors[k] : undefined)) : touched[k] ? liveErrors[k] : undefined);
  const set = (k: keyof typeof values, v: string) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <>
      <div className="mb-6 border-b border-line pb-6">
        <LogoField slug={slug} name={restaurantName} initialPath={logoPath} disabled={false} />
      </div>
      <StepCard>
        <form
          id={FORM_ID}
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched({ name: true, address: true, googleMapsUrl: true });
            if (!live.success || !values.address.trim()) return;
            startTransition(async () => {
              onPending(true);
              const res = await updateBranch(slug, branch.id, { ...values, isActive: true });
              onPending(false);
              if (res.ok) {
                toast.success("Address saved");
                onDone();
              } else toast.error(res.error);
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Branch name" htmlFor="d-name" error={err("name")} hint="Guests see this on their card.">
              <Input {...fieldAria("d-name", err("name"), true)} placeholder="e.g. Chai & Co. · F-7" maxLength={80} value={values.name} onChange={(e) => set("name", e.target.value)} onBlur={() => setTouched((t) => ({ ...t, name: true }))} />
            </Field>
            <Field label="City" htmlFor="d-city">
              <Select id="d-city" value={values.city} onValueChange={(v) => set("city", v)} options={CITIES.map((c) => ({ value: c.value, label: c.value }))} />
            </Field>
          </div>
          <Field label="Street address" htmlFor="d-address" error={err("address")} success={values.address.trim().length > 5 ? "Looks good" : undefined}>
            <Input
              {...fieldAria("d-address", err("address"))}
              placeholder="e.g. Shop 12, Jinnah Super Market, F-7 Markaz"
              maxLength={200}
              autoFocus
              value={values.address}
              onChange={(e) => set("address", e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, address: true }))}
            />
          </Field>
          <Field label="Google Maps link" htmlFor="d-maps" optional error={err("googleMapsUrl")} hint="In Google Maps: Share → Copy link">
            <Input
              {...fieldAria("d-maps", err("googleMapsUrl"), true)}
              type="url"
              placeholder="https://maps.app.goo.gl/…"
              value={values.googleMapsUrl}
              onChange={(e) => set("googleMapsUrl", e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, googleMapsUrl: true }))}
            />
          </Field>
        </form>
      </StepCard>
    </>
  );
}

function tableName(label: string) {
  return /^\d+$/.test(label) ? `Table ${label}` : label;
}

function downloadSvg(svg: string, name: string) {
  const href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  Object.assign(document.createElement("a"), { href, download: `${name}.svg` }).click();
  URL.revokeObjectURL(href);
}

function QrStep({
  slug,
  branchId,
  guestUrl,
  qrSvg,
  tables,
}: {
  slug: string;
  branchId: string;
  guestUrl: string;
  qrSvg: string;
  tables: Props["tables"];
}) {
  const router = useRouter();
  const [count, setCount] = useState("");
  const [countTouched, setCountTouched] = useState(false);
  const [named, setNamed] = useState(false);
  const [label, setLabel] = useState("");
  const [labelError, setLabelError] = useState<string | null>(null);
  const [generating, startGenerate] = useTransition();
  const [addingOne, startAddOne] = useTransition();
  const [removing, setRemoving] = useState<string | null>(null);
  const [, startRemove] = useTransition();

  const n = Number(count);
  const countError = countTouched && (!count || n < 1 || n > 100) ? "Enter how many tables, from 1 to 100" : undefined;

  const done = (res: Awaited<ReturnType<typeof addTables>>) => {
    if (!res.ok) return void toast.error(res.error);
    const { added, skipped } = res.data;
    if (added === 0) toast.info(skipped === 1 ? "That table already has a QR code" : "Those tables already have QR codes");
    else toast.success(added === 1 ? "QR code ready" : `${added} QR codes ready`, skipped ? { description: `${skipped} already existed and were kept.` } : undefined);
    router.refresh();
  };

  return (
    <div className="grid gap-6">
      {/* 1. How many tables */}
      <form
        noValidate
        className="rounded-xl border border-line bg-surface-2/60 p-4 sm:p-5"
        onSubmit={(e) => {
          e.preventDefault();
          setCountTouched(true);
          if (!count || n < 1 || n > 100) return;
          startGenerate(async () => done(await addTables(slug, { branchId, from: 1, to: n })));
        }}
      >
        <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,240px)_auto]">
          <Field
            label="How many tables do you have?"
            htmlFor="t-count"
            error={countError}
            hint={!countError ? (n >= 1 && n <= 100 ? `Tables 1 to ${n}, each with its own QR` : "We number them for you") : undefined}
          >
            <NumericInput
              {...fieldAria("t-count", countError, true)}
              kind="integer"
              maxLength={3}
              placeholder="e.g. 12"
              autoFocus={tables.length === 0}
              value={count}
              onValueChange={setCount}
              onBlur={() => count && setCountTouched(true)}
            />
          </Field>
          <Button type="submit" size="lg" className="sm:mt-[26px] sm:h-10" loading={generating}>
            <QrCode className="size-4" /> Generate QR codes
          </Button>
        </div>

        {named ? (
          <div className="mt-4 grid items-start gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,240px)_auto]">
            <Field label="Table name" htmlFor="t-label" error={labelError ?? undefined}>
              <Input
                {...fieldAria("t-label", labelError ?? undefined)}
                placeholder="e.g. Patio 2, Family hall"
                maxLength={20}
                autoFocus
                value={label}
                onChange={(e) => {
                  setLabel(e.target.value);
                  setLabelError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  if (!label.trim()) return setLabelError("Give the table a name");
                  startAddOne(async () => {
                    const res = await addTables(slug, { branchId, label });
                    if (!res.ok) return void setLabelError(res.fieldErrors?.label ?? res.error);
                    setLabel("");
                    done(res);
                  });
                }}
              />
            </Field>
            <Button
              type="button"
              variant="secondary"
              className="sm:mt-[26px] sm:h-10"
              loading={addingOne}
              disabled={!label.trim()}
              onClick={() =>
                startAddOne(async () => {
                  const res = await addTables(slug, { branchId, label });
                  if (!res.ok) return void setLabelError(res.fieldErrors?.label ?? res.error);
                  setLabel("");
                  done(res);
                })
              }
            >
              <QrCode className="size-4" /> Generate QR
            </Button>
          </div>
        ) : (
          <button type="button" onClick={() => setNamed(true)} className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-brand hover:underline">
            <Plus className="size-3.5" /> Add a named table, like Patio 2 or Family hall
          </button>
        )}
      </form>

      {/* 2. The QR codes */}
      {tables.length > 0 && (
        <div className="animate-fade-up">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-medium">
              {tables.length === 1 ? "1 table QR code" : `${tables.length} table QR codes`}
            </p>
            <Button asChild size="sm">
              <a href={`/app/${slug}/tables/print?branch=${branchId}`} target="_blank" rel="noreferrer">
                <Printer className="size-3.5" /> Print all
              </a>
            </Button>
          </div>
          <ul className="grid max-h-[340px] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 xl:grid-cols-4">
            {tables.map((t) => (
              <li key={t.id} className="group relative rounded-xl border border-line bg-surface p-3 text-center">
                <div className="mx-auto w-full max-w-28 rounded-md bg-white p-2 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: t.svg }} />
                <p className="mt-2 truncate text-sm font-medium">{tableName(t.label)}</p>
                <div className="mt-1.5 flex justify-center gap-1">
                  <button
                    type="button"
                    onClick={() => downloadSvg(t.svg, `qr-${tableName(t.label).toLowerCase().replace(/\s+/g, "-")}`)}
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    <Download className="size-3.5" /> SVG
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${tableName(t.label)}`}
                    disabled={removing === t.id}
                    onClick={() => {
                      setRemoving(t.id);
                      startRemove(async () => {
                        const res = await deleteTable(slug, t.id);
                        setRemoving(null);
                        if (!res.ok) return void toast.error(res.error);
                        router.refresh();
                      });
                    }}
                    className="inline-flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Counter QR */}
      <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5">
        <div className="w-16 shrink-0 rounded-lg border border-line bg-white p-1.5 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Counter and takeaway QR</p>
          <p className="mt-0.5 text-[13px] text-muted">One extra QR for the counter, door or bags. It isn&apos;t tied to a table.</p>
        </div>
        <div className="flex flex-wrap gap-1">
          <Button asChild size="sm" variant="ghost">
            <a href={`/app/${slug}/qr`} target="_blank" rel="noreferrer">
              <Printer className="size-3.5" /> Poster
            </a>
          </Button>
          <Button size="sm" variant="ghost" onClick={() => downloadSvg(qrSvg, "regulars-qr")}>
            <Download className="size-3.5" /> SVG
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(guestUrl);
              toast.success("Guest link copied");
            }}
          >
            <Copy className="size-3.5" /> Link
          </Button>
        </div>
      </div>
      <p className="-mt-3 flex items-center gap-2 text-xs text-muted">
        <Smartphone className="size-3.5" /> Tip: scan one with your own phone now. You&apos;ll use it in the last step.
      </p>
    </div>
  );
}

function TeamStep({ slug }: { slug: string }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "staff">("staff");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ email: string; url: string }[]>([]);
  const [pending, startTransition] = useTransition();
  const valid = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email.trim());
  const liveError = touched && email.trim() && !valid ? "That doesn't look like an email address" : undefined;

  return (
    <>
      <StepCard>
        <form
          noValidate
          className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (!valid) return;
            startTransition(async () => {
              setError(null);
              const res = await inviteMember(slug, { email: email.trim(), role, branchId: "all" });
              if (res.ok) {
                setSent((s) => [{ email: email.trim(), url: res.data.url }, ...s]);
                setEmail("");
                setTouched(false);
                toast.success(res.data.emailed ? "Invitation emailed" : "Invitation created");
              } else setError(res.fieldErrors?.email ?? res.error);
            });
          }}
        >
          <Field label="Email" htmlFor="t-email" error={error ?? liveError}>
            <Input
              {...fieldAria("t-email", error ?? liveError)}
              type="email"
              placeholder="e.g. bilal@chaiandco.pk"
              leading={<Mail className="size-4" />}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              onBlur={() => setTouched(true)}
            />
          </Field>
          <Field label="Role" htmlFor="t-role">
            <Select
              id="t-role"
              value={role}
              onValueChange={(v) => setRole(v as "manager" | "staff")}
              options={[
                { value: "staff", label: "Cashier (staff)" },
                { value: "manager", label: "Manager" },
              ]}
            />
          </Field>
          <Button type="submit" loading={pending} disabled={!email.trim()} className="h-10">
            <Send className="size-4" /> Invite
          </Button>
        </form>
        {sent.length > 0 && (
          <ul className="mt-5 grid gap-2 border-t border-line pt-4">
            {sent.map((s) => (
              <li key={s.url} className="flex items-center gap-3 text-sm">
                <Check className="size-4 text-success" />
                <span className="min-w-0 flex-1 truncate">{s.email}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await navigator.clipboard.writeText(s.url);
                    toast.success("Invite link copied");
                  }}
                >
                  <Copy className="size-3.5" /> Copy link
                </Button>
              </li>
            ))}
          </ul>
        )}
      </StepCard>
    </>
  );
}

const CATEGORY_SUGGESTIONS = ["Chai & Coffee", "Breakfast", "Mains", "Desserts"];

function MenuStep({ slug, menu }: { slug: string; menu: Props["menu"] }) {
  const router = useRouter();
  // The first category starts open so there's always somewhere obvious to add a dish.
  const [open, setOpen] = useState<Set<string>>(() => new Set(menu[0] ? [menu[0].id] : []));
  const toggle = (id: string) =>
    setOpen((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const dishCount = menu.reduce((n, c) => n + c.items.length, 0);

  return (
    <>
      {/* Not built yet: shown so owners know it's coming, never clickable. */}
      <div aria-disabled="true" className="relative mb-6 flex cursor-not-allowed items-center gap-4 rounded-xl border border-dashed border-line-strong bg-surface-2/60 p-4">
        <span className="absolute -top-2.5 right-4 rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-white shadow-card">Live soon</span>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-surface text-subtle ring-1 ring-line">
          <FileUp className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted">Import your menu</p>
          <p className="text-[13px] text-subtle">Upload a photo, PDF or spreadsheet of your menu and we&apos;ll add every dish for you.</p>
        </div>
        <Button type="button" size="sm" variant="secondary" disabled tabIndex={-1}>
          Import
        </Button>
      </div>

      <div className="mb-3 flex items-center justify-between gap-3">
        <p className="text-sm font-medium">Your menu</p>
        {menu.length > 0 && (
          <p className="text-[13px] text-muted">
            {menu.length === 1 ? "1 category" : `${menu.length} categories`} · {dishCount === 1 ? "1 dish" : `${dishCount} dishes`}
          </p>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-line">
        {menu.map((c) => (
          <CategoryRow key={c.id} slug={slug} category={c} open={open.has(c.id)} onToggle={() => toggle(c.id)} onChanged={() => router.refresh()} />
        ))}
        <AddCategory
          slug={slug}
          first={menu.length === 0}
          onAdded={(id) => {
            setOpen((s) => new Set(s).add(id));
            router.refresh();
          }}
        />
      </div>

      <a href={`/app/${slug}/menu`} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
        Open the full menu builder for descriptions, labels and ordering <ExternalLink className="size-3.5" />
      </a>
    </>
  );
}

function CategoryRow({
  slug,
  category,
  open,
  onToggle,
  onChanged,
}: {
  slug: string;
  category: Props["menu"][number];
  open: boolean;
  onToggle: () => void;
  onChanged: () => void;
}) {
  const [removing, setRemoving] = useState<string | null>(null);
  const [, startRemove] = useTransition();
  const remove = (kind: "item" | "category", id: string) => {
    setRemoving(id);
    startRemove(async () => {
      const res = kind === "item" ? await deleteItem(slug, id) : await deleteCategory(slug, id);
      setRemoving(null);
      if (!res.ok) return void toast.error(res.error);
      onChanged();
    });
  };

  return (
    <div className="border-b border-line">
      <div className="flex items-center gap-2 pr-2">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-2/60">
          <ChevronRight className={cn("size-4 shrink-0 text-subtle transition-transform", open && "rotate-90")} />
          <span className="truncate font-medium">{category.name}</span>
          <span className="shrink-0 text-[13px] text-muted">{category.items.length === 1 ? "1 dish" : `${category.items.length} dishes`}</span>
        </button>
        {category.items.length === 0 && (
          <button
            type="button"
            aria-label={`Delete ${category.name}`}
            disabled={removing === category.id}
            onClick={() => remove("category", category.id)}
            className="flex size-8 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-40"
          >
            <Trash2 className="size-4" />
          </button>
        )}
      </div>

      {open && (
        <div className="animate-fade-up border-t border-line bg-surface-2/40 px-4 py-3">
          {category.items.length > 0 && (
            <ul className="mb-3 grid gap-1">
              {category.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 rounded-lg bg-surface px-2 py-1.5 ring-1 ring-line">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- small storage thumbnail, same as the menu builder
                    <img src={item.imageUrl} alt="" className="size-9 rounded-md object-cover" />
                  ) : (
                    <span className="flex size-9 items-center justify-center rounded-md bg-brand-soft text-brand">
                      <UtensilsCrossed className="size-4" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</span>
                  <span className="text-sm tabular-nums text-muted">{formatMoney(item.priceMinor)}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${item.name}`}
                    disabled={removing === item.id}
                    onClick={() => remove("item", item.id)}
                    className="flex size-8 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-danger disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <AddDish slug={slug} categoryId={category.id} featured={false} onAdded={onChanged} />
        </div>
      )}
    </div>
  );
}

function AddDish({ slug, categoryId, featured, onAdded }: { slug: string; categoryId: string; featured: boolean; onAdded: () => void }) {
  const [dish, setDish] = useState("");
  const [price, setPrice] = useState("");
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  // Errors show only after a submit attempt, so clearing the form after a save doesn't flag empty fields.
  const [tried, setTried] = useState(false);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const priceMinor = parseMoneyToMinor(price);
  const errors = {
    dish: tried && dish.trim().length < 2 ? "Name the dish" : undefined,
    price: tried && priceMinor === null ? "Enter a price like 450" : undefined,
  };
  const id = (k: string) => `m-${k}-${categoryId}`;

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    if (!MENU_IMAGE_TYPES.includes(file.type as (typeof MENU_IMAGE_TYPES)[number])) return void toast.error("Use a JPG, PNG or WebP photo");
    const resized = await resizeForUpload(file);
    if (resized.size > MENU_IMAGE_MAX_BYTES) return void toast.error("That photo is too large. Try one under 3 MB.");
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto({ file: resized, preview: URL.createObjectURL(resized) });
  };

  return (
    <form
      noValidate
      className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[auto_minmax(0,1fr)_140px_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (dish.trim().length < 2 || priceMinor === null) return;
        startTransition(async () => {
          const form = new FormData();
          form.set("data", JSON.stringify({ categoryId, name: dish, description: "", price, tags: [], isAvailable: true, isFeatured: featured }));
          if (photo) form.set("image", photo.file);
          const res = await saveItem(slug, null, form);
          if (!res.ok) return void toast.error(res.fieldErrors ? Object.values(res.fieldErrors)[0]! : res.error);
          toast.success(`${dish.trim()} added`);
          if (photo) URL.revokeObjectURL(photo.preview);
          setDish("");
          setPrice("");
          setPhoto(null);
          setTried(false);
          onAdded();
        });
      }}
    >
      <div
        className={cn(
          "relative size-10 overflow-hidden rounded-lg border bg-surface transition-colors",
          photo ? "border-line" : "border-dashed border-line-strong hover:border-brand",
        )}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void pickFile(e.dataTransfer.files?.[0]);
        }}
      >
        {photo ? (
          <button
            type="button"
            aria-label="Remove photo"
            title="Remove photo"
            onClick={() => {
              URL.revokeObjectURL(photo.preview);
              setPhoto(null);
            }}
            className="group size-full"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview, not optimisable */}
            <img src={photo.preview} alt="" className="size-full object-cover" />
            <span className="absolute inset-0 hidden items-center justify-center bg-ink/50 text-white group-hover:flex">
              <X className="size-4" />
            </span>
          </button>
        ) : (
          <button type="button" aria-label="Add a photo" title="Add a photo (optional)" onClick={() => fileRef.current?.click()} className="flex size-full items-center justify-center text-subtle hover:text-brand">
            <ImagePlus className="size-4" />
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept={MENU_IMAGE_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            void pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>
      <Field label="Dish" htmlFor={id("dish")} error={errors.dish} className="[&>label]:sr-only">
        <Input {...fieldAria(id("dish"), errors.dish)} placeholder="Dish name, e.g. Karak chai" maxLength={80} value={dish} onChange={(e) => setDish(e.target.value)} />
      </Field>
      <Field label="Price" htmlFor={id("price")} error={errors.price} className="col-start-2 sm:col-start-auto [&>label]:sr-only">
        <NumericInput
          {...fieldAria(id("price"), errors.price)}
          kind="money"
          leading={<span className="text-xs font-medium">Rs</span>}
          placeholder="e.g. 250"
          value={price}
          onValueChange={setPrice}
        />
      </Field>
      <Button type="submit" variant="secondary" loading={pending} className="col-start-2 h-10 sm:col-start-auto">
        <Plus className="size-4" /> Add dish
      </Button>
    </form>
  );
}

function AddCategory({ slug, first, onAdded }: { slug: string; first: boolean; onAdded: (id: string) => void }) {
  const [adding, setAdding] = useState(first);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = (value: string) => {
    if (value.trim().length < 2) return setError("Name the category, e.g. Chai & Coffee");
    startTransition(async () => {
      const res = await saveCategory(slug, null, { name: value.trim(), description: "" });
      if (!res.ok) return void setError(res.fieldErrors?.name ?? res.error);
      toast.success(`${value.trim()} added`);
      setName("");
      setError(null);
      setAdding(false);
      onAdded(res.data.id);
    });
  };

  if (!adding && !first) {
    return (
      <button type="button" onClick={() => setAdding(true)} className="flex w-full items-center gap-2 px-4 py-3 text-sm font-medium text-brand transition-colors hover:bg-brand-soft/40">
        <Plus className="size-4" /> Add a category
      </button>
    );
  }

  return (
    <form
      noValidate
      className="grid gap-3 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(name);
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <Field label={first ? "Start with a category" : "New category"} htmlFor="m-cat" error={error ?? undefined}>
          <Input
            {...fieldAria("m-cat", error ?? undefined)}
            placeholder="e.g. Chai & Coffee"
            maxLength={60}
            autoFocus={!first}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
        </Field>
        <div className="mt-[26px] flex gap-1">
          <Button type="submit" variant="secondary" loading={pending} className="h-10">
            <Plus className="size-4" /> Add
          </Button>
          {!first && (
            <Button type="button" variant="ghost" className="h-10" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          )}
        </div>
      </div>
      {first && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[13px] text-muted">Quick start:</span>
          {CATEGORY_SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={pending}
              onClick={() => save(s)}
              className="rounded-full border border-line px-3 py-1 text-xs font-medium text-muted transition-colors hover:border-brand hover:text-brand"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

function FirstStampStep({ slug, guestUrl }: { slug: string; guestUrl: string }) {
  const steps = [
    { icon: Smartphone, title: "Join as a guest", body: "Scan your QR (or open the guest page) on your phone and enter your number." },
    { icon: Copy, title: "Note your 4-digit code", body: "Your phone now shows a code, just like your guests will see." },
    { icon: Stamp, title: "Stamp it at the till", body: "Open the stamp screen, type the code and a bill amount. Watch your phone fill a stamp." },
  ];
  return (
    <>
      <StepCard>
        <ol className="grid gap-5">
          {steps.map(({ icon: Icon, title, body }, i) => (
            <li key={title} className="flex gap-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                <Icon className="size-4" />
              </span>
              <div>
                <p className="font-medium">
                  {i + 1}. {title}
                </p>
                <p className="mt-0.5 text-sm text-muted">{body}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-wrap gap-2 border-t border-line pt-5">
          <Button asChild variant="secondary">
            <a href={guestUrl} target="_blank" rel="noreferrer">
              <ExternalLink className="size-4" /> Open guest page
            </a>
          </Button>
          <Button asChild>
            <a href={`/app/${slug}/stamp`} target="_blank" rel="noreferrer">
              <Stamp className="size-4" /> Open stamp screen
            </a>
          </Button>
        </div>
      </StepCard>
    </>
  );
}
