import "server-only";
import { z } from "zod";

/** Server-only secrets. Importing this file from a client component fails the build. */
const serverSchema = z.object({
  SUPABASE_SECRET_KEY: z.string().min(20),
  GUEST_SESSION_SECRET: z.string().min(32, "GUEST_SESSION_SECRET must be at least 32 characters"),
  OTP_DELIVERY_MODE: z.enum(["dev", "sms", "whatsapp"]).default("dev"),
  STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
  STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
});

export type ServerEnv = z.infer<typeof serverSchema>;

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid server environment — check .env:\n${z.prettifyError(parsed.error)}`);
  }
  cached = parsed.data;
  return cached;
}
