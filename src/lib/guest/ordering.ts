import "server-only";
import { createLogger } from "@/lib/logger";
import { menuImageUrl } from "@/lib/menu-image";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Guest-facing menu, table and order reads. Service role, but every RPC is
 * scoped by the branch's public code (and the verified diner for orders),
 * and returns only display fields.
 */

const log = createLogger("guest.ordering");

export interface GuestMenuItem {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  imageUrl: string | null;
  tags: string[];
  isAvailable: boolean;
  isFeatured: boolean;
}
export interface GuestMenuCategory {
  id: string;
  name: string;
  description: string | null;
  items: GuestMenuItem[];
}

export interface GuestOrder {
  id: string;
  number: number;
  status: "placed" | "accepted" | "ready" | "served" | "closed" | "cancelled";
  table: string | null;
  subtotal_minor: number;
  service_minor: number;
  tax_minor: number;
  total_minor: number;
  invoice_no: string | null;
  created_at: string;
  items: { name: string; quantity: number; line_total_minor: number }[];
}

export const isTableCode = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9]{6,12}$/.test(v);
export const isRefCode = (v: unknown): v is string => typeof v === "string" && /^[A-Z0-9]{6}$/.test(v);

export async function getGuestMenu(branchCode: string): Promise<GuestMenuCategory[]> {
  const { data, error } = await createAdminClient().rpc("guest_menu", { p_branch_code: branchCode });
  if (error) {
    log.error("guest_menu failed", { branchCode, error });
    return [];
  }
  type Raw = { id: string; name: string; description: string | null; items: { id: string; name: string; description: string | null; price_minor: number; image_path: string | null; tags: string[]; is_available: boolean; is_featured: boolean }[] };
  return ((data as unknown as Raw[]) ?? [])
    .map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      items: c.items.map((i) => ({
        id: i.id,
        name: i.name,
        description: i.description,
        priceMinor: i.price_minor,
        imageUrl: menuImageUrl(i.image_path),
        tags: i.tags,
        isAvailable: i.is_available,
        isFeatured: i.is_featured,
      })),
    }))
    .filter((c) => c.items.length > 0);
}

export async function getGuestTable(branchCode: string, tableCode: string): Promise<{ id: string; label: string } | null> {
  const { data, error } = await createAdminClient().rpc("guest_table", { p_branch_code: branchCode, p_table_code: tableCode });
  if (error) {
    log.error("guest_table failed", { branchCode, error });
    return null;
  }
  return (data as unknown as { id: string; label: string } | null) ?? null;
}

export async function getGuestOrders(branchCode: string, dinerId: string | null): Promise<GuestOrder[]> {
  if (!dinerId) return [];
  const { data, error } = await createAdminClient().rpc("guest_orders", { p_branch_code: branchCode, p_diner: dinerId });
  if (error) {
    log.error("guest_orders failed", { branchCode, error });
    return [];
  }
  return (data as unknown as GuestOrder[]) ?? [];
}
