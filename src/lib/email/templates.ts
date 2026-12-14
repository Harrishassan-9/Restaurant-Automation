import { site } from "@/lib/site";
import type { Email } from "./send";

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function signInCodeEmail(params: { to: string; code: string; purpose: "register" | "login"; restaurantName?: string }): Email {
  const heading =
    params.purpose === "register"
      ? `Confirm your email to register ${params.restaurantName ? escape(params.restaurantName) : "your restaurant"}`
      : `Your ${site.name} sign-in code`;

  const html = `<!doctype html><html><body style="margin:0;background:#faf9f6;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#17140f">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
    <table role="presentation" width="100%" style="max-width:440px;background:#fff;border:1px solid #e9e5dd;border-radius:16px;padding:32px">
      <tr><td style="font-weight:600;font-size:15px;color:#0b8a5e">${site.name}</td></tr>
      <tr><td style="padding-top:20px;font-size:20px;font-weight:600;line-height:1.3">${heading}</td></tr>
      <tr><td style="padding-top:12px;font-size:14px;color:#6b655c">Enter this code to continue. It expires in 1 hour.</td></tr>
      <tr><td style="padding:24px 0"><div style="font-size:32px;letter-spacing:10px;font-weight:600;font-family:ui-monospace,Menlo,monospace;background:#f4f2ed;border-radius:12px;padding:16px;text-align:center">${escape(params.code)}</div></td></tr>
      <tr><td style="font-size:12px;color:#9a948a">If you didn't request this, you can ignore this email.</td></tr>
    </table>
  </td></tr></table></body></html>`;

  return {
    to: params.to,
    subject: `${params.code} is your ${site.name} code`,
    html,
    text: `${heading}\n\nYour code: ${params.code}\nIt expires in 1 hour. If you didn't request this, ignore this email.`,
  };
}
