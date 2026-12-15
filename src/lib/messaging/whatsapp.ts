import "server-only";
import { serverEnv } from "@/lib/env.server";
import { createLogger } from "@/lib/logger";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * WhatsApp delivery for guest campaigns.
 *
 *   dev   messages are written to the outbox with status "dev" (nothing sent)
 *   meta  WhatsApp Cloud API. Business-initiated messages must use templates
 *         approved in Meta Business Manager: `${prefix}_nudge`, `${prefix}_winback`,
 *         each with body parameters {{1}} restaurant, {{2}} reward/progress.
 *
 * Every message is recorded in public.messages (audit + the owner's outbox).
 */

const log = createLogger("messaging.whatsapp");
const GRAPH = "https://graph.facebook.com/v21.0";

export type CampaignKind = "nudge" | "winback";

export interface OutgoingMessage {
  organizationId: string;
  customerId: string;
  phone: string;
  kind: CampaignKind;
  body: string;
  params: string[];
  createdBy: string;
}

async function sendViaMeta(phone: string, template: string, params: string[]) {
  const env = serverEnv();
  const res = await fetch(`${GRAPH}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: phone.replace(/^\+/, ""),
      type: "template",
      template: {
        name: template,
        language: { code: "en" },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text: text.slice(0, 200) })) }],
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { messages?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `WhatsApp API ${res.status}`);
  return json.messages?.[0]?.id ?? null;
}

/** Sends (or records, in dev mode) a batch. Failures are recorded per message, never thrown. */
export async function deliver(messages: OutgoingMessage[]): Promise<{ sent: number; failed: number; dev: number }> {
  const env = serverEnv();
  const admin = createAdminClient();
  const totals = { sent: 0, failed: 0, dev: 0 };

  for (const m of messages) {
    let status: "sent" | "failed" | "dev" = "dev";
    let providerId: string | null = null;
    let error: string | null = null;
    if (env.WHATSAPP_DELIVERY_MODE === "meta") {
      try {
        providerId = await sendViaMeta(m.phone, `${env.WHATSAPP_TEMPLATE_PREFIX}_${m.kind}`, m.params);
        status = "sent";
      } catch (err) {
        status = "failed";
        error = err instanceof Error ? err.message.slice(0, 300) : "send failed";
        log.warn("whatsapp send failed", { kind: m.kind, phone: m.phone, error: err });
      }
    }
    totals[status]++;
    const { error: insertError } = await admin.from("messages").insert({
      organization_id: m.organizationId,
      customer_id: m.customerId,
      phone_e164: m.phone,
      kind: m.kind,
      body: m.body,
      status,
      provider_id: providerId,
      error,
      created_by: m.createdBy,
      sent_at: status === "sent" ? new Date().toISOString() : null,
    });
    if (insertError) log.error("could not record message", { error: insertError });
  }
  log.info("campaign delivered", { mode: env.WHATSAPP_DELIVERY_MODE, ...totals });
  return totals;
}

export const whatsappMode = () => serverEnv().WHATSAPP_DELIVERY_MODE;
