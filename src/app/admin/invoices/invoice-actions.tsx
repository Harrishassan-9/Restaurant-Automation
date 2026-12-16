"use client";

import { CircleCheck, Download, ExternalLink, Mail, MoreHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toaster";
import { markInvoicePaid, sendInvoiceReminder } from "../actions";

export function InvoiceActions({
  id,
  number,
  restaurant,
  amount,
  open,
  hostedUrl,
  pdfUrl,
}: {
  id: string;
  number: string;
  restaurant: string;
  amount: string;
  open: boolean;
  hostedUrl: string | null;
  pdfUrl: string | null;
}) {
  const [confirm, setConfirm] = useState(false);
  const [pending, startTransition] = useTransition();

  const remind = () =>
    startTransition(async () => {
      const res = await sendInvoiceReminder(id);
      if (!res.ok) toast.error(res.error);
      else toast.success(res.data.emailed ? `Reminder emailed to ${restaurant}` : "Reminder recorded. Email delivery is off in demo mode.");
    });

  const markPaid = () =>
    startTransition(async () => {
      const res = await markInvoicePaid(id);
      if (res.ok) {
        toast.success(`${number} marked as paid`);
        setConfirm(false);
      } else toast.error(res.error);
    });

  return (
    <div className="flex items-center justify-end gap-1">
      {open && (
        <Button variant="ghost" size="sm" onClick={() => setConfirm(true)}>
          Record payment
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Actions for ${number}`}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {open && (
            <>
              <DropdownMenuItem onSelect={remind} disabled={pending}>
                <Mail /> Email a reminder
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm(true)}>
                <CircleCheck /> Mark as paid
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          )}
          {hostedUrl ? (
            <DropdownMenuItem asChild>
              <a href={hostedUrl} target="_blank" rel="noreferrer">
                <ExternalLink /> Open in Stripe
              </a>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem disabled>
              <ExternalLink /> Demo invoice, not in Stripe
            </DropdownMenuItem>
          )}
          {pdfUrl && (
            <DropdownMenuItem asChild>
              <a href={pdfUrl} target="_blank" rel="noreferrer">
                <Download /> Download PDF
              </a>
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title={`Mark ${number} as paid?`} description={`Use this when ${restaurant} paid ${amount} outside Stripe, for example by bank transfer. No card is charged.`}>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Cancel</Button>
            </DialogClose>
            <Button loading={pending} onClick={markPaid}>
              <CircleCheck className="size-4" /> Mark as paid
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
