"use client";

import { CircleCheck, LifeBuoy, Send } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { Field, fieldAria } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { SUPPORT_TOPICS, type SupportTopic } from "@/lib/validation/support";
import { contactSupport } from "./actions";

/** Help in the top bar: message the Regulars team without leaving the app. */
export function SupportDialog({ slug }: { slug: string }) {
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState<SupportTopic | "">("");
  const [message, setMessage] = useState("");
  const [touched, setTouched] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  const trimmed = message.trim();
  const liveError = touched && trimmed.length > 0 && trimmed.length < 10 ? "Tell us a little more (10+ characters)" : undefined;

  const reset = () => {
    setTopic("");
    setMessage("");
    setTouched(false);
    setErrors({});
    setSent(false);
  };

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        <LifeBuoy className="size-3.5" /> Help
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) setTimeout(reset, 200);
        }}
      >
        <DialogContent
          title={sent ? "Message sent" : "Contact the Regulars team"}
          description={sent ? undefined : "We usually reply within a working day, by email. Your restaurant and contact details are attached automatically."}
        >
          {sent ? (
            <div className="grid justify-items-center gap-3 py-2 text-center">
              <CircleCheck className="size-10 text-success" />
              <p className="max-w-xs text-sm text-muted">Thanks. We&apos;ve got your message and will reply to your email soon.</p>
              <DialogClose asChild>
                <Button variant="secondary" className="mt-2">
                  Done
                </Button>
              </DialogClose>
            </div>
          ) : (
            <form
              noValidate
              className="grid gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                setTouched(true);
                if (!topic || trimmed.length < 10) {
                  setErrors({ ...(!topic && { topic: "Pick a topic" }), ...(trimmed.length < 10 && { message: "Tell us a little more (10+ characters)" }) });
                  return;
                }
                startTransition(async () => {
                  const res = await contactSupport(slug, { topic, message: trimmed });
                  if (res.ok) setSent(true);
                  else if (res.fieldErrors) setErrors(res.fieldErrors);
                  else toast.error(res.error);
                });
              }}
            >
              <Field label="What is it about?" htmlFor="support-topic" error={errors.topic}>
                <Select
                  id="support-topic"
                  value={topic}
                  onValueChange={(v) => {
                    setTopic(v as SupportTopic);
                    setErrors((e) => ({ ...e, topic: "" }));
                  }}
                  options={SUPPORT_TOPICS.map((t) => ({ value: t, label: t }))}
                  placeholder="Pick a topic"
                  invalid={!!errors.topic}
                />
              </Field>
              <Field label="Message" htmlFor="support-message" error={errors.message || liveError} hint={`${trimmed.length}/4000`}>
                <Textarea
                  {...fieldAria("support-message", errors.message || liveError, true)}
                  rows={5}
                  maxLength={4000}
                  placeholder="e.g. Our table QR codes print too small on A5. Can we get a bigger size?"
                  value={message}
                  onChange={(e) => {
                    setMessage(e.target.value);
                    setErrors((er) => ({ ...er, message: "" }));
                  }}
                  onBlur={() => setTouched(true)}
                />
              </Field>
              <div className="flex items-center justify-between gap-3 pt-1">
                <Link href="/faq" className="text-[13px] text-muted hover:text-ink hover:underline" target="_blank">
                  Read the FAQ
                </Link>
                <div className="flex gap-2">
                  <DialogClose asChild>
                    <Button variant="secondary" type="button">
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button type="submit" loading={pending}>
                    <Send className="size-4" /> Send
                  </Button>
                </div>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
