import "server-only";
import { createLogger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

const log = createLogger("orders.queries");

export type OrderStatus = Database["public"]["Enums"]["order_status"];
export type PaymentMethod = Database["public"]["Enums"]["payment_method"];

export interface BoardOrder {
  id: string;
  number: number;
  status: OrderStatus;
  table: string | null;
  note: string | null;
  subtotalMinor: number;
  serviceMinor: number;
  taxMinor: number;
  totalMinor: number;
  paymentMethod: PaymentMethod | null;
  invoiceNo: string | null;
  createdAt: string;
  statusChangedAt: string;
  closedAt: string | null;
  customer: { id: string; name: string | null; phone: string } | null;
  items: { name: string; quantity: number; note: string | null; lineTotalMinor: number }[];
}

/** Open orders at a branch plus everything finished in the last 12 hours (RLS: branch staff). */
export async function getBoard(orgId: string, branchId: string): Promise<BoardOrder[]> {
  const supabase = await createClient();
  const since = new Date(Date.now() - 12 * 3600_000).toISOString();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, number, status, note, subtotal_minor, service_minor, tax_minor, total_minor, payment_method, invoice_no, created_at, status_changed_at, closed_at, restaurant_tables(label), customers(id, display_name, phone_e164), order_items(name, quantity, note, line_total_minor)",
    )
    .eq("organization_id", orgId)
    .eq("branch_id", branchId)
    .or(`status.in.(placed,accepted,ready,served),created_at.gte."${since}"`)
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    log.error("could not load orders", { orgId, branchId, error });
    throw error;
  }
  return (data ?? []).map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    table: o.restaurant_tables?.label ?? null,
    note: o.note,
    subtotalMinor: o.subtotal_minor,
    serviceMinor: o.service_minor,
    taxMinor: o.tax_minor,
    totalMinor: o.total_minor,
    paymentMethod: o.payment_method,
    invoiceNo: o.invoice_no,
    createdAt: o.created_at,
    statusChangedAt: o.status_changed_at,
    closedAt: o.closed_at,
    customer: o.customers ? { id: o.customers.id, name: o.customers.display_name, phone: o.customers.phone_e164 } : null,
    items: (o.order_items ?? []).map((i) => ({ name: i.name, quantity: i.quantity, note: i.note, lineTotalMinor: i.line_total_minor })),
  }));
}
