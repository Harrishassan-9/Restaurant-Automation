import { Circle, CircleCheck, CreditCard, PlugZap, Rocket, ShieldCheck, UserRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Badge, Card } from "@/components/ui/misc";
import { ThemePicker } from "@/components/ui/theme-toggle";
import { getAdminSnapshot } from "@/lib/admin/overview";
import { serverEnv } from "@/lib/env.server";
import { formatDate } from "@/lib/format";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { PageSkeleton } from "../page-skeleton";
import { AdminProfileForm, RemoveAdminButton, SignOutButton } from "./settings-client";

export const metadata: Metadata = { title: "Settings" };

const TABS = [
  { id: "start", label: "Get started", icon: Rocket },
  { id: "profile", label: "Profile", icon: UserRound },
  { id: "admins", label: "Admins", icon: ShieldCheck },
  { id: "plans", label: "Plans and pricing", icon: CreditCard },
  { id: "connections", label: "Connections", icon: PlugZap },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminSettings(props: PageProps<"/admin/settings">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminSettingsContent {...props} />
    </Suspense>
  );
}

async function AdminSettingsContent({ searchParams }: PageProps<"/admin/settings">) {
  const snap = await getAdminSnapshot();
  const raw = (await searchParams).tab;
  const tab: Tab = TABS.some((t) => t.id === raw) ? (raw as Tab) : "profile";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted">Your profile, the platform team, plans and the services Regulars connects to.</p>
      </div>

      <nav className="flex gap-6 overflow-x-auto border-b border-line" aria-label="Settings sections">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={`/admin/settings?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 pb-2.5 text-sm font-medium transition-colors",
              tab === t.id ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
            )}
          >
            <t.icon className="size-4" />
            {t.label}
          </Link>
        ))}
      </nav>

      {tab === "start" && <GetStarted items={snap.setup} />}
      {tab === "profile" && <Profile name={snap.admin.name} email={snap.admin.email} />}
      {tab === "admins" && <Admins meId={snap.admin.id} />}
      {tab === "plans" && <Plans />}
      {tab === "connections" && <Connections />}
    </div>
  );
}

function Section({ title, description, aside, children }: { title: string; description?: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{title}</p>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        {aside}
      </div>
      {children}
    </Card>
  );
}

function GetStarted({ items }: { items: { label: string; done: boolean; hint: string }[] }) {
  const done = items.filter((i) => i.done).length;
  return (
    <Section title="Launch checklist" description="What it takes for the platform to run for real, not in demo mode." aside={<Badge tone={done === items.length ? "success" : "neutral"}>{done} of {items.length} done</Badge>}>
      <ul className="divide-y divide-line rounded-lg border border-line">
        {items.map((i) => (
          <li key={i.label} className="flex items-start gap-3 px-4 py-3.5">
            {i.done ? <CircleCheck className="mt-0.5 size-5 shrink-0 text-success" /> : <Circle className="mt-0.5 size-5 shrink-0 text-subtle" />}
            <div className="min-w-0 flex-1">
              <p className={i.done ? "text-muted" : "font-medium"}>{i.label}</p>
              {!i.done && <p className="mt-0.5 text-[13px] text-muted">{i.hint}</p>}
            </div>
            {i.done && <span className="text-[13px] text-success">Done</span>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Profile({ name, email }: { name: string | null; email: string }) {
  return (
    <div className="grid gap-6">
      <Section title="Your profile" description="How you appear to the rest of the platform team.">
        <AdminProfileForm fullName={name ?? ""} email={email} />
      </Section>
      <Section title="Appearance" description="Light, dark, or follow this device. The sun and moon button at the top switches in one click.">
        <ThemePicker />
      </Section>
      <Section title="Session" description="Sign out of the admin console on this device.">
        <SignOutButton />
      </Section>
    </div>
  );
}

async function Admins({ meId }: { meId: string }) {
  const db = createAdminClient();
  const { data: admins, error } = await db.from("platform_admins").select("user_id, note, created_at").order("created_at");
  if (error) throw error;
  const { data: profiles, error: profileError } = await db
    .from("profiles")
    .select("id, full_name, email")
    .in(
      "id",
      (admins ?? []).map((a) => a.user_id),
    );
  if (profileError) throw profileError;
  const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

  return (
    <Section
      title="Platform admins"
      description="People who can open this console: every restaurant, revenue and user. Only an admin can add another admin, with Add admin at the top of any page."
      aside={<Badge>{admins?.length ?? 0} admins</Badge>}
    >
      <ul className="divide-y divide-line rounded-lg border border-line">
        {(admins ?? []).map((a) => {
          const p = byId.get(a.user_id);
          const name = p?.full_name ?? p?.email ?? "Unknown";
          return (
            <li key={a.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-brand-ink">{name[0]?.toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {name}
                  {a.user_id === meId && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
                </p>
                <p className="truncate text-[13px] text-muted">
                  {p?.full_name ? `${p.email} · ` : ""}since {formatDate(a.created_at, { day: "numeric", month: "short", year: "numeric" })}
                  {a.note ? ` · ${a.note}` : ""}
                </p>
              </div>
              {a.user_id !== meId && <RemoveAdminButton userId={a.user_id} name={name} />}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

async function Plans() {
  const { data: plans, error } = await createAdminClient().from("plans").select("tier, name, tagline, price_minor, currency, max_branches, max_loyalty_members, max_staff_seats, stripe_price_id, is_public").order("sort_order");
  if (error) throw error;
  const limit = (n: number | null) => (n === null ? "Unlimited" : n.toLocaleString("en-US"));

  return (
    <Section title="Plans and pricing" description="What restaurants pay and what each plan allows. Prices and limits live in the plans table; Stripe holds the price restaurants are charged.">
      <div className="grid gap-4 md:grid-cols-2">
        {(plans ?? []).map((p) => (
          <div key={p.tier} className="rounded-lg border border-line p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{p.name}</p>
              <Badge tone={p.is_public ? "brand" : "neutral"}>{p.is_public ? "On sale" : "Hidden"}</Badge>
            </div>
            <p className="mt-1 text-[13px] text-muted">{p.tagline}</p>
            <p className="mt-4 text-3xl font-semibold tabular-nums">
              {p.price_minor === 0 ? "Free" : `$${(p.price_minor / 100).toLocaleString("en-US")}`}
              {p.price_minor > 0 && <span className="text-sm font-normal text-muted"> / month per restaurant</span>}
            </p>
            <dl className="mt-4 grid gap-2 border-t border-line pt-4 text-[13px]">
              <Row label="Loyalty members" value={limit(p.max_loyalty_members)} />
              <Row label="Branches" value={limit(p.max_branches)} />
              <Row label="Staff seats" value={limit(p.max_staff_seats)} />
              <Row label="Stripe price" value={p.price_minor === 0 ? "Not billed" : p.stripe_price_id ? "Connected" : "Missing: run npm run stripe:setup"} />
            </dl>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}

async function Connections() {
  const env = serverEnv();
  const db = createAdminClient();
  const [{ data: lastEvent }, { count: failed }] = await Promise.all([
    db.from("stripe_events").select("type, received_at").order("received_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("stripe_events").select("id", { count: "exact", head: true }).not("error", "is", null),
  ]);
  const stripeTest = env.STRIPE_SECRET_KEY.startsWith("sk_test_");

  const items: { name: string; status: { label: string; tone: "success" | "warning" | "neutral" }; detail: string; change: string }[] = [
    {
      name: "Stripe payments",
      status: stripeTest ? { label: "Test mode", tone: "warning" } : { label: "Live", tone: "success" },
      detail: lastEvent
        ? `Last webhook: ${lastEvent.type} on ${formatDate(lastEvent.received_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${failed ? `, ${failed} failed` : ""}.`
        : "No webhook events received yet.",
      change: "STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET on Vercel.",
    },
    {
      name: "Sign-in emails",
      status: env.EMAIL_DELIVERY_MODE === "resend" ? { label: "Sending", tone: "success" } : { label: "Demo mode", tone: "warning" },
      detail: env.EMAIL_DELIVERY_MODE === "resend" ? `Sent from ${env.EMAIL_FROM} through Resend.` : "Codes are shown on screen instead of emailed.",
      change: "EMAIL_DELIVERY_MODE, RESEND_API_KEY and EMAIL_FROM on Vercel.",
    },
    {
      name: "Demo account",
      status: env.DEMO_ACCOUNT_EMAIL ? { label: "On", tone: "success" } : { label: "Off", tone: "neutral" },
      detail: env.DEMO_ACCOUNT_EMAIL ? `${env.DEMO_ACCOUNT_EMAIL} always sees its code on screen, for reviewers.` : "No shared reviewer account.",
      change: "DEMO_ACCOUNT_EMAIL on Vercel.",
    },
    {
      name: "Guest phone codes",
      status: env.OTP_DELIVERY_MODE === "dev" ? { label: "Demo mode", tone: "warning" } : { label: "Sending", tone: "success" },
      detail: env.OTP_DELIVERY_MODE === "dev" ? "Guests see their code on screen." : `Codes are sent by ${env.OTP_DELIVERY_MODE === "sms" ? "SMS" : "WhatsApp"}.`,
      change: "OTP_DELIVERY_MODE on Vercel.",
    },
    {
      name: "WhatsApp campaigns",
      status: env.WHATSAPP_DELIVERY_MODE === "meta" ? { label: "Sending", tone: "success" } : { label: "Demo mode", tone: "warning" },
      detail: env.WHATSAPP_DELIVERY_MODE === "meta" ? "Sent through the WhatsApp Cloud API." : "Messages are recorded in the outbox, not sent.",
      change: "WHATSAPP_DELIVERY_MODE, WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID on Vercel (needs an approved Business number).",
    },
  ];

  return (
    <Section title="Connections" description="Services the platform depends on and whether they are live. These are set with environment variables, so they change on Vercel, not here.">
      <ul className="divide-y divide-line rounded-lg border border-line">
        {items.map((i) => (
          <li key={i.name} className="grid gap-1 px-4 py-4 sm:grid-cols-[200px_minmax(0,1fr)_auto] sm:items-center sm:gap-4">
            <p className="font-medium">{i.name}</p>
            <div className="min-w-0">
              <p className="text-sm">{i.detail}</p>
              <p className="mt-0.5 text-[13px] text-muted">Change with {i.change}</p>
            </div>
            <Badge tone={i.status.tone} className="justify-self-start">
              {i.status.label}
            </Badge>
          </li>
        ))}
      </ul>
    </Section>
  );
}
