import "server-only";
import { cache } from "react";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { serverEnv } from "@/lib/env.server";
import { isoDaysAgo } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPlatformStats, listRestaurants, type RestaurantRow } from "./queries";

/*
 * One read of "what is going on" for the admin console, shared by the sidebar
 * (counts, Needs you card) and the overview page in the same request.
 */

export type TaskTone = "brand" | "warning" | "danger";

export interface AdminTask {
  key: string;
  kind: "due" | "reply" | "risk";
  title: string;
  /** The restaurant or sender the task is about. */
  subject: string;
  tag: { label: string; tone: TaskTone };
  href: string;
  cta: string;
}

export interface SetupItem {
  label: string;
  done: boolean;
  hint: string;
}

export interface FeedItem {
  id: string;
  at: string;
  restaurant: string;
  guest: string;
  billMinor: number;
  reward: boolean;
}

const firstName = (name: string | null) => name?.trim().split(/\s+/)[0] || null;

function tasksFrom(rows: RestaurantRow[], messages: { id: string; name: string; kind: string; topic: string | null; restaurant: string | null }[]): AdminTask[] {
  const now = Date.parse(isoDaysAgo(0));
  const twoDaysAgo = isoDaysAgo(2);
  const weekAgo = isoDaysAgo(7);
  // Money first, then people waiting on a reply, then restaurants at risk.
  const due: AdminTask[] = [];
  const replies: AdminTask[] = [];
  const risk: AdminTask[] = [];

  for (const r of rows) {
    // Name the restaurant: owner names are often a team ("Wild Rice team"), not a person.
    const contact = r.owner_name ?? r.owner_email ?? r.name;
    const href = `/admin/restaurants/${r.id}`;
    if (r.subscription_status === "past_due") {
      due.push({ key: `due-${r.id}`, kind: "due", title: `Chase payment from ${r.name}`, subject: contact, tag: { label: "Past due", tone: "danger" }, href, cta: "Open" });
    } else if (r.status === "active" && r.plan === "starter" && r.created_at < twoDaysAgo) {
      const days = Math.floor((now - Date.parse(r.created_at)) / 86_400_000);
      risk.push({ key: `live-${r.id}`, kind: "risk", title: `Help ${r.name} go live`, subject: contact, tag: { label: `Not live for ${days} days`, tone: "warning" }, href, cta: "Open" });
    } else if (r.status === "active" && r.plan === "pro" && (!r.last_visit_at || r.last_visit_at < weekAgo)) {
      risk.push({ key: `quiet-${r.id}`, kind: "risk", title: `Check in with ${r.name}`, subject: contact, tag: { label: "No visits in 7 days", tone: "warning" }, href, cta: "Open" });
    }
  }
  for (const m of messages) {
    replies.push({
      key: `msg-${m.id}`,
      kind: "reply",
      title: `Reply to ${firstName(m.name) ?? m.name}`,
      subject: m.restaurant || m.topic || (m.kind === "support" ? "Support request" : "Sales enquiry"),
      tag: { label: m.kind === "support" ? "Support" : "Sales", tone: m.kind === "support" ? "warning" : "brand" },
      href: "/admin/messages",
      cta: "Reply",
    });
  }
  return [...due, ...replies, ...risk];
}

export const getAdminSnapshot = cache(async () => {
  const admin = await requirePlatformAdmin();
  const db = createAdminClient();
  const [stats, list, messages, profile, proPlan, webhookEvents, admins, users, visits] = await Promise.all([
    getPlatformStats(),
    listRestaurants(null, 1, 200),
    db.from("contact_messages").select("id, name, kind, topic, restaurant").eq("status", "open").order("created_at", { ascending: false }).limit(50),
    db.from("profiles").select("full_name").eq("id", admin.id).maybeSingle(),
    db.from("plans").select("stripe_price_id").eq("tier", "pro").maybeSingle(),
    db.from("stripe_events").select("id", { count: "exact", head: true }),
    db.from("platform_admins").select("user_id", { count: "exact", head: true }),
    db.from("profiles").select("id", { count: "exact", head: true }),
    db
      .from("visits")
      .select("id, created_at, bill_amount_minor, reward_id, organization_id, customer_id")
      .is("voided_at", null)
      .order("created_at", { ascending: false })
      .limit(25),
  ]);
  for (const res of [messages, profile, proPlan, webhookEvents, admins, users, visits]) if (res.error) throw res.error;

  const rows = list.rows;
  const env = serverEnv();

  // Guest names for the feed; phone numbers never leave the server.
  const customerIds = [...new Set((visits.data ?? []).map((v) => v.customer_id))];
  const { data: customers, error: customerError } = customerIds.length
    ? await db.from("customers").select("id, display_name").in("id", customerIds)
    : { data: [], error: null };
  if (customerError) throw customerError;
  const guestName = new Map((customers ?? []).map((c) => [c.id, c.display_name]));
  const orgName = new Map(rows.map((r) => [r.id, r.name]));

  const feed: FeedItem[] = (visits.data ?? []).map((v) => ({
    id: v.id,
    at: v.created_at,
    restaurant: orgName.get(v.organization_id) ?? "A restaurant",
    guest: guestName.get(v.customer_id) || "A guest",
    billMinor: Number(v.bill_amount_minor),
    reward: !!v.reward_id,
  }));

  const setup: SetupItem[] = [
    { label: "Pro plan priced in Stripe", done: !!proPlan.data?.stripe_price_id, hint: "Run npm run stripe:setup" },
    { label: "Stripe webhook receiving events", done: (webhookEvents.count ?? 0) > 0, hint: "Send a test event from the Stripe dashboard" },
    { label: "First paying restaurant", done: stats.live > 0, hint: "A restaurant upgrades to Pro" },
    { label: "Sign-in emails delivered", done: env.EMAIL_DELIVERY_MODE !== "dev", hint: "Set EMAIL_DELIVERY_MODE on Vercel" },
    { label: "WhatsApp messages sent", done: env.WHATSAPP_DELIVERY_MODE === "meta", hint: "Needs an approved WhatsApp Business number" },
    { label: "A second platform admin", done: (admins.count ?? 0) > 1, hint: "Add one from Users" },
  ];

  return {
    admin: { id: admin.id, email: admin.email, name: profile.data?.full_name ?? null },
    stats,
    rows,
    tasks: tasksFrom(rows, messages.data ?? []),
    openMessages: messages.data?.length ?? 0,
    userCount: users.count ?? 0,
    setup,
    feed,
  };
});

export type AdminSnapshot = Awaited<ReturnType<typeof getAdminSnapshot>>;
