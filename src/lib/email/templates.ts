import { site } from "@/lib/site";
import type { Email } from "./send";

/*
 * Transactional email templates.
 *
 * Email clients (Outlook, Gmail, Apple Mail) ignore most modern CSS, so these
 * use nested tables, inline styles, web-safe fonts and bulletproof buttons.
 * Every email ships a plain-text part and a hidden preheader (the preview line
 * shown next to the subject in the inbox).
 */

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const C = {
  canvas: "#f4f2ed",
  card: "#ffffff",
  line: "#e9e5dd",
  ink: "#17140f",
  muted: "#6b655c",
  subtle: "#9a948a",
  brand: "#0b8a5e",
  brandSoft: "#e5f5ee",
} as const;

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

interface LayoutParams {
  appUrl: string;
  preheader: string;
  heading: string;
  /** Pre-rendered, already-escaped HTML rows (<tr>…</tr>). */
  body: string;
  /** Small print under the card. */
  footerNote: string;
}

function layout({ appUrl, preheader, heading, body, footerNote }: LayoutParams): string {
  const logo = new URL("/brand/logo-mark.png", appUrl).toString();
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<title>${escape(heading)}</title>
</head>
<body style="margin:0;padding:0;background:${C.canvas};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all;">${escape(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.canvas};">
  <tr><td align="center" style="padding:40px 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:480px;">
      <tr><td style="padding:0 4px 20px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
          <td style="vertical-align:middle;"><img src="${logo}" width="28" height="28" alt="" style="display:block;border:0;border-radius:6px;"></td>
          <td style="vertical-align:middle;padding-left:10px;font-family:${FONT};font-size:16px;font-weight:700;color:${C.ink};">${site.name}</td>
        </tr></table>
      </td></tr>
      <tr><td style="background:${C.card};border:1px solid ${C.line};border-radius:16px;padding:36px 32px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
          <tr><td style="font-family:${FONT};font-size:22px;line-height:1.3;font-weight:700;color:${C.ink};">${escape(heading)}</td></tr>
          ${body}
        </table>
      </td></tr>
      <tr><td style="padding:24px 8px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${C.subtle};text-align:center;">
        ${footerNote}<br>
        ${site.name} · Loyalty for restaurants and cafés in Pakistan<br>
        <a href="${appUrl}" style="color:${C.subtle};text-decoration:underline;">${escape(new URL(appUrl).host)}</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
}

const paragraph = (html: string, top = 12) =>
  `<tr><td style="padding-top:${top}px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.muted};">${html}</td></tr>`;

/** Bulletproof button: a padded table cell, so it renders in Outlook too. */
const button = (href: string, label: string) => `<tr><td style="padding-top:24px;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td align="center" bgcolor="${C.brand}" style="border-radius:10px;">
      <a href="${escape(href)}" target="_blank" style="display:inline-block;padding:13px 24px;font-family:${FONT};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">${escape(label)}</a>
    </td>
  </tr></table>
</td></tr>`;

/** Raw link for clients that block buttons, wrapped so long URLs don't break the layout. */
const rawLink = (href: string) =>
  paragraph(
    `Or copy and paste this link into your browser:<br><a href="${escape(href)}" target="_blank" style="color:${C.brand};font-size:13px;word-break:break-all;">${escape(href)}</a>`,
    16,
  );

const divider = `<tr><td style="padding-top:28px;"><div style="height:1px;line-height:1px;background:${C.line};">&nbsp;</div></td></tr>`;

// -----------------------------------------------------------------------------

export function signInCodeEmail(params: {
  to: string;
  code: string;
  purpose: "register" | "login";
  restaurantName?: string;
  /** One-click fallback link (/auth/confirm?token_hash=…). */
  link: string;
  appUrl: string;
  expiresInMinutes: number;
}): Email {
  const registering = params.purpose === "register";
  const heading = registering
    ? `Confirm your email to register ${params.restaurantName ?? "your restaurant"}`
    : `Sign in to ${site.name}`;
  const buttonLabel = registering ? "Confirm my email" : `Sign in to ${site.name}`;
  const spaced = params.code.split("").join(" ");

  const body = [
    paragraph(`Enter this code on the ${registering ? "registration" : "sign-in"} screen. It expires in ${params.expiresInMinutes} minutes.`),
    `<tr><td style="padding-top:24px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td align="center" style="background:${C.brandSoft};border-radius:12px;padding:20px 12px;font-family:${MONO};font-size:32px;line-height:1;font-weight:700;letter-spacing:8px;color:${C.ink};">${escape(params.code)}</td>
      </tr></table>
    </td></tr>`,
    divider,
    `<tr><td style="padding-top:24px;font-family:${FONT};font-size:15px;font-weight:600;color:${C.ink};">Code not working?</td></tr>`,
    paragraph(
      registering
        ? "Confirm with one click instead. You'll continue setting up your restaurant from there."
        : "Sign in with one click instead. The button works once, on the device where you open it.",
      6,
    ),
    button(params.link, buttonLabel),
    rawLink(params.link),
  ].join("\n");

  const html = layout({
    appUrl: params.appUrl,
    preheader: `Your code is ${spaced}. It expires in ${params.expiresInMinutes} minutes.`,
    heading,
    body,
    footerNote: `This code was requested for ${escape(params.to)}. If this wasn't you, you can safely ignore this email. Never share this code: ${site.name} staff will never ask for it.`,
  });

  const text = [
    heading,
    "",
    `Your code: ${params.code}`,
    `It expires in ${params.expiresInMinutes} minutes.`,
    "",
    "Code not working? Open this link instead (works once):",
    params.link,
    "",
    `Requested for ${params.to}. If this wasn't you, ignore this email. Never share this code.`,
  ].join("\n");

  return { to: params.to, subject: `${params.code} is your ${site.name} code`, html, text };
}

export function invitationEmail(params: {
  to: string;
  restaurantName: string;
  inviterName: string | null;
  role: "manager" | "staff";
  url: string;
  appUrl: string;
}): Email {
  const who = params.inviterName ?? "Your team";
  const heading = `Join ${params.restaurantName} on ${site.name}`;
  const roleLine =
    params.role === "manager"
      ? "As a manager you can stamp visits, redeem rewards, see customers and invite cashiers."
      : "As staff you can stamp visits and redeem rewards at the till.";

  const body = [
    paragraph(`<strong style="color:${C.ink};">${escape(who)}</strong> invited you to join <strong style="color:${C.ink};">${escape(params.restaurantName)}</strong> as ${params.role === "manager" ? "a manager" : "staff"}.`),
    paragraph(escape(roleLine)),
    button(params.url, `Join ${params.restaurantName}`),
    rawLink(params.url),
    divider,
    paragraph(`There's no password. When you open the link we'll email a one-time code to ${escape(params.to)}.`, 20),
  ].join("\n");

  const html = layout({
    appUrl: params.appUrl,
    preheader: `${who} invited you to ${params.restaurantName}. The link expires in 7 days.`,
    heading,
    body,
    footerNote: `This invitation was sent to ${escape(params.to)} and expires in 7 days. Not expecting it? You can ignore this email.`,
  });

  const text = [
    heading,
    "",
    `${who} invited you to join ${params.restaurantName} as ${params.role}.`,
    roleLine,
    "",
    `Join: ${params.url}`,
    "",
    `No password: we'll email a one-time code to ${params.to}. The link expires in 7 days.`,
  ].join("\n");

  return {
    to: params.to,
    subject: `${params.inviterName ? `${params.inviterName} invited you` : "You're invited"} to ${params.restaurantName} on ${site.name}`,
    html,
    text,
  };
}

export function adminAccessEmail(params: { to: string; inviterName: string | null; url: string; appUrl: string }): Email {
  const who = params.inviterName ?? `The ${site.name} team`;
  const heading = `You're now a ${site.name} platform admin`;

  const body = [
    paragraph(`<strong style="color:${C.ink};">${escape(who)}</strong> gave you access to the ${site.name} admin console.`),
    paragraph("You can see every restaurant, revenue and user, change plans and suspend accounts."),
    button(params.url, "Open the admin console"),
    rawLink(params.url),
    divider,
    paragraph(`There's no password. Sign in with a one-time code we email to ${escape(params.to)}.`, 20),
  ].join("\n");

  const html = layout({
    appUrl: params.appUrl,
    preheader: `${who} gave you admin access to ${site.name}.`,
    heading,
    body,
    footerNote: `This was sent to ${escape(params.to)}. Not expecting it? Ask the person who added you to remove the access.`,
  });

  const text = [
    heading,
    "",
    `${who} gave you access to the ${site.name} admin console.`,
    "",
    `Open: ${params.url}`,
    "",
    `No password: sign in with a one-time code we email to ${params.to}.`,
  ].join("\n");

  return { to: params.to, subject: `${who} gave you admin access to ${site.name}`, html, text };
}

export function invoiceReminderEmail(params: { to: string; restaurantName: string; number: string; amount: string; url: string | null; appUrl: string }): Email {
  const heading = `Your ${site.name} invoice ${params.number} is unpaid`;
  const link = params.url ?? new URL("/app", params.appUrl).toString();
  const body = [
    paragraph(`The ${escape(params.amount)} payment for <strong style="color:${C.ink};">${escape(params.restaurantName)}</strong> hasn't gone through yet.`),
    paragraph("Until it does, your loyalty card stays live but we may pause Pro features. Paying takes a minute."),
    button(link, params.url ? "Pay invoice" : `Open ${site.name}`),
    rawLink(link),
  ].join("\n");
  const html = layout({
    appUrl: params.appUrl,
    preheader: `Invoice ${params.number} for ${params.amount} is waiting.`,
    heading,
    body,
    footerNote: `Sent to ${escape(params.to)} as the owner of ${escape(params.restaurantName)}. Already paid? You can ignore this email.`,
  });
  const text = [heading, "", `${params.amount} for ${params.restaurantName} is unpaid.`, "", `Pay: ${link}`].join("\n");
  return { to: params.to, subject: `Reminder: invoice ${params.number} (${params.amount}) is unpaid`, html, text };
}
