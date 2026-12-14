import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUser, type SessionUser } from "./session";

const log = createLogger("auth.admin");

/**
 * Gate for /admin. Non-admins get a 404 (we don't advertise the console).
 * Admin pages then use the service-role client, so this check is the only
 * thing standing between a user and every tenant's data — keep it first.
 */
export const requirePlatformAdmin = cache(async (): Promise<SessionUser> => {
  const user = await requireUser("/admin");
  const { data, error } = await createAdminClient().from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (error) {
    log.error("platform_admins lookup failed", { userId: user.id, error });
    throw error;
  }
  if (!data) {
    log.warn("non-admin tried to open admin console", { userId: user.id });
    notFound();
  }
  return user;
});
