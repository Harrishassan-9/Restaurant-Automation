"use client";

import { ImagePlus, LogOut, Palette, Trash2 } from "lucide-react";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, fieldAria } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PhoneInput } from "@/components/ui/phone-input";
import { Badge, Card } from "@/components/ui/misc";
import { SaveButton, useDirtyForm } from "@/components/ui/save-button";
import { Select } from "@/components/ui/select";
import { ThemePicker } from "@/components/ui/theme-toggle";
import { toast } from "@/components/ui/toaster";
import type { ActionResult } from "@/lib/action-result";
import { logoColor } from "@/lib/brand-color";
import { menuImageUrl, resizeForUpload } from "@/lib/menu-image";
import { cn, initials, omit } from "@/lib/utils";
import { CITIES } from "@/lib/validation/auth";
import { MENU_IMAGE_MAX_BYTES, MENU_IMAGE_TYPES } from "@/lib/validation/menu";
import { matchLogoColor, updateLogo, updateProfile, updateRestaurant } from "./actions";

interface Props {
  slug: string;
  role: string;
  profile: { fullName: string; phone: string; email: string };
  restaurant: { name: string; city: string; phone: string; slug: string; logoPath: string | null };
}

export function SettingsForms({ slug, role, profile, restaurant }: Props) {
  const isOwner = role === "owner";
  return (
    <div className="grid gap-6 animate-fade-up">
      <Section title="Your profile" description="How your team sees you. You sign in with your email, no password.">
        <ProfileForm slug={slug} initial={profile} />
      </Section>

      <Section
        title="Restaurant"
        description={isOwner ? "Shown to guests on their loyalty card." : "Only the owner can change these details."}
        aside={<Badge className="capitalize">{role}</Badge>}
      >
        <div className="grid gap-6">
          <LogoField slug={slug} name={restaurant.name} initialPath={restaurant.logoPath} disabled={!isOwner} />
          <RestaurantForm slug={slug} initial={restaurant} disabled={!isOwner} />
        </div>
      </Section>

      <Section title="Appearance" description="Light, dark, or follow this device. The sun and moon button in the sidebar switches in one click.">
        <ThemePicker />
      </Section>

      <Section title="Session" description="Sign out of Regulars on this device.">
        <Button variant="secondary" onClick={() => void signOut()}>
          <LogOut className="size-4" /> Sign out
        </Button>
      </Section>
    </div>
  );
}

function Section({ title, description, aside, children }: { title: string; description: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card className="grid gap-6 p-6 md:grid-cols-[260px_minmax(0,1fr)]">
      <div>
        <div className="flex items-center gap-2">
          <p className="font-semibold">{title}</p>
          {aside}
        </div>
        <p className="mt-1 text-sm text-muted">{description}</p>
      </div>
      <div>{children}</div>
    </Card>
  );
}

/** Runs a save action; on success the form's current values become the saved baseline. */
function useSave(markSaved: () => void) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, startTransition] = useTransition();
  const save = (fn: () => Promise<ActionResult<null>>) =>
    startTransition(async () => {
      const result = await fn();
      if (result.ok) {
        setErrors({});
        markSaved();
      } else {
        setErrors(result.fieldErrors ?? {});
        if (!result.fieldErrors) toast.error(result.error);
      }
    });
  return { errors, setErrors, pending, save };
}

function ProfileForm({ slug, initial }: { slug: string; initial: Props["profile"] }) {
  const form = useDirtyForm({ fullName: initial.fullName, phone: initial.phone });
  const { errors, setErrors, pending, save } = useSave(form.markSaved);
  const change = (key: "fullName" | "phone", value: string) => {
    form.set(key, value);
    setErrors((e) => omit(e, key));
  };

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(() => updateProfile(slug, form.values));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName" error={errors.fullName}>
          <Input {...fieldAria("fullName", errors.fullName)} placeholder="e.g. Ayesha Khan" maxLength={120} value={form.values.fullName} onChange={(e) => change("fullName", e.target.value)} />
        </Field>
        <Field label="Mobile number" htmlFor="phone" optional error={errors.phone}>
          <PhoneInput {...fieldAria("phone", errors.phone)} invalid={!!errors.phone} maxLength={16} value={form.values.phone} onValueChange={(v) => change("phone", v)} />
        </Field>
      </div>
      <Field label="Work email" htmlFor="email" hint="Contact support to change the email you sign in with.">
        <Input id="email" value={initial.email} disabled />
      </Field>
      <FormFooter dirty={form.dirty} justSaved={form.justSaved} pending={pending} onReset={form.reset} />
    </form>
  );
}

function RestaurantForm({ slug, initial, disabled }: { slug: string; initial: Props["restaurant"]; disabled: boolean }) {
  const form = useDirtyForm({ restaurantName: initial.name, city: initial.city, phone: initial.phone });
  const { errors, setErrors, pending, save } = useSave(form.markSaved);
  const change = (key: "restaurantName" | "city" | "phone", value: string) => {
    form.set(key, value);
    setErrors((e) => omit(e, key));
  };
  const cityOptions: { value: string; label: string }[] = CITIES.map((c) => ({ value: c.value, label: c.value }));
  if (!cityOptions.some((c) => c.value === form.values.city)) cityOptions.push({ value: form.values.city, label: form.values.city });

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save(() => updateRestaurant(slug, form.values));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Restaurant name" htmlFor="restaurantName" error={errors.restaurantName}>
          <Input
            {...fieldAria("restaurantName", errors.restaurantName)}
            placeholder="e.g. Chai & Co."
            maxLength={80}
            value={form.values.restaurantName}
            disabled={disabled}
            onChange={(e) => change("restaurantName", e.target.value)}
          />
        </Field>
        <Field label="City" htmlFor="city" error={errors.city}>
          <Select id="city" value={form.values.city} onValueChange={(v) => change("city", v)} options={cityOptions} disabled={disabled} />
        </Field>
        <Field label="Restaurant phone" htmlFor="rphone" optional error={errors.phone}>
          <PhoneInput
            {...fieldAria("rphone", errors.phone)}
            invalid={!!errors.phone}
            maxLength={16}
            value={form.values.phone}
            disabled={disabled}
            onValueChange={(v) => change("phone", v)}
          />
        </Field>
        <Field label="Dashboard address" htmlFor="slug" hint="Used in your dashboard links.">
          <Input id="slug" value={`/app/${initial.slug}`} disabled />
        </Field>
      </div>
      {!disabled && <FormFooter dirty={form.dirty} justSaved={form.justSaved} pending={pending} onReset={form.reset} />}
    </form>
  );
}

function FormFooter({ dirty, justSaved, pending, onReset }: { dirty: boolean; justSaved: boolean; pending: boolean; onReset: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <SaveButton dirty={dirty} justSaved={justSaved} loading={pending} />
      {dirty && !pending && (
        <button type="button" onClick={onReset} className="text-sm text-muted transition-colors hover:text-ink animate-[fade-in_0.2s]">
          Discard changes
        </button>
      )}
    </div>
  );
}

export function LogoField({ slug, name, initialPath, disabled }: { slug: string; name: string; initialPath: string | null; disabled: boolean }) {
  const [path, setPath] = useState(initialPath);
  const [pending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);
  const url = menuImageUrl(path);

  const send = (form: FormData, success: string) =>
    startTransition(async () => {
      const res = await updateLogo(slug, form);
      if (!res.ok) return void toast.error(res.error);
      setPath(res.data.path);
      toast.success(success);
    });

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!MENU_IMAGE_TYPES.includes(file.type as (typeof MENU_IMAGE_TYPES)[number])) return void toast.error("Use a JPG, PNG or WebP image");
    const resized = await resizeForUpload(file, 512);
    if (resized.size > MENU_IMAGE_MAX_BYTES) return void toast.error("That image is too large. Try one under 3 MB.");
    const form = new FormData();
    form.set("logo", resized);
    const color = await logoColor(file);
    if (color) form.set("color", color);
    send(form, color ? "Logo saved. Your loyalty card now uses its colour." : "Logo saved");
  };

  const matchColor = () =>
    startTransition(async () => {
      const blob = url ? await fetch(url).then((r) => (r.ok ? r.blob() : null)).catch(() => null) : null;
      const color = blob ? await logoColor(blob) : null;
      if (!color) return void toast.error("This logo has no clear colour, so the card keeps its current one.");
      const res = await matchLogoColor(slug, color);
      if (res.ok) toast.success("Your loyalty card now uses your logo's colour.");
      else toast.error(res.error);
    });

  return (
    <div className="flex items-center gap-4">
      <div className={cn("flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl", url ? "border border-line bg-surface" : "bg-brand text-lg font-semibold text-brand-ink")}>
        {/* eslint-disable-next-line @next/next/no-img-element -- storage URL, same as menu photos */}
        {url ? <img src={url} alt={`${name} logo`} className="size-full object-cover" /> : initials(name)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">Logo</p>
        <p className="text-[13px] text-muted">Guests see it when they scan your QR. Square works best, JPG, PNG or WebP.</p>
        {!disabled && (
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="secondary" loading={pending} onClick={() => fileRef.current?.click()}>
              <ImagePlus className="size-3.5" /> {url ? "Replace logo" : "Upload logo"}
            </Button>
            {url && (
              <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={matchColor}>
                <Palette className="size-3.5" /> Match card to logo
              </Button>
            )}
            {url && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={pending}
                onClick={() => {
                  const form = new FormData();
                  form.set("remove", "1");
                  send(form, "Logo removed");
                }}
              >
                <Trash2 className="size-3.5" /> Remove
              </Button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={MENU_IMAGE_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
