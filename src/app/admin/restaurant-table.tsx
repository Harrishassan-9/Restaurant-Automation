import Link from "next/link";
import { Badge } from "@/components/ui/misc";
import type { RestaurantRow } from "@/lib/admin/queries";
import { formatDate } from "@/lib/format";

export function RestaurantTable({ rows }: { rows: RestaurantRow[] }) {
  if (!rows.length) return <p className="px-5 py-12 text-center text-sm text-muted">No restaurants found.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead>
          <tr className="border-b border-line bg-canvas/60 text-left text-xs text-muted">
            <th className="px-5 py-3 font-medium">Restaurant</th>
            <th className="px-3 py-3 font-medium">Owner</th>
            <th className="px-3 py-3 font-medium">Plan</th>
            <th className="px-3 py-3 text-right font-medium">Guests</th>
            <th className="px-3 py-3 text-right font-medium">Visits 30d</th>
            <th className="px-5 py-3 font-medium">Registered</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.id} className="transition-colors hover:bg-canvas/60">
              <td className="px-5 py-3">
                <Link href={`/admin/restaurants/${r.id}`} className="font-medium hover:text-brand">
                  {r.name}
                </Link>
                <p className="text-xs text-muted">
                  {r.city ?? "—"} · /{r.slug}
                </p>
              </td>
              <td className="max-w-[200px] truncate px-3 py-3 text-muted">{r.owner_email ?? "—"}</td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap gap-1">
                  {r.status === "suspended" ? (
                    <Badge tone="danger">Suspended</Badge>
                  ) : r.plan === "pro" && r.subscription_status !== "canceled" ? (
                    <Badge tone={r.subscription_status === "past_due" ? "warning" : "success"}>
                      {r.subscription_status === "past_due" ? "Past due" : "Live"}
                    </Badge>
                  ) : (
                    <Badge>{r.onboarding_completed ? "Not paid" : "Setting up"}</Badge>
                  )}
                </div>
              </td>
              <td className="px-3 py-3 text-right tabular-nums">{r.members}</td>
              <td className="px-3 py-3 text-right tabular-nums">{r.visits_30d}</td>
              <td className="px-5 py-3 text-muted">{formatDate(r.created_at, { day: "numeric", month: "short", year: "numeric" })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
