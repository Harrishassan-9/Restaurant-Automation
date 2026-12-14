import type { Metadata } from "next";
import { Badge, Card, PageHeader } from "@/components/ui/misc";
import { requirePlatformAdmin } from "@/lib/auth/admin";
import { formatDate } from "@/lib/format";
import { formatPkMobile } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { ResolveButton } from "./resolve-button";

export const metadata: Metadata = { title: "Messages" };

export default async function AdminMessages() {
  await requirePlatformAdmin();
  const { data: messages, error } = await createAdminClient()
    .from("contact_messages")
    .select("id, kind, name, email, phone, restaurant, topic, message, status, created_at")
    .order("status", { ascending: true }) // 'open' before 'resolved'
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;

  const open = messages?.filter((m) => m.status === "open").length ?? 0;

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader title="Messages" description={`${open} open · from the Contact us and Customer service forms`} />
      {!messages?.length ? (
        <Card className="px-6 py-14 text-center text-sm text-muted">No messages yet.</Card>
      ) : (
        <div className="grid gap-3">
          {messages.map((m) => (
            <Card key={m.id} className={m.status === "resolved" ? "p-5 opacity-60" : "p-5"}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{m.name}</p>
                    <Badge tone={m.kind === "support" ? "warning" : "brand"}>{m.kind === "support" ? "Support" : "Sales"}</Badge>
                    {m.topic && <Badge>{m.topic}</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    <a href={`mailto:${m.email}`} className="hover:text-ink">
                      {m.email}
                    </a>
                    {m.phone && ` · ${formatPkMobile(m.phone)}`}
                    {m.restaurant && ` · ${m.restaurant}`} · {formatDate(m.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </p>
                </div>
                {m.status === "open" ? <ResolveButton id={m.id} /> : <Badge tone="success">Resolved</Badge>}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6">{m.message}</p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
