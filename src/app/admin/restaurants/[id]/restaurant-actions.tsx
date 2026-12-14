"use client";

import { Ban, CheckCircle2, Sparkles, XCircle } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { setRestaurantPlan, setRestaurantStatus } from "../../actions";

interface Props {
  orgId: string;
  live: boolean;
  suspended: boolean;
  stripeManaged: boolean;
}

/** Admin actions, each behind a confirmation dialog. */
export function RestaurantActions({ orgId, live, suspended, stripeManaged }: Props) {
  return (
    <div className="flex flex-wrap gap-2">
      {live ? (
        <Confirm
          label="Revoke Pro"
          icon={<XCircle className="size-4" />}
          title="Revoke Pro for this restaurant?"
          description={
            stripeManaged
              ? "This restaurant pays through Stripe. Revoking here stops guests joining, but billing continues until cancelled in Stripe."
              : "Guests will no longer be able to join their loyalty card."
          }
          confirm="Revoke Pro"
          danger
          run={() => setRestaurantPlan(orgId, "starter")}
        />
      ) : (
        <Confirm
          label="Grant Pro"
          icon={<Sparkles className="size-4" />}
          title="Grant Pro without payment?"
          description="Use for pilots and support cases. The restaurant goes live immediately and is not charged."
          confirm="Grant Pro"
          run={() => setRestaurantPlan(orgId, "pro")}
        />
      )}
      {suspended ? (
        <Confirm
          label="Reactivate"
          icon={<CheckCircle2 className="size-4" />}
          title="Reactivate this restaurant?"
          description="Guests can join and staff can stamp visits again."
          confirm="Reactivate"
          run={() => setRestaurantStatus(orgId, "active")}
        />
      ) : (
        <Confirm
          label="Suspend"
          icon={<Ban className="size-4" />}
          title="Suspend this restaurant?"
          description="Their guest page stops accepting new check-ins. Data is kept and you can reactivate anytime."
          confirm="Suspend"
          danger
          run={() => setRestaurantStatus(orgId, "suspended")}
        />
      )}
    </div>
  );
}

function Confirm({
  label,
  icon,
  title,
  description,
  confirm,
  danger,
  run,
}: {
  label: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  confirm: string;
  danger?: boolean;
  run: () => Promise<{ ok: boolean; error?: string }>;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary" size="sm">
          {icon} {label}
        </Button>
      </DialogTrigger>
      <DialogContent title={title} description={description}>
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button
            variant={danger ? "danger" : "primary"}
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await run();
                if (result.ok) {
                  toast.success("Done");
                  setOpen(false);
                } else toast.error(result.error ?? "Something went wrong");
              })
            }
          >
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
