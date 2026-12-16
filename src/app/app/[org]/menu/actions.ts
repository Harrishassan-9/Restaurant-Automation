"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { getRequestId } from "@/lib/request";
import { sniffImage } from "@/lib/image-sniff";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { MENU_IMAGE_MAX_BYTES, MENU_IMAGE_TYPES, categorySchema, itemSchema, type CategoryInput } from "@/lib/validation/menu";

const baseLog = createLogger("menu.actions");
const BUCKET = "menu-images";

async function context(slug: string, action: string) {
  const ctx = await requireRestaurant(slug);
  const log = baseLog.child({ action, slug, userId: ctx.user.id, requestId: await getRequestId() });
  if (ctx.restaurant.role === "staff") return { ctx, log, supabase: null };
  return { ctx, log, supabase: await createClient() };
}

const denied = () => fail("Only owners and managers can edit the menu.");
const done = (slug: string) => revalidatePath(`/app/${slug}/menu`);

// -----------------------------------------------------------------------------
// Categories
// -----------------------------------------------------------------------------

export async function saveCategory(slug: string, id: string | null, input: CategoryInput): Promise<ActionResult<{ id: string }>> {
  const { ctx, log, supabase } = await context(slug, id ? "category.update" : "category.create");
  if (!supabase) return denied();
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const row = { name: parsed.data.name, description: parsed.data.description || null };

  if (id) {
    const { error } = await supabase.from("menu_categories").update(row).eq("id", id).eq("organization_id", ctx.restaurant.organization_id);
    if (error) {
      log.error("category update failed", { categoryId: id, error });
      return fail("Couldn't save the category.");
    }
    done(slug);
    return ok({ id });
  }

  const { count } = await supabase.from("menu_categories").select("id", { count: "exact", head: true }).eq("organization_id", ctx.restaurant.organization_id);
  const { data, error } = await supabase
    .from("menu_categories")
    .insert({ ...row, organization_id: ctx.restaurant.organization_id, sort_order: count ?? 0 })
    .select("id")
    .single();
  if (error) {
    log.error("category create failed", { error });
    return fail("Couldn't add the category.");
  }
  log.info("category created", { categoryId: data.id });
  done(slug);
  return ok({ id: data.id });
}

export async function deleteCategory(slug: string, id: string): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "category.delete");
  if (!supabase) return denied();
  const { count } = await supabase.from("menu_items").select("id", { count: "exact", head: true }).eq("category_id", id);
  if ((count ?? 0) > 0) return fail("Move or delete the items in this category first.");
  const { error } = await supabase.from("menu_categories").delete().eq("id", id).eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.error("category delete failed", { categoryId: id, error });
    return fail("Couldn't delete the category.");
  }
  log.info("category deleted", { categoryId: id });
  done(slug);
  return ok(null);
}

/** Saves a new order (array of ids, first = top). */
export async function reorderCategories(slug: string, ids: string[]): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "category.reorder");
  if (!supabase) return denied();
  if (!z.array(z.uuid()).max(100).safeParse(ids).success) return fail("Invalid order.");
  const results = await Promise.all(
    ids.map((id, i) => supabase.from("menu_categories").update({ sort_order: i }).eq("id", id).eq("organization_id", ctx.restaurant.organization_id)),
  );
  const error = results.find((r) => r.error)?.error;
  if (error) {
    log.error("reorder failed", { error });
    return fail("Couldn't save the new order.");
  }
  done(slug);
  return ok(null);
}

export async function setCategoryActive(slug: string, id: string, isActive: boolean): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "category.toggle");
  if (!supabase) return denied();
  const { error } = await supabase.from("menu_categories").update({ is_active: isActive }).eq("id", id).eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.error("category toggle failed", { categoryId: id, error });
    return fail("Couldn't update the category.");
  }
  done(slug);
  return ok(null);
}

// -----------------------------------------------------------------------------
// Items
// -----------------------------------------------------------------------------

async function uploadImage(orgId: string, file: File, log: typeof baseLog) {
  if (file.size > MENU_IMAGE_MAX_BYTES) throw new UserError("Photos must be under 3 MB.");
  const type = await sniffImage(file);
  if (!type || !MENU_IMAGE_TYPES.includes(type)) {
    log.warn("rejected upload with unexpected content", { declared: file.type, size: file.size });
    throw new UserError("Photos must be JPG, PNG or WebP.");
  }
  const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
  const path = `${orgId}/${randomUUID()}.${ext}`;
  const t = log.time("storage.upload", { path, bytes: file.size });
  // Service role after our role check: users get no direct storage write access.
  const { error } = await createAdminClient().storage.from(BUCKET).upload(path, file, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) {
    log.error("image upload failed", { path, error });
    throw new UserError("Couldn't upload the photo. Please try again.");
  }
  t();
  return path;
}

async function removeImage(path: string | null, log: typeof baseLog) {
  if (!path) return;
  const { error } = await createAdminClient().storage.from(BUCKET).remove([path]);
  if (error) log.warn("could not delete old image", { path, error });
}

class UserError extends Error {}

/**
 * Create or update an item. FormData carries the fields as JSON (`data`), an
 * optional new photo (`image`) and `removeImage=1` to clear the current one.
 */
export async function saveItem(slug: string, id: string | null, form: FormData): Promise<ActionResult<{ id: string }>> {
  const { ctx, log, supabase } = await context(slug, id ? "item.update" : "item.create");
  if (!supabase) return denied();
  const orgId = ctx.restaurant.organization_id;

  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("data") ?? "{}"));
  } catch {
    return fail("Invalid form data.");
  }
  const parsed = itemSchema.safeParse(raw);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  const v = parsed.data;

  const { data: current } = id
    ? await supabase.from("menu_items").select("image_path").eq("id", id).eq("organization_id", orgId).maybeSingle()
    : { data: null };
  if (id && !current) return fail("This item no longer exists.");

  const image = form.get("image");
  let imagePath = current?.image_path ?? null;
  let replaced: string | null = null;
  try {
    if (image instanceof File && image.size > 0) {
      replaced = imagePath;
      imagePath = await uploadImage(orgId, image, log);
    } else if (form.get("removeImage") === "1") {
      replaced = imagePath;
      imagePath = null;
    }
  } catch (err) {
    return fail(err instanceof UserError ? err.message : "Couldn't upload the photo.", { fieldErrors: { image: err instanceof UserError ? err.message : "Upload failed" } });
  }

  const row = {
    category_id: v.categoryId,
    name: v.name,
    description: v.description || null,
    price_minor: v.price,
    tags: v.tags,
    is_available: v.isAvailable,
    is_featured: v.isFeatured,
    image_path: imagePath,
  };

  const res = id
    ? await supabase.from("menu_items").update(row).eq("id", id).eq("organization_id", orgId).select("id").single()
    : await supabase.from("menu_items").insert({ ...row, organization_id: orgId }).select("id").single();
  if (res.error) {
    log.error("item save failed", { itemId: id, error: res.error });
    // Don't leave an orphaned upload behind.
    if (imagePath && imagePath !== current?.image_path) await removeImage(imagePath, log);
    return fail("Couldn't save the item.");
  }
  if (replaced && replaced !== imagePath) await removeImage(replaced, log);
  log.info("item saved", { itemId: res.data.id, hasImage: !!imagePath });
  done(slug);
  return ok({ id: res.data.id });
}

export async function deleteItem(slug: string, id: string): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "item.delete");
  if (!supabase) return denied();
  const { data, error } = await supabase
    .from("menu_items")
    .delete()
    .eq("id", id)
    .eq("organization_id", ctx.restaurant.organization_id)
    .select("image_path")
    .maybeSingle();
  if (error) {
    log.error("item delete failed", { itemId: id, error });
    return fail("Couldn't delete the item.");
  }
  await removeImage(data?.image_path ?? null, log);
  log.info("item deleted", { itemId: id });
  done(slug);
  return ok(null);
}

export async function setItemAvailable(slug: string, id: string, isAvailable: boolean): Promise<ActionResult<null>> {
  const { ctx, log, supabase } = await context(slug, "item.toggle");
  if (!supabase) return denied();
  const { error } = await supabase.from("menu_items").update({ is_available: isAvailable }).eq("id", id).eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.error("item toggle failed", { itemId: id, error });
    return fail("Couldn't update the item.");
  }
  done(slug);
  return ok(null);
}

/** Star on the item card: featured dishes are pinned to the top of the guest menu. */
export async function setItemFeatured(slug: string, id: string, isFeatured: boolean): Promise<ActionResult<null>> {
  if (!z.uuid().safeParse(id).success) return fail("Invalid item.");
  const { ctx, log, supabase } = await context(slug, "item.feature");
  if (!supabase) return denied();
  const { error } = await supabase.from("menu_items").update({ is_featured: isFeatured }).eq("id", id).eq("organization_id", ctx.restaurant.organization_id);
  if (error) {
    log.error("item feature failed", { itemId: id, error });
    return fail("Couldn't update the item.");
  }
  done(slug);
  return ok(null);
}
