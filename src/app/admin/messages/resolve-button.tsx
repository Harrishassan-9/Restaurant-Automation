"use client";

import { Check, RotateCcw } from "lucide-react";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toaster";
import { reopenMessage, resolveMessage } from "../actions";

export function ResolveButton({ id, resolved }: { id: string; resolved: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant={resolved ? "secondary" : "primary"}
      size="sm"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          const result = resolved ? await reopenMessage(id) : await resolveMessage(id);
          if (!result.ok) toast.error(result.error);
          else toast.success(resolved ? "Moved back to open" : "Marked as resolved");
        })
      }
    >
      {resolved ? <RotateCcw className="size-4" /> : <Check className="size-4" />}
      {resolved ? "Reopen" : "Mark resolved"}
    </Button>
  );
}
