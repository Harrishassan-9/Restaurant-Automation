import { ChevronLeft, ChevronRight, Download, FileText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/misc";
import { listRestaurants, type PlanFilter } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { cn } from "@/lib/utils";
import { RestaurantTable } from "../restaurant-table";
import { Suspense } from "react";
import { PageSkeleton } from "../page-skeleton";

export const metadata: Metadata = { title: "Restaurants" };

const PAGE_SIZE = 25;
const FILTERS: { value: PlanFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "live", label: "Live (paying)" },
  { value: "unpaid", label: "Not paid" },
];

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminRestaurants(props: PageProps<"/admin/restaurants">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminRestaurantsContent {...props} />
    </Suspense>
  );
}

async function AdminRestaurantsContent({ searchParams }: PageProps<"/admin/restaurants">) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const filter = FILTERS.some((f) => f.value === sp.filter) ? (sp.filter as PlanFilter) : "all";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const { rows, total } = await listRestaurants(q || null, page, PAGE_SIZE, filter);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (over: Record<string, string>) => {
    const p = new URLSearchParams({ ...(q && { q }), ...(filter !== "all" && { filter }), ...over });
    if (p.get("page") === "1") p.delete("page");
    if (p.get("filter") === "all") p.delete("filter");
    return p.toString();
  };
  const exportQs = qs({ page: "1" });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Restaurants</h1>
        <p className="mt-1 text-sm text-muted">Every restaurant on Regulars. Open one for contact details, performance and controls.</p>
      </div>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <form className="w-full max-w-xs" action="/admin/restaurants">
            {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search name, slug or city, then Enter"
              maxLength={80}
              leading={<Search className="size-4" />}
              aria-label="Search restaurants"
              className="h-9"
            />
          </form>
          <nav aria-label="Filter by plan" className="flex gap-1">
            {FILTERS.map((f) => (
              <Link
                key={f.value}
                href={`/admin/restaurants?${qs({ filter: f.value, page: "1" })}`}
                aria-current={f.value === filter ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors",
                  f.value === filter ? "bg-surface-2 text-ink" : "text-muted hover:text-ink",
                )}
              >
                {f.label}
              </Link>
            ))}
          </nav>
          <span className="text-[13px] text-muted">{total} {total === 1 ? "restaurant" : "restaurants"}</span>
          <div className="ml-auto flex gap-1">
            <Button asChild variant="ghost" size="sm">
              <a href={`/admin/restaurants/export?format=csv${exportQs ? `&${exportQs}` : ""}`} download>
                <Download className="size-3.5" /> CSV
              </a>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <a href={`/admin/restaurants/export?format=pdf${exportQs ? `&${exportQs}` : ""}`} download>
                <FileText className="size-3.5" /> PDF report
              </a>
            </Button>
          </div>
        </div>
        <RestaurantTable rows={rows} />
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
            <span>
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              {page > 1 && (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/admin/restaurants?${qs({ page: String(page - 1) })}`}>
                    <ChevronLeft className="size-4" /> Previous
                  </Link>
                </Button>
              )}
              {page < pages && (
                <Button asChild variant="secondary" size="sm">
                  <Link href={`/admin/restaurants?${qs({ page: String(page + 1) })}`}>
                    Next <ChevronRight className="size-4" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
