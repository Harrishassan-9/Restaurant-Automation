import "server-only";
import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatMoney } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { site } from "@/lib/site";
import type { Database } from "@/types/database";

/*
 * Sales tax invoice for a closed order. Printed on A5 so it works on a normal
 * printer and reads like a till receipt. Amounts come from the order row,
 * which the database priced (never recomputed here).
 */

const AUTHORITY: Record<string, string> = {
  pra: "Punjab Revenue Authority",
  srb: "Sindh Revenue Board",
  kpra: "Khyber Pakhtunkhwa Revenue Authority",
  bra: "Balochistan Revenue Authority",
  ict: "Islamabad Capital Territory (FBR)",
  fbr: "Federal Board of Revenue",
};

const METHOD: Record<string, string> = { cash: "Cash", card: "Card", raast: "Raast", easypaisa: "Easypaisa", jazzcash: "JazzCash" };

export interface InvoiceData {
  restaurant: { name: string; phone: string | null; ntn: string | null; strn: string | null; taxAuthority: string };
  branch: { name: string; address: string | null; city: string | null };
  order: {
    number: number;
    invoiceNo: string;
    closedAt: string;
    paymentMethod: string;
    table: string | null;
    subtotalMinor: number;
    serviceMinor: number;
    taxMinor: number;
    taxRateBps: number;
    totalMinor: number;
  };
  items: { name: string; quantity: number; unitMinor: number; lineMinor: number }[];
  customerPhone: string | null;
}

/** Loads a closed order's invoice. With a user client, RLS limits it to branch staff. */
export async function loadInvoice(db: SupabaseClient<Database>, orderId: string): Promise<InvoiceData | null> {
  const { data: o } = await db
    .from("orders")
    .select(
      "number, invoice_no, closed_at, payment_method, subtotal_minor, service_minor, tax_minor, tax_rate_bps, total_minor, organization_id, branch_id, restaurant_tables(label), customers(phone_e164), order_items(name, quantity, unit_price_minor, line_total_minor)",
    )
    .eq("id", orderId)
    .eq("status", "closed")
    .maybeSingle();
  if (!o?.invoice_no || !o.closed_at) return null;

  const [{ data: org }, { data: branch }] = await Promise.all([
    db.from("organizations").select("name, phone, ntn, strn, tax_authority").eq("id", o.organization_id).single(),
    db.from("branches").select("name, address, city").eq("id", o.branch_id).single(),
  ]);
  if (!org || !branch) return null;

  return {
    restaurant: { name: org.name, phone: org.phone, ntn: org.ntn, strn: org.strn, taxAuthority: org.tax_authority },
    branch: { name: branch.name, address: branch.address, city: branch.city },
    order: {
      number: o.number,
      invoiceNo: o.invoice_no,
      closedAt: o.closed_at,
      paymentMethod: o.payment_method ?? "cash",
      table: o.restaurant_tables?.label ?? null,
      subtotalMinor: o.subtotal_minor,
      serviceMinor: o.service_minor,
      taxMinor: o.tax_minor,
      taxRateBps: o.tax_rate_bps,
      totalMinor: o.total_minor,
    },
    items: (o.order_items ?? []).map((i) => ({ name: i.name, quantity: i.quantity, unitMinor: i.unit_price_minor, lineMinor: i.line_total_minor })),
    customerPhone: o.customers?.phone_e164 ?? null,
  };
}

const C = { ink: "#17140f", muted: "#6b655c", subtle: "#9a948a", line: "#e9e5dd", brand: "#0b8a5e" };
const s = StyleSheet.create({
  page: { padding: 32, fontFamily: "Helvetica", fontSize: 9, color: C.ink },
  center: { textAlign: "center" },
  name: { fontFamily: "Helvetica-Bold", fontSize: 15 },
  small: { fontSize: 8, color: C.muted, marginTop: 2 },
  title: { fontFamily: "Helvetica-Bold", fontSize: 10, letterSpacing: 1, marginTop: 14, marginBottom: 8, textAlign: "center" },
  meta: { flexDirection: "row", justifyContent: "space-between", marginTop: 3 },
  rule: { borderBottomWidth: 1, borderBottomColor: C.line, marginVertical: 8 },
  dashed: { borderBottomWidth: 1, borderBottomColor: C.line, borderStyle: "dashed", marginVertical: 8 },
  row: { flexDirection: "row", paddingVertical: 3 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8, color: C.muted },
  total: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 },
  grand: { flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: C.ink },
  bold: { fontFamily: "Helvetica-Bold" },
  foot: { marginTop: 18, fontSize: 7.5, color: C.subtle, textAlign: "center", lineHeight: 1.5 },
});

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(new Date(iso));

export function InvoiceDocument({ d }: { d: InvoiceData }) {
  const taxed = d.restaurant.taxAuthority !== "none";
  return (
    <Document title={`Invoice ${d.order.invoiceNo}`} author={d.restaurant.name} creator={site.name}>
      <Page size="A5" style={s.page}>
        <View style={s.center}>
          <Text style={s.name}>{d.restaurant.name}</Text>
          <Text style={s.small}>{[d.branch.address, d.branch.city].filter(Boolean).join(", ") || d.branch.name}</Text>
          {d.restaurant.phone ? <Text style={s.small}>Tel {formatPkMobile(d.restaurant.phone)}</Text> : null}
          {taxed && d.restaurant.ntn ? <Text style={s.small}>NTN {d.restaurant.ntn}{d.restaurant.strn ? `  ·  Reg. ${d.restaurant.strn}` : ""}</Text> : null}
        </View>

        <Text style={s.title}>{taxed ? "SALES TAX INVOICE" : "INVOICE"}</Text>
        <View style={s.meta}>
          <Text>Invoice no.</Text>
          <Text style={s.bold}>{d.order.invoiceNo}</Text>
        </View>
        <View style={s.meta}>
          <Text>Date</Text>
          <Text>{when(d.order.closedAt)} PKT</Text>
        </View>
        <View style={s.meta}>
          <Text>Order</Text>
          <Text>
            #{d.order.number}
            {d.order.table ? `  ·  Table ${d.order.table}` : ""}
          </Text>
        </View>
        <View style={s.meta}>
          <Text>Payment</Text>
          <Text>{METHOD[d.order.paymentMethod] ?? d.order.paymentMethod}</Text>
        </View>
        {taxed && (
          <View style={s.meta}>
            <Text>Tax authority</Text>
            <Text>{AUTHORITY[d.restaurant.taxAuthority] ?? d.restaurant.taxAuthority}</Text>
          </View>
        )}

        <View style={s.rule} />
        <View style={s.row}>
          <Text style={[s.th, { width: "52%" }]}>Item</Text>
          <Text style={[s.th, { width: "10%", textAlign: "right" }]}>Qty</Text>
          <Text style={[s.th, { width: "19%", textAlign: "right" }]}>Price</Text>
          <Text style={[s.th, { width: "19%", textAlign: "right" }]}>Amount</Text>
        </View>
        {d.items.map((i, idx) => (
          <View key={idx} style={s.row} wrap={false}>
            <Text style={{ width: "52%" }}>{i.name}</Text>
            <Text style={{ width: "10%", textAlign: "right" }}>{i.quantity}</Text>
            <Text style={{ width: "19%", textAlign: "right" }}>{formatMoney(i.unitMinor)}</Text>
            <Text style={{ width: "19%", textAlign: "right" }}>{formatMoney(i.lineMinor)}</Text>
          </View>
        ))}
        <View style={s.dashed} />

        <View style={s.total}>
          <Text>Subtotal</Text>
          <Text>{formatMoney(d.order.subtotalMinor)}</Text>
        </View>
        {d.order.serviceMinor > 0 && (
          <View style={s.total}>
            <Text>Service charge</Text>
            <Text>{formatMoney(d.order.serviceMinor)}</Text>
          </View>
        )}
        {taxed && (
          <View style={s.total}>
            <Text>Sales tax @ {(d.order.taxRateBps / 100).toString()}%</Text>
            <Text>{formatMoney(d.order.taxMinor)}</Text>
          </View>
        )}
        <View style={s.grand}>
          <Text style={[s.bold, { fontSize: 12 }]}>Total</Text>
          <Text style={[s.bold, { fontSize: 12 }]}>{formatMoney(d.order.totalMinor)}</Text>
        </View>

        <Text style={s.foot}>
          {taxed ? "Tax is charged at the rate for the payment method used. " : ""}
          This is a computer-generated invoice and needs no signature.{"\n"}Thank you for visiting {d.restaurant.name}. · {site.name}
        </Text>
      </Page>
    </Document>
  );
}
