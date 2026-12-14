import "server-only";
import { serverEnv } from "@/lib/env.server";
import { createLogger } from "@/lib/logger";

const log = createLogger("email");

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends through Resend's HTTP API (no SDK needed). In dev mode the email is
 * not sent; callers surface the content instead (terminal + on-screen).
 */
export async function sendEmail(email: Email): Promise<{ delivered: boolean }> {
  const env = serverEnv();

  if (env.EMAIL_DELIVERY_MODE === "dev") {
    log.info("dev mode — email not sent", { to: email.to, subject: email.subject });
    return { delivered: false };
  }

  const done = log.time("resend.send", { to: email.to, subject: email.subject });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
  });

  if (!res.ok) {
    const body = await res.text();
    log.error("resend rejected email", { to: email.to, status: res.status, body });
    throw new Error(`Email delivery failed (${res.status})`);
  }
  done({ status: res.status });
  return { delivered: true };
}
