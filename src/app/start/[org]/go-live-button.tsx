"use client";

import { Sparkles } from "lucide-react";
import { useTransition } from "react";
import { startCheckout } from "@/app/app/[org]/billing/actions";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";

export function GoLiveButton({ slug, label }: { slug: string; label: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      size="lg"
      className="mt-6 w-full"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          // Redirects to Stripe Checkout; a result means it failed.
          const res = await startCheckout(slug, "welcome");
          if (res && !res.ok) toast.error(res.error);
        })
      }
    >
      <Sparkles className="size-4" /> {label}
    </Button>
  );
}
