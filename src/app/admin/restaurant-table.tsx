import { ChevronRight, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/misc";
import type { RestaurantRow } from "@/lib/admin/queries";
import { formatDate } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";

const usd = (minor: number) => `$${(minor / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;

export function StatusBadge({ r }: { r: Pick<RestaurantRow, "status" | "plan" | "subscription_status" | "onboarding_completed"> }) {
  if (r.status === "suspended") return <Badge tone="danger">Suspended</Badge>;
  if (r.plan === "pro" && r.subscription_status !== "canceled")
    return <Badge tone={r.subscription_status === "past_due" ? "warning" : "success"}>{r.subscription_status === "past_due" ? "Past due" : "Live"}</Badge>;
  return <Badge>{r.onboarding_completed ? "Not paid" : "Setting up"}</Badge>;
}

export function RestaurantTable({ rows }: { rows: RestaurantRow[] }) {
  if (!rows.length) return <p className="px-5 py-12 text-center text-sm text-muted">No restaurants match.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-sm">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-left text-xs text-muted">
            <th className="px-5 py-3 font-medium">Restaurant</th>
            <th className="px-3 py-3 font-medium">Point of contact</th>
            <th className="px-3 py-3 font-medium">Status</th>
            <th className="px-3 py-3 text-right font-medium">Guests</th>
            <th className="px-3 py-3 text-right font-medium">Visits 30d</th>
            <th className="px-3 py-3 text-right font-medium">Rewards 30d</th>
            <th className="px-3 py-3 text-right font-medium">Revenue</th>
            <th className="px-3 py-3 font-medium">Last visit</th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.id} className="group relative transition-colors hover:bg-canvas/60">
              <td className="px-5 py-3">
                <Link href={`/admin/restaurants/${r.id}`} className="font-medium after:absolute after:inset-0 hover:text-brand">
                  {r.name}
                </Link>
                <p className="text-xs text-muted">
                  {r.city ?? "—"} · {r.branches} {r.branches === 1 ? "branch" : "branches"} · since {formatDate(r.created_at, { month: "short", year: "numeric" })}
                </p>
              </td>
              <td className="max-w-[220px] px-3 py-3">
                <p className="truncate font-medium">{r.owner_name ?? "—"}</p>
                <p className="flex items-center gap-1 truncate text-xs text-muted">
                  <Mail className="size-3 shrink-0" /> {r.owner_email ?? "—"}
                </p>
                {(r.owner_phone ?? r.phone) && (
                  <p className="flex items-center gap-1 text-xs text-muted">
                    <Phone className="size-3 shrink-0" /> {formatPkMobile((r.owner_phone ?? r.phone)!)}
                  </p>
                )}
              </td>
              <td className="px-3 py-3">
                <StatusBadge r={r} />
              </td>
              <td className="px-3 py-3 text-right tabular-nums">{r.members.toLocaleString("en-US")}</td>
              <td className="px-3 py-3 text-right tabular-nums">{r.visits_30d.toLocaleString("en-US")}</td>
              <td className="px-3 py-3 text-right tabular-nums">{r.rewards_30d}</td>
              <td className="px-3 py-3 text-right tabular-nums">{usd(Number(r.revenue_minor))}</td>
              <td className="px-3 py-3 text-muted">{r.last_visit_at ? formatDate(r.last_visit_at) : "—"}</td>
              <td className="pr-4 text-subtle">
                <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
