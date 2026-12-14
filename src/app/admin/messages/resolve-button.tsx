"use client";

import { Check } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { resolveMessage } from "../actions";

export function ResolveButton({ id }: { id: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await resolveMessage(id);
          if (!result.ok) toast.error(result.error);
        })
      }
    >
      <Check className="size-4" /> Mark resolved
    </Button>
  );
}
