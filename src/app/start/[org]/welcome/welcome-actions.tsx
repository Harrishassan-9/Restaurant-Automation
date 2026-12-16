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
    <div className="mt-5 flex flex-col items-center gap-3 animate-fade-up [animation-delay:160ms]">
      <div className="flex flex-wrap items-center justify-center gap-3">
        {resuming ? (
          <Button asChild size="lg">
            <Link href={`/start/${slug}/setup`}>
              Continue setup <ArrowRight className="size-4" />
            </Link>
          </Button>
        ) : (
          <Button
            size="lg"
            loading={starting}
            disabled={skipping}
            onClick={() =>
              startStart(async () => {
                const res = await startSetup(slug);
                if (res && !res.ok) toast.error(res.error);
              })
            }
          >
            Start the setup <ArrowRight className="size-4" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="lg"
          loading={skipping}
          disabled={starting}
          onClick={() =>
            startSkip(async () => {
              const res = await skipSetup(slug);
              if (res && !res.ok) toast.error(res.error);
            })
          }
        >
          Skip setup
        </Button>
      </div>
      <p className="text-xs text-subtle">Skip any step and finish it later from Settings.</p>
    </div>
  );
}
