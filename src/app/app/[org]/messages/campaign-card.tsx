"use client";

import { Lock, Send, Users } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Card } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import { sendCampaign } from "./actions";

export function CampaignCard({
  slug,
  kind,
  title,
  description,
  audience,
  preview,
  isPro,
  canBill,
}: {
  slug: string;
  kind: "nudge" | "winback";
  title: string;
  description: string;
  audience: number;
  preview: string;
  isPro: boolean;
  canBill: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <Card className="flex flex-col p-5">
      <p className="font-semibold">{title}</p>
      <p className="mt-1 text-sm text-muted">{description}</p>
      <div className="mt-4 rounded-xl rounded-tl-sm bg-success-soft px-4 py-3 text-sm leading-relaxed text-ink">{preview}</div>
      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <span className="inline-flex items-center gap-1.5 text-sm text-muted">
          <Users className="size-4" /> <span className="font-semibold tabular-nums text-ink">{audience}</span> {audience === 1 ? "guest" : "guests"}
        </span>
        {isPro ? (
          <Button onClick={() => setConfirm(true)} disabled={audience === 0}>
            <Send className="size-4" /> Send
          </Button>
        ) : (
          canBill && (
            <Button asChild variant="soft">
              <Link href={`/app/${slug}/billing`}>
                <Lock className="size-4" /> Pro
              </Link>
            </Button>
          )
        )}
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title={`Send to ${audience} ${audience === 1 ? "guest" : "guests"}?`} description="Each guest receives it once. You can send this campaign again tomorrow.">
          <div className="rounded-xl rounded-tl-sm bg-success-soft px-4 py-3 text-sm leading-relaxed">{preview}</div>
          <div className="mt-5 flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button
              loading={pending}
              onClick={() =>
                startTransition(async () => {
                  const res = await sendCampaign(slug, kind);
                  if (res.ok) {
                    const { sent, dev, failed } = res.data;
                    toast.success(dev ? `${dev} messages recorded (demo mode)` : `${sent} messages sent`, { description: failed ? `${failed} failed, see the outbox` : undefined });
                    setConfirm(false);
                  } else toast.error(res.error);
                })
              }
            >
              <Send className="size-4" /> Send now
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
