import { Clock, Inbox, Mail, MessageCircle, Phone, Store, Tag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/misc";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate, isoDaysAgo } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import { PageSkeleton } from "../page-skeleton";
import { ResolveButton } from "./resolve-button";

export const metadata: Metadata = { title: "Messages" };

const TABS = [
  { id: "open", label: "Open" },
  { id: "resolved", label: "Resolved" },
  { id: "all", label: "All" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** Static shell: navigation shows the skeleton instantly while the data loads. */
export default function AdminMessages(props: PageProps<"/admin/messages">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminMessagesContent {...props} />
    </Suspense>
  );
}

async function AdminMessagesContent({ searchParams }: PageProps<"/admin/messages">) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const tab: Tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as Tab) : "open";
  const { data, error } = await createAdminClient()
    .from("contact_messages")
    .select("id, kind, name, email, phone, restaurant, topic, message, status, created_at, resolved_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) throw error;

  const all = data ?? [];
  const counts: Record<Tab, number> = { open: all.filter((m) => m.status === "open").length, resolved: all.filter((m) => m.status === "resolved").length, all: all.length };
  const list = tab === "all" ? all : all.filter((m) => m.status === tab);
  const selected = list.find((m) => m.id === sp.id) ?? list[0] ?? null;
  const now = Date.parse(isoDaysAgo(0));
  const href = (next: { tab?: Tab; id?: string }) => {
    const p = new URLSearchParams();
    const t = next.tab ?? tab;
    if (t !== "open") p.set("tab", t);
    if (next.id) p.set("id", next.id);
    const qs = p.toString();
    return `/admin/messages${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 animate-fade-up">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Messages</h1>
        <p className="mt-1 text-sm text-muted">Sales enquiries and support requests from the website and from restaurants inside the app.</p>
      </div>

      {/* Fills the window below the title (top bar 56px + page padding + heading), like a mail app: list and message scroll on their own. */}
      <Card className="grid min-h-[480px] overflow-hidden lg:h-[calc(100dvh-13rem)] lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Inbox list */}
        <div className="flex min-h-0 flex-col border-line lg:border-r">
          <nav aria-label="Message status" className="flex gap-1 border-b border-line px-3 py-2">
            {TABS.map((t) => (
              <Link
                key={t.id}
                href={href({ tab: t.id })}
                aria-current={tab === t.id ? "page" : undefined}
                className={cn("inline-flex items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] font-medium transition-colors", tab === t.id ? "bg-surface-2 text-ink" : "text-muted hover:text-ink")}
              >
                {t.label}
                <span className="text-xs tabular-nums text-subtle">{counts[t.id]}</span>
              </Link>
            ))}
          </nav>
          {list.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-14 text-center">
              <Inbox className="size-7 text-subtle" />
              <p className="font-medium">{tab === "open" ? "Inbox zero" : "Nothing here"}</p>
              <p className="max-w-xs text-sm text-muted">{tab === "open" ? "Every enquiry has been answered." : "Messages show up here once they come in."}</p>
            </div>
          ) : (
            <ul className="max-h-[480px] min-h-0 flex-1 divide-y divide-line overflow-y-auto lg:max-h-none">
              {list.map((m) => {
                const active = selected?.id === m.id;
                return (
                  <li key={m.id}>
                    <Link
                      href={href({ id: m.id })}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn("flex gap-3 px-4 py-3 transition-colors", active ? "bg-surface-2" : "hover:bg-surface-2/50")}
                    >
                      <span className="relative mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand">
                        {initials(m.name)}
                        {m.status === "open" && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-accent" aria-label="Open" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className={cn("truncate text-sm", m.status === "open" ? "font-semibold" : "font-medium text-muted")}>{m.name}</span>
                          <span className="shrink-0 text-xs text-subtle">{ago(now, m.created_at)}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs">
                          <span className={m.kind === "support" ? "font-medium text-warning" : "font-medium text-brand"}>{m.kind === "support" ? "Support" : "Sales"}</span>
                          {m.topic && <span className="truncate text-muted">· {m.topic}</span>}
                        </span>
                        <span className="mt-1 line-clamp-2 text-[13px] text-muted">{m.message}</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Conversation */}
        {selected ? (
          <section className="flex min-h-0 min-w-0 flex-col" aria-label={`Message from ${selected.name}`}>
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-6 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-sm font-semibold text-brand">{initials(selected.name)}</span>
                <div className="min-w-0">
                  <p className="truncate font-semibold">{selected.name}</p>
                  <p className="truncate text-[13px] text-muted">{selected.restaurant ?? selected.email}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={selected.status === "open" ? "warning" : "success"}>{selected.status === "open" ? "Open" : "Resolved"}</Badge>
                <ResolveButton id={selected.id} resolved={selected.status === "resolved"} />
              </div>
            </div>

            <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto px-6 py-5 xl:grid-cols-[minmax(0,1fr)_260px]">
              <div className="min-w-0">
                <p className="text-xs text-subtle">{formatDate(selected.created_at, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</p>
                <div className="mt-2 rounded-xl rounded-tl-sm border border-line bg-canvas px-4 py-3">
                  <p className="whitespace-pre-wrap text-sm leading-6">{selected.message}</p>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button asChild size="sm">
                    <a href={`mailto:${selected.email}?subject=${encodeURIComponent(`Re: ${selected.topic ?? "your message to Regulars"}`)}`}>
                      <Mail className="size-3.5" /> Reply by email
                    </a>
                  </Button>
                  {selected.phone && (
                    <Button asChild size="sm" variant="secondary">
                      <a href={`https://wa.me/${selected.phone.replace(/^\+/, "")}`} target="_blank" rel="noreferrer">
                        <MessageCircle className="size-3.5" /> WhatsApp
                      </a>
                    </Button>
                  )}
                </div>
                {selected.status === "resolved" && selected.resolved_at && (
                  <p className="mt-4 text-[13px] text-muted">Resolved {formatDate(selected.resolved_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.</p>
                )}
              </div>

              <dl className="grid h-fit gap-3 rounded-xl border border-line p-4 text-sm">
                <Detail icon={Mail} label="Email">
                  <a href={`mailto:${selected.email}`} className="break-all hover:text-brand">
                    {selected.email}
                  </a>
                </Detail>
                {selected.phone && (
                  <Detail icon={Phone} label="Phone">
                    {formatPkMobile(selected.phone)}
                  </Detail>
                )}
                {selected.restaurant && (
                  <Detail icon={Store} label="Restaurant">
                    {selected.restaurant}
                  </Detail>
                )}
                <Detail icon={Tag} label="Type">
                  {selected.kind === "support" ? "Support" : "Sales"}
                  {selected.topic ? ` · ${selected.topic}` : ""}
                </Detail>
                <Detail icon={Clock} label="Received">
                  {ago(now, selected.created_at)}
                </Detail>
              </dl>
            </div>
          </section>
        ) : (
          <div className="hidden items-center justify-center text-sm text-muted lg:flex">Select a message to read it.</div>
        )}
      </Card>
    </div>
  );
}

function Detail({ icon: Icon, label, children }: { icon: typeof Mail; label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-subtle" />
      <div className="min-w-0">
        <dt className="text-xs text-subtle">{label}</dt>
        <dd className="mt-0.5">{children}</dd>
      </div>
    </div>
  );
}

const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

function ago(now: number, iso: string) {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (mins < 60) return mins <= 1 ? "Just now" : `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(iso, { day: "numeric", month: "short" });
}
