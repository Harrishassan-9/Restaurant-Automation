import { z } from "zod";
import { parseMoneyToMinor } from "@/lib/format";

/** Dietary / marketing tags an item can carry (fixed list keeps the guest menu tidy). */
export const MENU_TAGS = [
  { value: "bestseller", label: "Bestseller" },
  { value: "new", label: "New" },
  { value: "spicy", label: "Spicy" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "contains-nuts", label: "Contains nuts" },
  { value: "sugar-free", label: "Sugar free" },
] as const;
export type MenuTag = (typeof MENU_TAGS)[number]["value"];

export const MENU_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const MENU_IMAGE_MAX_BYTES = 3 * 1024 * 1024;

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Give the category a name").max(60, "Keep it under 60 characters"),
  description: z.string().trim().max(200, "Keep it under 200 characters"),
});
export type CategoryInput = z.input<typeof categorySchema>;

export const itemSchema = z.object({
  categoryId: z.uuid({ error: "Choose a category" }),
  name: z.string().trim().min(2, "Give the item a name").max(80, "Keep it under 80 characters"),
  description: z.string().trim().max(300, "Keep it under 300 characters"),
  price: z
    .string()
    .trim()
    .min(1, "Enter a price")
    .transform((v, ctx) => {
      const minor = parseMoneyToMinor(v);
      if (minor === null || minor > 100_000_000) {
        ctx.addIssue({ code: "custom", message: "Enter a price like 450 or 1,250" });
        return z.NEVER;
      }
      return minor;
    }),
  tags: z.array(z.enum(MENU_TAGS.map((t) => t.value) as [MenuTag, ...MenuTag[]])).max(8),
  isAvailable: z.boolean(),
  isFeatured: z.boolean(),
});
export type ItemInput = z.input<typeof itemSchema>;
