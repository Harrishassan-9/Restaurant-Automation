import "server-only";
import { cache } from "react";
import { DEFAULT_BRAND_COLOR } from "@/lib/brand-color";
import { createLogger } from "@/lib/logger";
import { menuImageUrl } from "@/lib/menu-image";
import { createClient } from "@/lib/supabase/server";

const log = createLogger("restaurant.brand");

export interface RestaurantBrand {
  logoUrl: string | null;
  /** Card colour, taken from the logo when one is uploaded. */
  brandColor: string;
}

/** Logo and card colour. Cached per request (the sidebar and the page both ask). */
export const getRestaurantBrand = cache(async (organizationId: string): Promise<RestaurantBrand> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("organizations").select("logo_path, brand_color").eq("id", organizationId).maybeSingle();
  if (error) {
    // Only costs the initials and default colour; never break the page over it.
    log.warn("could not load brand", { organizationId, error });
    return { logoUrl: null, brandColor: DEFAULT_BRAND_COLOR };
  }
  return { logoUrl: menuImageUrl(data?.logo_path ?? null), brandColor: data?.brand_color ?? DEFAULT_BRAND_COLOR };
});
