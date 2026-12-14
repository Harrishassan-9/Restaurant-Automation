"use client";

import { BarChart3, Check, Smartphone, Stamp, type LucideIcon } from "lucide-react";
import { Tabs } from "radix-ui";
import { useState, type ReactNode } from "react";
import { StampCard } from "@/components/loyalty/stamp-card";
import { cn } from "@/lib/utils";

interface Tab {
  value: string;
  label: string;
  icon: LucideIcon;
  title: string;
  points: string[];
  visual: ReactNode;
}

const TABS: Tab[] = [
  {
    value: "owner",
    label: "For owners",
    icon: BarChart3,
    title: "See who your regulars are, and who's slipping away",
    points: [
      "Repeat-guest rate, visits and rewards at a glance",
      "Guests who haven't returned in 30 days, ready for a win-back",
      "Set one reward rule; change it anytime without breaking earned rewards",
    ],
    visual: <OwnerVisual />,
  },
  {
    value: "cashier",
    label: "For cashiers",
    icon: Stamp,
    title: "Stamp a visit in five seconds",
    points: [
      "Type the guest's 4-digit code and the bill amount. Done",
      "Minimum spend and one-stamp-a-day are enforced automatically",
      "Redeem rewards at the till with one tap, everything logged",
    ],
    visual: <CashierVisual />,
  },
  {
    value: "guest",
    label: "For guests",
    icon: Smartphone,
    title: "No app. No password. Just their phone number",
    points: [
      "Scan the table QR and see the reward before sharing anything",
      "Verify with a one-time code; the card lives in their browser",
      "Watch the stamp land the moment the cashier enters it",
    ],
    visual: <GuestVisual />,
  },
];

export function ProductTabs() {
  const [value, setValue] = useState(TABS[0]!.value);

  return (
    <Tabs.Root value={value} onValueChange={setValue}>
      <Tabs.List aria-label="Product tour" className="mx-auto flex w-fit gap-1 rounded-full border border-line bg-surface p-1 shadow-card">
        {TABS.map(({ value: v, label, icon: Icon }) => (
          <Tabs.Trigger
            key={v}
            value={v}
            className={cn(
              "relative inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-medium text-muted outline-none transition-colors sm:px-5",
              "hover:text-ink data-[state=active]:bg-ink data-[state=active]:text-canvas",
            )}
          >
            <Icon className="size-4" />
            <span className="hidden sm:inline">{label}</span>
            <span className="sm:hidden">{label.replace("For ", "")}</span>
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      {TABS.map((t) => (
        <Tabs.Content key={t.value} value={t.value} className="mt-6 outline-none data-[state=active]:animate-[fade-up_0.45s_var(--ease-out-soft)]">
          <div className="grid items-center gap-8 rounded-3xl border border-line bg-surface p-6 shadow-card sm:p-8 lg:grid-cols-2">
            <div>
              <h3 className="text-2xl font-semibold tracking-tight text-balance">{t.title}</h3>
              <ul className="mt-5 grid gap-3">
                {t.points.map((p) => (
                  <li key={p} className="flex gap-3 text-[15px] text-muted">
                    <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                      <Check className="size-3" strokeWidth={3} />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-2xl bg-canvas p-5">{t.visual}</div>
          </div>
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}

function OwnerVisual() {
  const bars = [32, 45, 38, 60, 52, 74, 88];
  return (
    <div>
      <div className="grid grid-cols-3 gap-3">
        {[
          ["Members", "412"],
          ["Repeat", "46%"],
          ["Rewards", "58"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line bg-surface p-3">
            <p className="text-[11px] text-muted">{k}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 rounded-xl border border-line bg-surface p-4">
        <p className="text-xs text-muted">Returning visits, last 7 weeks</p>
        <div className="mt-3 flex h-20 items-end gap-2">
          {bars.map((h, i) => (
            <div key={i} className="flex-1 rounded-t-md bg-brand/80 transition-all duration-700" style={{ height: `${h}%`, opacity: 0.45 + i * 0.08 }} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CashierVisual() {
  return (
    <div className="mx-auto max-w-xs rounded-xl border border-line bg-surface p-5">
      <p className="text-xs text-muted">Guest&apos;s check-in code</p>
      <div className="mt-2 grid grid-cols-4 gap-2">
        {"4821".split("").map((d, i) => (
          <div key={i} className="flex h-12 items-center justify-center rounded-md border border-line-strong font-mono text-xl font-semibold">
            {d}
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-md border border-line px-3 py-2.5 text-sm">
        <span className="text-subtle">Rs</span> <span className="font-semibold">1,850</span>
      </div>
      <div className="mt-4 flex h-10 items-center justify-center rounded-md bg-brand text-sm font-medium text-brand-ink">Stamp visit</div>
    </div>
  );
}

function GuestVisual() {
  return (
    <div className="mx-auto max-w-xs">
      <StampCard restaurantName="Burger Lab" brandColor="#0E7490" rewardTitle="Free fries" visitsRequired={6} stamps={4} minSpendLabel="On bills over Rs 1,500" />
    </div>
  );
}
