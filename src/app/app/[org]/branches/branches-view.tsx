"use client";

import { ExternalLink, Lock, MapPin, Pencil, Plus, QrCode, Sparkles, Stamp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/misc";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { pluralize } from "@/lib/format";
import { cn, omit } from "@/lib/utils";
import { CITIES } from "@/lib/validation/auth";
import { branchSchema, type BranchInput } from "@/lib/validation/branch";
import { setActiveBranch } from "../_shell/actions";
import { createBranch, updateBranch } from "./actions";

export interface BranchRow {
  id: string;
  name: string;
  address: string;
  city: string;
  googleMapsUrl: string;
  googleReviewUrl: string;
  isActive: boolean;
  visits30d: number;
  isCurrent: boolean;
}

interface Props {
  slug: string;
  branches: BranchRow[];
  atLimit: boolean;
  isPro: boolean;
}

export function BranchesView({ slug, branches, atLimit, isPro }: Props) {
  const [editing, setEditing] = useState<BranchRow | "new" | null>(null);
  const [upsell, setUpsell] = useState(false);
  const [switching, startSwitch] = useTransition();
  const router = useRouter();

  const openFor = (branch: BranchRow, path: "qr" | "stamp") =>
    startSwitch(async () => {
      if (!branch.isCurrent) {
        const res = await setActiveBranch(slug, branch.id);
        if (!res.ok) return void toast.error(res.error);
      }
      router.push(`/app/${slug}/${path}`);
    });

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Branches"
        description="Each branch gets its own QR poster. Stamps are shared, so guests can collect at any of your branches."
        actions={
          <Button onClick={() => (atLimit ? setUpsell(true) : setEditing("new"))}>
            {atLimit ? <Lock className="size-4" /> : <Plus className="size-4" />} Add branch
          </Button>
        }
      />

      <div className="grid gap-4 md:grid-cols-2">
        {branches.map((b) => (
          <Card key={b.id} className={cn("flex flex-col p-5", !b.isActive && "opacity-70")}>
            <div className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-brand">
                <MapPin className="size-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  <span className="truncate">{b.name}</span>
                  {!b.isActive ? <Badge>Closed</Badge> : b.isCurrent && branches.filter((x) => x.isActive).length > 1 ? <Badge tone="brand">Working here</Badge> : null}
                </p>
                <p className="mt-0.5 truncate text-sm text-muted">{[b.address, b.city].filter(Boolean).join(", ") || "No address yet"}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Edit ${b.name}`} onClick={() => setEditing(b)}>
                <Pencil className="size-4" />
              </Button>
            </div>
            <div className="mt-4 flex items-center gap-4 border-t border-line pt-4 text-[13px] text-muted">
              <span className="tabular-nums">{pluralize(b.visits30d, "visit")} in 30 days</span>
              {b.googleMapsUrl && (
                <a href={b.googleMapsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">
                  Map <ExternalLink className="size-3" />
                </a>
              )}
            </div>
            {b.isActive && (
              <div className="mt-4 flex gap-2">
                <Button variant="secondary" size="sm" disabled={switching} onClick={() => openFor(b, "qr")}>
                  <QrCode className="size-3.5" /> QR poster
                </Button>
                <Button variant="ghost" size="sm" disabled={switching} onClick={() => openFor(b, "stamp")}>
                  <Stamp className="size-3.5" /> Stamp here
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        {editing !== null && (
          <DialogContent
            title={editing === "new" ? "Add a branch" : `Edit ${editing.name}`}
            description={editing === "new" ? "You'll get a QR poster for it straight away." : "Guests see the branch name on their card."}
          >
            <BranchForm
              key={editing === "new" ? "new" : editing.id}
              slug={slug}
              branch={editing === "new" ? null : editing}
              onDone={() => setEditing(null)}
              onLimit={() => {
                setEditing(null);
                setUpsell(true);
              }}
            />
          </DialogContent>
        )}
      </Dialog>

      <Dialog open={upsell} onOpenChange={setUpsell}>
        <DialogContent title="More branches come with Pro" description="Run every branch from one dashboard, each with its own QR poster and stamp screen.">
          <ul className="grid gap-2 text-sm text-muted">
            <li>• Unlimited branches and team members</li>
            <li>• Guests collect stamps at any branch</li>
            <li>• Per-branch visit numbers</li>
          </ul>
          <div className="mt-6 flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Not now</Button>
            </DialogClose>
            {!isPro && (
              <Button asChild>
                <Link href={`/app/${slug}/billing`}>
                  <Sparkles className="size-4" /> Go live · $199/month
                </Link>
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const cityOptions = CITIES.map((c) => ({ value: c.value, label: c.value }));

function BranchForm({
  slug,
  branch,
  onDone,
  onLimit,
}: {
  slug: string;
  branch: BranchRow | null;
  onDone: () => void;
  onLimit: () => void;
}) {
  const [values, setValues] = useState<BranchInput>({
    name: branch?.name ?? "",
    address: branch?.address ?? "",
    city: (branch?.city as BranchInput["city"]) || "Lahore",
    googleMapsUrl: branch?.googleMapsUrl ?? "",
    googleReviewUrl: branch?.googleReviewUrl ?? "",
  });
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Live checks: a field shows its problem once the user has left it.
  const parsed = branchSchema.safeParse(values);
  const liveErrors: Record<string, string> = {};
  if (!parsed.success) for (const i of parsed.error.issues) liveErrors[String(i.path[0])] ??= i.message;
  const errorFor = (k: keyof BranchInput) => serverErrors[k] ?? (touched[k] ? liveErrors[k] : undefined);

  const set = (k: keyof BranchInput, v: string) => {
    setValues((s) => ({ ...s, [k]: v }));
    setServerErrors((e) => omit(e, k));
    setError(null);
  };

  const save = (isActive = branch?.isActive ?? true) =>
    startTransition(async () => {
      const res = branch ? await updateBranch(slug, branch.id, { ...values, isActive }) : await createBranch(slug, values);
      if (res.ok) {
        toast.success(branch ? (isActive !== branch.isActive ? (isActive ? "Branch reopened" : "Branch closed") : "Branch saved") : "Branch added");
        onDone();
      } else if (res.code === "branch_limit") {
        onLimit();
      } else {
        setServerErrors(res.fieldErrors ?? {});
        if (!res.fieldErrors) setError(res.error);
      }
    });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched({ name: true, address: true, city: true, googleMapsUrl: true, googleReviewUrl: true });
        if (parsed.success) save();
      }}
    >
      <Field label="Branch name" htmlFor="b-name" error={errorFor("name")}>
        <Input
          {...fieldAria("b-name", errorFor("name"))}
          placeholder="e.g. F-7 Markaz"
          maxLength={80}
          autoFocus
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, name: true }))}
        />
      </Field>
      <Field label="Address" htmlFor="b-address" optional error={errorFor("address")}>
        <Input
          {...fieldAria("b-address", errorFor("address"))}
          placeholder="e.g. Shop 12, Jinnah Super Market"
          maxLength={200}
          value={values.address}
          onChange={(e) => set("address", e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, address: true }))}
        />
      </Field>
      <Field label="City" htmlFor="b-city" error={errorFor("city")}>
        <Select id="b-city" value={values.city} onValueChange={(v) => set("city", v)} options={cityOptions} />
      </Field>
      <Field
        label="Google Maps link"
        htmlFor="b-maps"
        optional
        error={errorFor("googleMapsUrl")}
        success={values.googleMapsUrl && !liveErrors.googleMapsUrl ? "Guests can tap through to directions" : undefined}
        hint="In Google Maps: Share → Copy link"
      >
        <Input
          {...fieldAria("b-maps", errorFor("googleMapsUrl"), true)}
          type="url"
          placeholder="https://maps.app.goo.gl/…"
          value={values.googleMapsUrl}
          onChange={(e) => set("googleMapsUrl", e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, googleMapsUrl: true }))}
        />
      </Field>
      <Field
        label="Google review link"
        htmlFor="b-review"
        optional
        error={errorFor("googleReviewUrl")}
        hint="Google Business Profile → Ask for reviews → copy link. Happy guests get a one-tap review button."
      >
        <Input
          {...fieldAria("b-review", errorFor("googleReviewUrl"), true)}
          type="url"
          placeholder="https://g.page/r/…/review"
          value={values.googleReviewUrl}
          onChange={(e) => set("googleReviewUrl", e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, googleReviewUrl: true }))}
        />
      </Field>
      {error && <Notice>{error}</Notice>}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        {branch ? (
          <Button type="button" variant="ghost" size="sm" className={branch.isActive ? "text-danger" : undefined} disabled={pending} onClick={() => save(!branch.isActive)}>
            {branch.isActive ? "Close this branch" : "Reopen branch"}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" loading={pending}>
            {branch ? "Save branch" : "Add branch"}
          </Button>
        </div>
      </div>
    </form>
  );
}
