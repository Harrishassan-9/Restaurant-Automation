import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Badge, Card, Notice, PageHeader } from "@/components/ui/misc";
import { Skeleton } from "@/components/ui/spinner";
import { requireRestaurant } from "@/lib/auth/session";
import { getPlanUsage } from "@/lib/billing/usage";
import { formatDate } from "@/lib/format";
import { getCurrentProgram } from "@/lib/loyalty/queries";
import { getAudience, messageBody } from "@/lib/messaging/campaigns";
import { whatsappMode } from "@/lib/messaging/whatsapp";
import { formatPkMobile } from "@/lib/phone";
import { createClient } from "@/lib/supabase/server";
import { CampaignCard } from "./campaign-card";

export const metadata: Metadata = { title: "WhatsApp messages" };

export default function MessagesPage({ params }: PageProps<"/app/[org]/messages">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-xl" />}>
      <Messages params={params} />
    </Suspense>
  );
}

const STATUS_TONE = { sent: "success", failed: "danger", dev: "neutral", queued: "warning" } as const;

async function Messages({ params }: { params: Promise<{ org: string }> }) {
  const { org } = await params;
  const ctx = await requireRestaurant(org);
  if (!ctx.can.exportCustomers) notFound();
  const orgId = ctx.restaurant.organization_id;
  const supabase = await createClient();

  const [usage, program, nudge, winback, { data: outbox }] = await Promise.all([
    getPlanUsage(orgId),
    getCurrentProgram(orgId),
    getAudience(supabase, orgId, "nudge"),
    getAudience(supabase, orgId, "winback"),
    supabase.from("messages").select("id, phone_e164, kind, body, status, error, created_at").eq("organization_id", orgId).order("created_at", { ascending: false }).limit(100),
  ]);
  const isPro = usage.plan === "pro";
  const reward = program?.reward_title ?? "reward";
  const sample = { customerId: "", phone: "", name: null, stamps: 0, required: 0 };

  return (
    <div className="grid gap-6 animate-fade-up">
      <PageHeader title="WhatsApp messages" description="Bring guests back at the right moment. Only guests who ticked “send me offers on WhatsApp” are included." />
      {whatsappMode() === "dev" && (
        <Notice tone="brand">Demo mode: campaigns are recorded in the outbox below but not delivered. Connecting a WhatsApp Business number turns on real sending.</Notice>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <CampaignCard
          slug={org}
          kind="nudge"
          title="One visit from a reward"
          description="A friendly reminder to guests who need just one more stamp."
          audience={nudge.length}
          preview={messageBody("nudge", ctx.restaurant.name, reward, sample)}
          isPro={isPro}
          canBill={ctx.can.manageBilling}
        />
        <CampaignCard
          slug={org}
          kind="winback"
          title="Win back lapsed guests"
          description="Guests who haven't visited in 30+ days. Each guest gets this at most once a month."
          audience={winback.length}
          preview={messageBody("winback", ctx.restaurant.name, reward, sample)}
          isPro={isPro}
          canBill={ctx.can.manageBilling}
        />
      </div>

      <Card className="overflow-hidden">
        <div className="flex items-center gap-2 border-b border-line px-5 py-4">
          <MessageCircle className="size-4 text-brand" />
          <p className="font-semibold">Outbox</p>
        </div>
        {!outbox?.length ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Messages you send appear here with their delivery status.</p>
        ) : (
          <ul className="divide-y divide-line">
            {outbox.map((m) => (
              <li key={m.id} className="flex items-start gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{formatPkMobile(m.phone_e164)}</p>
                  <p className="mt-0.5 line-clamp-2 text-muted">{m.body}</p>
                  {m.error && <p className="mt-0.5 text-xs text-danger">{m.error}</p>}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={STATUS_TONE[m.status as keyof typeof STATUS_TONE] ?? "neutral"} className="capitalize">
                    {m.status === "dev" ? "Demo" : m.status}
                  </Badge>
                  <span className="text-xs text-subtle">
                    {m.kind === "nudge" ? "Nudge" : "Win-back"} · {formatDate(m.created_at, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
