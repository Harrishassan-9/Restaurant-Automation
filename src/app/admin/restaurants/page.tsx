import { ChevronLeft, ChevronRight, Download, FileText, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, PageHeader } from "@/components/ui/misc";
import { listRestaurants, type PlanFilter } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { cn } from "@/lib/utils";
import { RestaurantTable } from "../restaurant-table";

export const metadata: Metadata = { title: "Restaurants" };

const PAGE_SIZE = 25;
const FILTERS: { value: PlanFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "live", label: "Live (paying)" },
  { value: "unpaid", label: "Not paid" },
];

export default async function AdminRestaurants({ searchParams }: PageProps<"/admin/restaurants">) {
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
    <div className="grid gap-6 animate-fade-up">
      <PageHeader
        title="Restaurants"
        description={`${total} ${filter === "all" ? "registered" : filter === "live" ? "live" : "not paid"}. Click a row for contact details, performance and controls.`}
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <a href={`/admin/restaurants/export?format=csv${exportQs ? `&${exportQs}` : ""}`} download>
                <Download className="size-3.5" /> CSV
              </a>
            </Button>
            <Button asChild size="sm">
              <a href={`/admin/restaurants/export?format=pdf${exportQs ? `&${exportQs}` : ""}`} download>
                <FileText className="size-3.5" /> PDF
              </a>
            </Button>
          </>
        }
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <form className="flex gap-2 lg:w-96" action="/admin/restaurants">
          {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
          <div className="flex-1">
            <Input name="q" defaultValue={q} placeholder="Search name, slug or city" leading={<Search className="size-4" />} aria-label="Search restaurants" />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <nav aria-label="Filter by plan" className="flex gap-1 rounded-lg border border-line bg-surface p-1">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={`/admin/restaurants?${qs({ filter: f.value, page: "1" })}`}
              aria-current={f.value === filter ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors",
                f.value === filter ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-2 hover:text-ink",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </div>
      <Card className="overflow-hidden">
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
