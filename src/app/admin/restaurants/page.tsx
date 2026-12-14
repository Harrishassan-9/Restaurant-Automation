import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, PageHeader } from "@/components/ui/misc";
import { listRestaurants } from "@/lib/admin/queries";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { RestaurantTable } from "../restaurant-table";

export const metadata: Metadata = { title: "Restaurants" };

const PAGE_SIZE = 25;

export default async function AdminRestaurants({ searchParams }: PageProps<"/admin/restaurants">) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const page = Math.max(1, Number(typeof sp.page === "string" ? sp.page : 1) || 1);
  const { rows, total } = await listRestaurants(q || null, page, PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const link = (p: number) => `/admin/restaurants?${new URLSearchParams({ ...(q && { q }), page: String(p) })}`;

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader title="Restaurants" description={`${total} registered`} />
      <form className="flex max-w-md gap-2" action="/admin/restaurants">
        <div className="flex-1">
          <Input name="q" defaultValue={q} placeholder="Search by name, slug or city" leading={<Search className="size-4" />} aria-label="Search restaurants" />
        </div>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>
      <Card className="overflow-hidden">
        <RestaurantTable rows={rows} />
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-sm text-muted">
            <span>
              Page {page} of {pages}
            </span>
            <div className="flex gap-2">
              {page > 1 ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={link(page - 1)}>
                    <ChevronLeft className="size-4" /> Previous
                  </Link>
                </Button>
              ) : null}
              {page < pages ? (
                <Button asChild variant="secondary" size="sm">
                  <Link href={link(page + 1)}>
                    Next <ChevronRight className="size-4" />
                  </Link>
                </Button>
              ) : null}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
