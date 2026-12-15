import "server-only";
import { z } from "zod";

/** Server-only secrets. Importing this file from a client component fails the build. */
const serverSchema = z
  .object({
    SUPABASE_SECRET_KEY: z.string().min(20),
    GUEST_SESSION_SECRET: z.string().min(32, "GUEST_SESSION_SECRET must be at least 32 characters"),
    /** Guest phone codes: "dev" shows the code on screen and in logs. */
    OTP_DELIVERY_MODE: z.enum(["dev", "sms", "whatsapp"]).default("dev"),
    /** Restaurant email codes: "dev" shows the code on screen and in logs. */
    EMAIL_DELIVERY_MODE: z.enum(["dev", "resend"]).default("dev"),
    RESEND_API_KEY: z.string().optional(),
    EMAIL_FROM: z.string().default("Regulars <onboarding@resend.dev>"),
    /** Shared reviewer account: its sign-in code is shown on screen, never emailed. */
    DEMO_ACCOUNT_EMAIL: z.email().optional().or(z.literal("").transform(() => undefined)),
    /** WhatsApp campaigns: "dev" records messages without sending; "meta" uses the WhatsApp Cloud API. */
    WHATSAPP_DELIVERY_MODE: z.enum(["dev", "meta"]).default("dev"),
    WHATSAPP_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().regex(/^\d+$/).optional(),
    /** Approved template names are `${prefix}_nudge` and `${prefix}_winback`. */
    WHATSAPP_TEMPLATE_PREFIX: z.string().regex(/^[a-z0-9_]+$/).default("regulars"),
    STRIPE_SECRET_KEY: z.string().startsWith("sk_"),
    STRIPE_WEBHOOK_SECRET: z.string().startsWith("whsec_"),
  })
  .refine((env) => env.EMAIL_DELIVERY_MODE !== "resend" || !!env.RESEND_API_KEY, {
    message: "RESEND_API_KEY is required when EMAIL_DELIVERY_MODE=resend",
    path: ["RESEND_API_KEY"],
  })
  .refine((env) => env.WHATSAPP_DELIVERY_MODE !== "meta" || (!!env.WHATSAPP_TOKEN && !!env.WHATSAPP_PHONE_NUMBER_ID), {
    message: "WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are required when WHATSAPP_DELIVERY_MODE=meta",
    path: ["WHATSAPP_TOKEN"],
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
