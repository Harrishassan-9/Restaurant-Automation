"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { skipSetup, startSetup } from "../actions";

export function WelcomeActions({ slug, resuming }: { slug: string; resuming: boolean }) {
  const [starting, startStart] = useTransition();
  const [skipping, startSkip] = useTransition();

  return (
    <div className="mt-8 flex flex-col items-center gap-3 animate-fade-up [animation-delay:160ms]">
      {resuming ? (
        <Button asChild size="lg" className="w-full max-w-xs">
          <Link href={`/start/${slug}/setup`}>
            Continue setup <ArrowRight className="size-4" />
          </Link>
        </Button>
      ) : (
        <Button
          size="lg"
          className="w-full max-w-xs"
          loading={starting}
          disabled={skipping}
          onClick={() =>
            startStart(async () => {
              const res = await startSetup(slug);
              if (res && !res.ok) toast.error(res.error);
            })
          }
        >
          Start setup <ArrowRight className="size-4" />
        </Button>
      )}
      <Button
        variant="ghost"
        loading={skipping}
        disabled={starting}
        onClick={() =>
          startSkip(async () => {
            const res = await skipSetup(slug);
            if (res && !res.ok) toast.error(res.error);
          })
        }
      >
        Skip setup for now
      </Button>
      <p className="text-xs text-subtle">Skipping is fine: the checklist stays on your dashboard.</p>
    </div>
  );
}
