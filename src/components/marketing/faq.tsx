"use client";

import { Plus } from "lucide-react";
import { Accordion } from "radix-ui";

const ITEMS = [
  {
    q: "Do my guests need to download an app?",
    a: "No. They scan the QR on the table, enter their phone number and confirm a one-time code. Their card opens in the phone's browser and remembers them for 90 days.",
  },
  {
    q: "Do I need a new POS or any hardware?",
    a: "No. Your cashier uses any phone, tablet or laptop. They type the guest's 4-digit code and the bill amount, and it works alongside whatever till you already have.",
  },
  {
    q: "How do you stop people from gaming the stamps?",
    a: "Every stamp needs a verified phone number, a bill above your minimum spend, and a code entered by your staff. Guests can earn only one stamp per day, and every action is logged.",
  },
  {
    q: "How much does it cost?",
    a: "One plan: $199 a month per restaurant, with unlimited guests, branches and staff. You can register and design your card first, and only pay when you go live. Cancel anytime from your billing page.",
  },
  {
    q: "Can I change the reward later?",
    a: "Yes. New visits follow the new rule straight away, and rewards guests have already earned keep their original terms, so nobody feels cheated.",
  },
  {
    q: "Who owns the customer data?",
    a: "You do. Each restaurant only ever sees its own guests, and guests only receive marketing messages if they tick the box themselves.",
  },
];

export function Faq() {
  return (
    <Accordion.Root type="single" collapsible className="divide-y divide-line rounded-2xl border border-line bg-surface">
      {ITEMS.map((item) => (
        <Accordion.Item key={item.q} value={item.q}>
          <Accordion.Header>
            <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-5 text-left text-[15px] font-medium outline-none transition-colors hover:text-brand sm:px-6">
              {item.q}
              <Plus className="size-4 shrink-0 text-subtle transition-transform duration-300 group-data-[state=open]:rotate-45" />
            </Accordion.Trigger>
          </Accordion.Header>
          <Accordion.Content className="overflow-hidden text-[15px] text-muted data-[state=closed]:animate-[accordion-up_0.25s_ease-out] data-[state=open]:animate-[accordion-down_0.3s_var(--ease-out-soft)]">
            <p className="px-5 pb-5 sm:px-6">{item.a}</p>
          </Accordion.Content>
        </Accordion.Item>
      ))}
    </Accordion.Root>
  );
}
