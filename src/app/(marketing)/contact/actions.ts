"use server";

import { z } from "zod";
import { fail, fieldErrorsFrom, ok, type ActionResult } from "@/lib/action-result";
import { createLogger } from "@/lib/logger";
import { normalizePkMobile } from "@/lib/phone";
import { getClientIp, getRequestId } from "@/lib/request";
import { createAdminClient } from "@/lib/supabase/admin";

const log = createLogger("contact");

const MAX_PER_HOUR = 5;

const schema = z.object({
  kind: z.enum(["sales", "support"]),
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email")),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((v, ctx) => {
      if (!v) return null;
      const e164 = normalizePkMobile(v);
      if (!e164) {
        ctx.addIssue({ code: "custom", message: "Enter a Pakistani mobile number" });
        return z.NEVER;
      }
      return e164;
    }),
  restaurant: z.string().trim().max(120).optional(),
  topic: z.string().trim().max(60).optional(),
  message: z.string().trim().min(10, "Tell us a little more (10+ characters)").max(4000),
  /** Honeypot: humans never fill this hidden field. */
  website: z.string().max(0).optional(),
});

export type ContactInput = z.input<typeof schema>;

export async function sendContactMessage(input: ContactInput): Promise<ActionResult<{ id: string }>> {
  const l = log.child({ requestId: await getRequestId(), kind: input.kind });
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Please check the highlighted fields.", { fieldErrors: fieldErrorsFrom(parsed.error) });
  if (parsed.data.website) return ok({ id: "ignored" }); // bot filled the honeypot
  const { website, ...data } = parsed.data;
  void website;

  const ip = await getClientIp();
  const admin = createAdminClient();

  if (ip) {
    const { count } = await admin
      .from("contact_messages")
      .select("id", { count: "exact", head: true })
      .eq("ip_address", ip)
      .gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    if ((count ?? 0) >= MAX_PER_HOUR) {
      l.warn("contact rate limited", { ip });
      return fail("You've sent several messages already. We'll reply soon.");
    }
  }

  const { data: row, error } = await admin
    .from("contact_messages")
    .insert({ ...data, restaurant: data.restaurant || null, topic: data.topic || null, ip_address: ip })
    .select("id")
    .single();
  if (error) {
    l.error("could not save contact message", { error });
    return fail("We couldn't send your message. Please try again.");
  }
  l.info("contact message received", { id: row.id, email: data.email, topic: data.topic });
  return ok({ id: row.id });
}
