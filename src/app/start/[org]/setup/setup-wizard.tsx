"use client";

import { ArrowLeft, ArrowRight, Check, Copy, Download, ExternalLink, Mail, Printer, Send, Smartphone, Stamp, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { updateBranch } from "@/app/app/[org]/branches/actions";
import { saveCategory, saveItem } from "@/app/app/[org]/menu/actions";
import { ProgramForm } from "@/app/app/[org]/setup/program-form";
import { inviteMember } from "@/app/app/[org]/team/actions";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Card, Notice } from "@/components/ui/misc";
import { NumericInput } from "@/components/ui/numeric-input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { formatMoney, parseMoneyToMinor } from "@/lib/format";
import { SETUP_COPY, SETUP_STEPS, type SetupStep } from "@/lib/setup/steps";
import { cn } from "@/lib/utils";
import { CITIES } from "@/lib/validation/auth";
import { branchSchema } from "@/lib/validation/branch";
import type { ProgramInput } from "@/lib/validation/loyalty";
import { finishSetup, goToStep } from "../actions";

interface Props {
  slug: string;
  step: SetupStep;
  done: Record<SetupStep, boolean>;
  restaurantName: string;
  guestUrl: string;
  qrSvg: string;
  program: ProgramInput | null;
  branch: { id: string; name: string; address: string; city: string; googleMapsUrl: string };
  hasCategories: boolean;
}

export function SetupWizard(props: Props) {
  const { slug, step, done } = props;
  const router = useRouter();
  const [navigating, startNav] = useTransition();
  const [finishing, startFinish] = useTransition();
  const index = SETUP_STEPS.indexOf(step);
  const isLast = index === SETUP_STEPS.length - 1;
  const doneCount = SETUP_STEPS.filter((s) => done[s]).length;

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

  return (
    <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-8 sm:py-10 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* Rail */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-center gap-3">
          <LogoMark className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{props.restaurantName}</p>
            <p className="text-xs text-muted">
              Step {index + 1} of {SETUP_STEPS.length} · {doneCount} done
            </p>
          </div>
        </div>
        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${((index + 1) / SETUP_STEPS.length) * 100}%` }} />
        </div>
        <ol className="mt-5 hidden gap-1 lg:grid">
          {SETUP_STEPS.map((s, i) => {
            const current = s === step;
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => !current && go(s)}
                  disabled={navigating}
                  aria-current={current ? "step" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm transition-colors",
                    current ? "bg-surface font-medium shadow-card ring-1 ring-line" : "text-muted hover:bg-surface-2 hover:text-ink",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      done[s] ? "bg-brand text-brand-ink" : current ? "bg-brand-soft text-brand ring-2 ring-brand/30" : "bg-surface-2 text-subtle",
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
        <Link href={`/app/${slug}`} className="mt-6 hidden text-[13px] font-medium text-muted hover:text-ink lg:block">
          Save and finish later
        </Link>
      </aside>

      {/* Step */}
      <section key={step} className="min-w-0 animate-fade-up">
        <p className="text-sm font-medium text-brand">Step {index + 1}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{SETUP_COPY[step].title}</h1>

        <div className="mt-6">
          {step === "card" && (
            <>
              <p className="-mt-3 mb-6 text-muted">One simple rule your guests can&apos;t forget. You can change it anytime.</p>
              <ProgramForm
                slug={slug}
                restaurantName={props.restaurantName}
                isLive
                guestUrl={props.guestUrl}
                qrSvg={props.qrSvg}
                initial={props.program}
                embedded={{ onSaved: next, submitLabel: props.program ? "Save and continue" : "Create card and continue" }}
              />
            </>
          )}
          {step === "details" && <DetailsStep slug={slug} branch={props.branch} onDone={next} />}
          {step === "qr" && <QrStep slug={slug} guestUrl={props.guestUrl} qrSvg={props.qrSvg} />}
          {step === "team" && <TeamStep slug={slug} />}
          {step === "menu" && <MenuStep slug={slug} hasCategories={props.hasCategories} onDone={next} />}
          {step === "first-stamp" && <FirstStampStep slug={slug} guestUrl={props.guestUrl} />}
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-6">
          <Button variant="ghost" disabled={index === 0 || navigating} onClick={() => go(SETUP_STEPS[index - 1]!)}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <div className="flex flex-wrap items-center gap-2">
            {!isLast && (
              <Button variant="ghost" disabled={navigating} onClick={next}>
                Skip this step
              </Button>
            )}
            {(step === "qr" || step === "team" || isLast || done[step]) && (
              <Button loading={navigating || finishing} onClick={next}>
                {isLast ? "Finish setup" : "Continue"} {!isLast && <ArrowRight className="size-4" />}
              </Button>
            )}
          </div>
        </div>
        <Link href={`/app/${slug}`} className="mt-4 block text-center text-[13px] font-medium text-muted hover:text-ink lg:hidden">
          Save and finish later
        </Link>
      </section>
    </div>
  );
}

/* --------------------------------------------------------------------------- */

function StepCard({ children, className }: { children: ReactNode; className?: string }) {
  return <Card className={cn("p-5 sm:p-6", className)}>{children}</Card>;
}

function DetailsStep({ slug, branch, onDone }: { slug: string; branch: Props["branch"]; onDone: () => void }) {
  const [values, setValues] = useState({
    name: branch.name,
    address: branch.address,
    city: (CITIES.some((c) => c.value === branch.city) ? branch.city : "Lahore") as (typeof CITIES)[number]["value"],
    googleMapsUrl: branch.googleMapsUrl,
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [pending, startTransition] = useTransition();
  const live = branchSchema.safeParse(values);
  const liveErrors: Record<string, string> = {};
  if (!live.success) for (const i of live.error.issues) liveErrors[String(i.path[0])] ??= i.message;
  const addressMissing = touched.address && !values.address.trim() ? "Add your street address so guests can find you" : undefined;
  const err = (k: string) => (k === "address" ? (addressMissing ?? (touched[k] ? liveErrors[k] : undefined)) : touched[k] ? liveErrors[k] : undefined);
  const set = (k: keyof typeof values, v: string) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <>
      <p className="-mt-3 mb-6 text-muted">Shown on your guests&apos; loyalty card, with a tap for directions.</p>
      <StepCard>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched({ name: true, address: true, googleMapsUrl: true });
            if (!live.success || !values.address.trim()) return;
            startTransition(async () => {
              const res = await updateBranch(slug, branch.id, { ...values, isActive: true });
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
          <div className="flex justify-end">
            <Button type="submit" size="lg" loading={pending}>
              Save and continue <ArrowRight className="size-4" />
            </Button>
          </div>
        </form>
      </StepCard>
    </>
  );
}

function QrStep({ slug, guestUrl, qrSvg }: { slug: string; guestUrl: string; qrSvg: string }) {
  const download = () => {
    const href = URL.createObjectURL(new Blob([qrSvg], { type: "image/svg+xml" }));
    Object.assign(document.createElement("a"), { href, download: "regulars-qr.svg" }).click();
    URL.revokeObjectURL(href);
  };
  return (
    <>
      <p className="-mt-3 mb-6 text-muted">Put it on every table and at the counter. Guests scan, enter their number, and they&apos;re in.</p>
      <StepCard className="grid items-center gap-6 sm:grid-cols-[200px_minmax(0,1fr)]">
        <div className="mx-auto w-44 rounded-xl border border-line bg-white p-4 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: qrSvg }} />
        <div className="grid gap-3">
          <Button asChild size="lg">
            <a href={`/app/${slug}/qr`} target="_blank" rel="noreferrer">
              <Printer className="size-4" /> Open printable poster
            </a>
          </Button>
          <Button variant="secondary" onClick={download}>
            <Download className="size-4" /> Download QR (SVG) for your own design
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await navigator.clipboard.writeText(guestUrl);
              toast.success("Guest link copied");
            }}
          >
            <Copy className="size-4" /> Copy guest link
          </Button>
          <p className="flex items-center gap-2 text-xs text-muted">
            <Smartphone className="size-3.5" /> Tip: scan it with your own phone now. You&apos;ll use it in the last step.
          </p>
        </div>
      </StepCard>
    </>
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
      <p className="-mt-3 mb-6 text-muted">Each cashier signs in with their own email, so every stamp is tracked to a person. You can do this later from Team.</p>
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

function MenuStep({ slug, hasCategories, onDone }: { slug: string; hasCategories: boolean; onDone: () => void }) {
  const [category, setCategory] = useState("");
  const [dish, setDish] = useState("");
  const [price, setPrice] = useState("");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [added, setAdded] = useState<{ name: string; priceMinor: number }[]>([]);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const priceMinor = parseMoneyToMinor(price);
  const errors = {
    category: !categoryId && touched.category && category.trim().length < 2 ? "Name the category, e.g. Chai" : undefined,
    dish: touched.dish && dish.trim().length < 2 ? "Name the dish" : undefined,
    price: touched.price && priceMinor === null ? "Enter a price like 450" : undefined,
  };

  return (
    <>
      <p className="-mt-3 mb-6 text-muted">
        Start with a few favourites. You can add photos, labels and more categories in the full menu builder anytime.
      </p>
      <StepCard>
        {hasCategories && added.length === 0 && (
          <Notice tone="brand" className="mb-4">
            You already have a menu. Add more here or{" "}
            <a href={`/app/${slug}/menu`} target="_blank" rel="noreferrer" className="font-medium underline underline-offset-2">
              open the menu builder
            </a>
            .
          </Notice>
        )}
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched({ category: true, dish: true, price: true });
            if ((!categoryId && category.trim().length < 2) || dish.trim().length < 2 || priceMinor === null) return;
            startTransition(async () => {
              let catId = categoryId;
              if (!catId) {
                const res = await saveCategory(slug, null, { name: category, description: "" });
                if (!res.ok) return void toast.error(res.error);
                catId = res.data.id;
                setCategoryId(catId);
              }
              const form = new FormData();
              form.set(
                "data",
                JSON.stringify({ categoryId: catId, name: dish, description: "", price, tags: [], isAvailable: true, isFeatured: added.length === 0 }),
              );
              const res = await saveItem(slug, null, form);
              if (!res.ok) return void toast.error(res.fieldErrors ? Object.values(res.fieldErrors)[0]! : res.error);
              setAdded((a) => [...a, { name: dish.trim(), priceMinor: priceMinor! }]);
              setDish("");
              setPrice("");
              setTouched({});
              toast.success(`${dish.trim()} added`);
            });
          }}
        >
          <Field label="Category" htmlFor="m-cat" error={errors.category} hint={categoryId ? "Adding dishes to this category." : undefined}>
            <Input
              {...fieldAria("m-cat", errors.category, !!categoryId)}
              placeholder="e.g. Chai & Coffee"
              maxLength={60}
              value={category}
              disabled={!!categoryId}
              onChange={(e) => setCategory(e.target.value)}
              onBlur={() => setTouched((t) => ({ ...t, category: true }))}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px_auto] sm:items-end">
            <Field label="Dish" htmlFor="m-dish" error={errors.dish}>
              <Input
                {...fieldAria("m-dish", errors.dish)}
                placeholder="e.g. Karak chai"
                maxLength={80}
                value={dish}
                onChange={(e) => setDish(e.target.value)}
                onBlur={() => setTouched((t) => ({ ...t, dish: true }))}
              />
            </Field>
            <Field label="Price" htmlFor="m-price" error={errors.price}>
              <NumericInput
                {...fieldAria("m-price", errors.price)}
                kind="money"
                leading={<span className="text-xs font-medium">Rs</span>}
                placeholder="250"
                value={price}
                onValueChange={setPrice}
                onBlur={() => setTouched((t) => ({ ...t, price: true }))}
              />
            </Field>
            <Button type="submit" variant="secondary" loading={pending} className="h-10">
              Add dish
            </Button>
          </div>
        </form>
        {added.length > 0 && (
          <ul className="mt-5 grid gap-2 border-t border-line pt-4">
            {added.map((a, i) => (
              <li key={`${a.name}-${i}`} className="flex items-center gap-3 text-sm">
                <UtensilsCrossed className="size-4 text-brand" />
                <span className="flex-1">{a.name}</span>
                <span className="tabular-nums text-muted">{formatMoney(a.priceMinor)}</span>
              </li>
            ))}
          </ul>
        )}
      </StepCard>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <a href={`/app/${slug}/menu`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-brand hover:underline">
          Open the full menu builder <ExternalLink className="size-3.5" />
        </a>
        {(added.length > 0 || hasCategories) && (
          <Button onClick={onDone}>
            Continue <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </>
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
      <p className="-mt-3 mb-6 text-muted">Try the whole loop once on yourself. It takes a minute and you&apos;ll know exactly what guests see.</p>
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
