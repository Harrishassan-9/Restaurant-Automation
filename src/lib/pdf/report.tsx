import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import { site } from "@/lib/site";

/*
 * Branded PDF reports (owner analytics, admin exports), rendered on the
 * server. Uses the built-in Helvetica so no font files ship with the app.
 * Colors mirror the light theme tokens (PDFs are always printed light).
 */

const C = {
  ink: "#17140f",
  muted: "#6b655c",
  subtle: "#9a948a",
  line: "#e9e5dd",
  canvas: "#faf9f6",
  brand: "#0b8a5e",
  brandSoft: "#e5f5ee",
  accent: "#d98a16",
};

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingBottom: 56, paddingHorizontal: 40, fontFamily: "Helvetica", fontSize: 9.5, color: C.ink, backgroundColor: "#ffffff" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: C.line },
  brand: { fontFamily: "Helvetica-Bold", fontSize: 11, color: C.brand },
  title: { fontFamily: "Helvetica-Bold", fontSize: 18, marginTop: 6 },
  subtitle: { fontSize: 10, color: C.muted, marginTop: 3 },
  meta: { fontSize: 8.5, color: C.subtle, textAlign: "right", lineHeight: 1.5 },
  section: { marginTop: 20 },
  sectionTitle: { fontFamily: "Helvetica-Bold", fontSize: 11, marginBottom: 8 },
  kpis: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -4 },
  kpi: { width: "25%", paddingHorizontal: 4, marginBottom: 8 },
  kpiBox: { borderWidth: 1, borderColor: C.line, borderRadius: 6, padding: 10 },
  kpiLabel: { fontSize: 8, color: C.muted },
  kpiValue: { fontFamily: "Helvetica-Bold", fontSize: 15, marginTop: 4 },
  kpiSub: { fontSize: 7.5, color: C.subtle, marginTop: 2 },
  table: { borderWidth: 1, borderColor: C.line, borderRadius: 6 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: C.line },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8, color: C.muted, paddingVertical: 6, paddingHorizontal: 8, backgroundColor: C.canvas },
  td: { fontSize: 8.5, paddingVertical: 5, paddingHorizontal: 8 },
  chart: { flexDirection: "row", alignItems: "flex-end", height: 110, borderBottomWidth: 1, borderBottomColor: C.line, paddingHorizontal: 2 },
  chartCol: { flex: 1, alignItems: "center", justifyContent: "flex-end", height: "100%", paddingHorizontal: 1 },
  chartLabels: { flexDirection: "row", marginTop: 4 },
  chartLabel: { flex: 1, fontSize: 6.5, color: C.subtle, textAlign: "center" },
  legend: { flexDirection: "row", gap: 12, marginBottom: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 4, fontSize: 8, color: C.muted },
  swatch: { width: 7, height: 7, borderRadius: 2 },
  note: { fontSize: 8, color: C.muted, lineHeight: 1.5 },
  footer: { position: "absolute", bottom: 24, left: 40, right: 40, flexDirection: "row", justifyContent: "space-between", fontSize: 7.5, color: C.subtle, borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8 },
});

export interface Kpi {
  label: string;
  value: string;
  sub?: string;
}

export interface Column<T> {
  header: string;
  width: string;
  align?: "left" | "right";
  value: (row: T) => string;
}

export interface BarSeries {
  label: string;
  color?: string;
  values: number[];
}

export const pdfColors = C;

export function KpiGrid({ items }: { items: Kpi[] }) {
  return (
    <View style={s.kpis}>
      {items.map((k) => (
        <View key={k.label} style={s.kpi} wrap={false}>
          <View style={s.kpiBox}>
            <Text style={s.kpiLabel}>{k.label}</Text>
            <Text style={s.kpiValue}>{k.value}</Text>
            {k.sub ? <Text style={s.kpiSub}>{k.sub}</Text> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Stacked column chart; labels are thinned so they never collide. */
export function BarChartPdf({ labels, series }: { labels: string[]; series: BarSeries[] }) {
  const totals = labels.map((_, i) => series.reduce((sum, se) => sum + (se.values[i] ?? 0), 0));
  const max = Math.max(...totals, 1);
  const every = Math.max(1, Math.ceil(labels.length / 12));
  return (
    <View wrap={false}>
      {series.length > 1 && (
        <View style={s.legend}>
          {series.map((se, i) => (
            <View key={se.label} style={s.legendItem}>
              <View style={[s.swatch, { backgroundColor: se.color ?? (i ? C.accent : C.brand) }]} />
              <Text>{se.label}</Text>
            </View>
          ))}
        </View>
      )}
      <View style={s.chart}>
        {labels.map((label, i) => (
          <View key={label + i} style={s.chartCol}>
            {[...series].reverse().map((se, ri) => {
              const v = se.values[i] ?? 0;
              if (!v) return null;
              const si = series.length - 1 - ri;
              return (
                <View
                  key={se.label}
                  style={{
                    width: "70%",
                    height: `${(v / max) * 100}%`,
                    backgroundColor: se.color ?? (si ? C.accent : C.brand),
                    borderTopLeftRadius: ri === 0 ? 2 : 0,
                    borderTopRightRadius: ri === 0 ? 2 : 0,
                    marginTop: ri === 0 ? 0 : 1,
                  }}
                />
              );
            })}
          </View>
        ))}
      </View>
      <View style={s.chartLabels}>
        {labels.map((label, i) => (
          <Text key={label + i} style={s.chartLabel}>
            {i % every === 0 ? label : ""}
          </Text>
        ))}
      </View>
    </View>
  );
}

export function TablePdf<T>({ columns, rows, empty = "No data for this period." }: { columns: Column<T>[]; rows: T[]; empty?: string }) {
  return (
    <View style={s.table}>
      <View style={s.tr} fixed>
        {columns.map((c) => (
          <Text key={c.header} style={[s.th, { width: c.width, textAlign: c.align ?? "left" }]}>
            {c.header}
          </Text>
        ))}
      </View>
      {rows.length === 0 ? (
        <Text style={[s.td, { color: C.muted }]}>{empty}</Text>
      ) : (
        rows.map((r, i) => (
          <View key={i} style={[s.tr, i === rows.length - 1 ? { borderBottomWidth: 0 } : {}]} wrap={false}>
            {columns.map((c) => (
              <Text key={c.header} style={[s.td, { width: c.width, textAlign: c.align ?? "left" }]}>
                {c.value(r)}
              </Text>
            ))}
          </View>
        ))
      )}
    </View>
  );
}

export function Section({ title, children }: { title: string; children: ReactElement | ReactElement[] }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

export function Note({ children }: { children: string }) {
  return <Text style={s.note}>{children}</Text>;
}

export function ReportDocument({
  title,
  subtitle,
  meta,
  children,
  landscape,
}: {
  title: string;
  subtitle: string;
  meta: string[];
  children: ReactElement | (ReactElement | null)[];
  landscape?: boolean;
}) {
  const generated = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Karachi" }).format(new Date());
  return (
    <Document title={title} author={site.name} creator={site.name} producer={site.name}>
      <Page size="A4" orientation={landscape ? "landscape" : "portrait"} style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.brand}>{site.name}</Text>
            <Text style={s.title}>{title}</Text>
            <Text style={s.subtitle}>{subtitle}</Text>
          </View>
          <View>
            {meta.map((m) => (
              <Text key={m} style={s.meta}>
                {m}
              </Text>
            ))}
            <Text style={s.meta}>Generated {generated} PKT</Text>
          </View>
        </View>
        {children}
        <View style={s.footer} fixed>
          <Text>
            {site.name} · {title}
          </Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** Renders to a download response. */
export async function pdfResponse(doc: ReactElement, filename: string) {
  // react-pdf's types expect its own Document element; ours is one at runtime.
  const buffer = await renderToBuffer(doc as Parameters<typeof renderToBuffer>[0]);
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
