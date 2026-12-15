import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { createLogger } from "@/lib/logger";
import { menuImageUrl } from "@/lib/menu-image";
import { createClient } from "@/lib/supabase/server";
import { MenuEditor, type MenuCategory, type MenuItem } from "./menu-editor";

export const metadata: Metadata = { title: "Menu" };

const log = createLogger("menu.page");

export default function MenuPage({ params }: PageProps<"/app/[org]/menu">) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-6">
          <Skeleton className="h-9 w-48" />
          <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Skeleton className="h-80 rounded-xl" />
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-64 rounded-xl" />
              ))}
            </div>
          </div>
        </div>
      }
    >
      <Menu params={params} />
    </Suspense>
  );
}

async function Menu({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [cats, items] = await Promise.all([
    supabase.from("menu_categories").select("id, name, description, sort_order, is_active").eq("organization_id", orgId).order("sort_order").order("created_at"),
    supabase
      .from("menu_items")
      .select("id, category_id, name, description, price_minor, image_path, tags, is_available, is_featured")
      .eq("organization_id", orgId)
      .order("sort_order")
      .order("created_at"),
  ]);
  const failed = cats.error ?? items.error;
  if (failed) {
    log.error("could not load menu", { orgId, error: failed });
    throw failed;
  }

  const categories: MenuCategory[] = (cats.data ?? []).map((c) => ({ id: c.id, name: c.name, description: c.description ?? "", isActive: c.is_active }));
  const menuItems: MenuItem[] = (items.data ?? []).map((i) => ({
    id: i.id,
    categoryId: i.category_id,
    name: i.name,
    description: i.description ?? "",
    priceMinor: i.price_minor,
    imageUrl: menuImageUrl(i.image_path),
    tags: i.tags,
    isAvailable: i.is_available,
    isFeatured: i.is_featured,
  }));

  return <MenuEditor slug={org} categories={categories} items={menuItems} canEdit={ctx.restaurant.role !== "staff"} />;
}
