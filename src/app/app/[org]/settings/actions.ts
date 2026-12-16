"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { normalizePhone } from "@/lib/phone";
import { getRequestId } from "@/lib/request";
import { DEFAULT_BRAND_COLOR, readableBrandColor } from "@/lib/brand-color";
import { randomUUID } from "node:crypto";
import { sniffImage } from "@/lib/image-sniff";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { restaurantDetailsSchema } from "@/lib/validation/auth";
import { MENU_IMAGE_MAX_BYTES, MENU_IMAGE_TYPES } from "@/lib/validation/menu";
import { rewardSettingsSchema, taxSettingsSchema, type RewardSettingsInput, type TaxSettingsInput } from "@/lib/validation/settings";

const log = createLogger("settings");

const phoneField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    if (!v) return null;
    const e164 = normalizePhone(v);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Enter a valid mobile number, e.g. 0300 1234567" });
      return z.NEVER;
    }
    return e164;
  });

export async function updateProfile(slug: string, input: { fullName: string; phone: string }): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  const parsed = z.object({ fullName: z.string().trim().min(2, "Enter your full name").max(120), phone: phoneField }).safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ full_name: parsed.data.fullName, phone: parsed.data.phone }).eq("id", ctx.user.id);
  if (error) {
    log.error("profile update failed", { userId: ctx.user.id, error, requestId: await getRequestId() });
    return fail("Couldn't save your profile.");
  }
  log.info("profile updated", { userId: ctx.user.id });
  revalidatePath(`/app/${slug}/settings`);
  return ok(null);
}

export async function updateRestaurant(slug: string, input: { restaurantName: string; city: string; phone: string }): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return fail("Only the owner can change restaurant details.");
  const parsed = restaurantDetailsSchema.extend({ phone: phoneField }).safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({ name: parsed.data.restaurantName, city: parsed.data.city, phone: parsed.data.phone })
    .eq("id", ctx.restaurant.organization_id);
  if (error) {
    log.error("restaurant update failed", { orgId: ctx.restaurant.organization_id, error, requestId: await getRequestId() });
    return fail("Couldn't save restaurant details.");
  }
  log.info("restaurant updated", { orgId: ctx.restaurant.organization_id });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}

const LOGO_BUCKET = "menu-images";

/**
 * Uploads (`logo` file) or clears (`remove=1`) the restaurant logo guests see
 * when they scan. Same checks as menu photos: real type from the bytes, 3 MB.
 */
export async function updateLogo(slug: string, form: FormData): Promise<ActionResult<{ path: string | null }>> {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return fail("Only the owner can change the logo.");
  const orgId = ctx.restaurant.organization_id;
  const l = log.child({ action: "logo", orgId, requestId: await getRequestId() });
  const done = l.time("update logo");
  // Service role after the owner check: users have no direct storage or logo_path write access.
  const admin = createAdminClient();
  const { data: current } = await admin.from("organizations").select("logo_path").eq("id", orgId).single();

  let path: string | null = null;
  const file = form.get("logo");
  if (form.get("remove") !== "1") {
    if (!(file instanceof File) || file.size === 0) return fail("Choose an image for your logo.");
    if (file.size > MENU_IMAGE_MAX_BYTES) return fail("Logos must be under 3 MB.");
    const type = await sniffImage(file);
    if (!type || !MENU_IMAGE_TYPES.includes(type)) {
      l.warn("rejected logo with unexpected content", { declared: file.type, size: file.size });
      return fail("Logos must be JPG, PNG or WebP.");
    }
    path = `${orgId}/logo-${randomUUID()}.${type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg"}`;
    const { error } = await admin.storage.from(LOGO_BUCKET).upload(path, file, { contentType: type, cacheControl: "31536000", upsert: false });
    if (error) {
      l.error("logo upload failed", { path, error });
      return fail("Couldn't upload the logo. Please try again.");
    }
  }

  // The card takes the logo's main colour (picked in the browser, darkened here for readable text).
  // No colourful pixels (a black-and-white logo) keeps the current colour; removing the logo resets it.
  const color = path ? readableBrandColor(String(form.get("color") ?? "")) : DEFAULT_BRAND_COLOR;
  const { error } = await admin
    .from("organizations")
    .update({ logo_path: path, ...(color ? { brand_color: color } : {}) })
    .eq("id", orgId);
  if (error) {
    l.error("logo save failed", { error });
    if (path) await admin.storage.from(LOGO_BUCKET).remove([path]);
    return fail("Couldn't save the logo. Please try again.");
  }
  if (current?.logo_path && current.logo_path !== path) {
    const { error: rmError } = await admin.storage.from(LOGO_BUCKET).remove([current.logo_path]);
    if (rmError) l.warn("could not delete old logo", { path: current.logo_path, error: rmError });
  }
  done({ hasLogo: !!path, color });
  revalidatePath(`/app/${slug}`, "layout");
  return ok({ path });
}

/** "Match card to logo" for logos uploaded before the card took their colour. */
export async function matchLogoColor(slug: string, hex: string): Promise<ActionResult<{ color: string }>> {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return fail("Only the owner can change the card colour.");
  const color = readableBrandColor(hex);
  if (!color) return fail("Couldn't read a colour from the logo.");
  const l = log.child({ action: "brand-color", orgId: ctx.restaurant.organization_id, requestId: await getRequestId() });
  const supabase = await createClient();
  const { error } = await supabase.from("organizations").update({ brand_color: color }).eq("id", ctx.restaurant.organization_id);
  if (error) {
    l.error("brand colour save failed", { error });
    return fail("Couldn't save the colour. Please try again.");
  }
  l.info("brand colour matched to logo", { color });
  revalidatePath(`/app/${slug}`, "layout");
  return ok({ color });
}

export async function updateTaxSettings(slug: string, input: TaxSettingsInput): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return fail("Only the owner can change tax and ordering settings.");
  const parsed = taxSettingsSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("organizations")
    .update({
      ordering_enabled: v.orderingEnabled,
      tax_authority: v.taxAuthority,
      ntn: v.ntn || null,
      strn: v.strn || null,
      tax_rate_cash_bps: v.taxAuthority === "none" ? 0 : v.cashRate,
      tax_rate_card_bps: v.taxAuthority === "none" ? 0 : v.cardRate,
      service_charge_bps: v.serviceCharge,
      invoice_prefix: v.invoicePrefix,
    })
    .eq("id", ctx.restaurant.organization_id);
  if (error) {
    log.error("tax settings update failed", { orgId: ctx.restaurant.organization_id, error, requestId: await getRequestId() });
    return fail("Couldn't save tax settings.");
  }
  log.info("tax settings updated", { orgId: ctx.restaurant.organization_id, authority: v.taxAuthority, ordering: v.orderingEnabled });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}

export async function updateRewardSettings(slug: string, input: RewardSettingsInput): Promise<ActionResult<null>> {
  const ctx = await requireRestaurant(slug);
  if (ctx.restaurant.role !== "owner") return fail("Only the owner can change rewards.");
  const parsed = rewardSettingsSchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase.from("reward_settings").upsert({
    organization_id: ctx.restaurant.organization_id,
    birthday_enabled: v.birthdayEnabled,
    birthday_title: v.birthdayTitle,
    birthday_validity_days: v.birthdayValidityDays,
    referral_enabled: v.referralEnabled,
    referral_title: v.referralTitle,
    referral_validity_days: v.referralValidityDays,
  });
  if (error) {
    log.error("reward settings update failed", { orgId: ctx.restaurant.organization_id, error, requestId: await getRequestId() });
    return fail("Couldn't save rewards.");
  }
  log.info("reward settings updated", { orgId: ctx.restaurant.organization_id, birthday: v.birthdayEnabled, referral: v.referralEnabled });
  revalidatePath(`/app/${slug}`, "layout");
  return ok(null);
}
