"use client";

import { ArrowRight, Check, ChevronDown, Gift, MapPin, QrCode, Rocket, Stamp, Store, UserPlus, UtensilsCrossed, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import type { OnboardingStep, StepId } from "@/lib/dashboard/onboarding";
import { cn } from "@/lib/utils";

const COPY: Record<StepId, { title: string; body: string; cta?: string; path?: string; icon: LucideIcon }> = {
  registered: { title: "Register your restaurant", body: "Your account and first branch are ready.", icon: Store },
  card: {
    title: "Design your loyalty card",
    body: "Pick the reward and how many visits earn it. Guests see a live preview of your card.",
    cta: "Design card",
    path: "/setup",
    icon: Gift,
  },
  details: {
    title: "Add your address",
    body: "Guests see it on their card and can tap through to directions.",
    cta: "Add address",
    path: "/branches",
    icon: MapPin,
  },
  live: {
    title: "Go live",
    body: "Activate Pro so guests can join your card from the QR. Cancel anytime.",
    cta: "Go live",
    path: "/billing",
    icon: Rocket,
  },
  qr: {
    title: "Put your QR on the tables",
    body: "Print the poster for every table and the counter. Done when your first guest joins.",
    cta: "Open poster",
    path: "/qr",
    icon: QrCode,
  },
  "first-stamp": {
    title: "Stamp your first visit",
    body: "When a guest pays, type their 4-digit code and the bill amount. Try it on yourself first.",
    cta: "Stamp a visit",
    path: "/stamp",
    icon: Stamp,
  },
  team: {
    title: "Invite your cashiers",
    body: "Each cashier gets their own sign-in, so every stamp is tracked to a person.",
    cta: "Invite team",
    path: "/team",
    icon: UserPlus,
  },
  menu: {
    title: "Add your menu",
    body: "Categories, prices and photos, all in one place for your team.",
    cta: "Build menu",
    path: "/menu",
    icon: UtensilsCrossed,
  },
};

const RADIUS = 26;
const CIRC = 2 * Math.PI * RADIUS;

export function OnboardingChecklist({ slug, restaurantName, steps }: { slug: string; restaurantName: string; steps: OnboardingStep[] }) {
  const storageKey = `onboarding-collapsed:${slug}`;
  const done = steps.filter((s) => s.done).length;
  const total = steps.length;
  const firstOpen = steps.find((s) => !s.done)?.id ?? null;
  const [open, setOpen] = useState<StepId | null>(firstOpen);
  // Per-browser preference; the server render assumes expanded.
  const collapsed = useSyncExternalStore(subscribeStorage, () => readFlag(storageKey), () => false);

  const toggleCollapsed = () => writeFlag(storageKey, !collapsed);

  if (done === total) return null;
  const progress = done / total;

  return (
    <Card className="overflow-hidden">
      <div className="grid md:grid-cols-[260px_minmax(0,1fr)]">
        {/* Left: brand + progress */}
        <div className="flex items-center gap-4 border-b border-line bg-brand-soft/40 p-5 md:flex-col md:items-start md:border-b-0 md:border-r md:p-6">
          <div className="relative size-16 shrink-0">
            <svg viewBox="0 0 64 64" className="size-16 -rotate-90" aria-hidden="true">
              <circle cx="32" cy="32" r={RADIUS} fill="none" stroke="var(--line)" strokeWidth="5" />
              <circle
                cx="32"
                cy="32"
                r={RADIUS}
                fill="none"
                stroke="var(--brand)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - progress)}
                className="transition-[stroke-dashoffset] duration-700 ease-out"
              />
            </svg>
            <LogoMark className="absolute inset-0 m-auto size-7" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Set up {restaurantName}</p>
            <p className="mt-0.5 text-sm text-muted">
              <span className="font-medium tabular-nums text-ink">
                {done} of {total}
              </span>{" "}
              steps done
            </p>
            <div className="mt-3 hidden h-1.5 overflow-hidden rounded-full bg-line md:block">
              <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
          <Button variant="ghost" size="sm" onClick={toggleCollapsed} className="shrink-0 md:mt-auto md:-ml-2" aria-expanded={!collapsed}>
            {collapsed ? "Show steps" : "Hide for now"}
          </Button>
        </div>

        {/* Right: the stepper */}
        {!collapsed && (
          <ol className="relative p-3 sm:p-4">
            {steps.map((step, i) => {
              const c = COPY[step.id];
              const Icon = c.icon;
              const isOpen = open === step.id && !step.done;
              const isNext = step.id === firstOpen;
              return (
                <li key={step.id} className="relative">
                  {i < steps.length - 1 && (
                    <span aria-hidden="true" className={cn("absolute left-[27px] top-11 h-[calc(100%-2rem)] w-px", step.done ? "bg-brand/40" : "bg-line")} />
                  )}
                  <button
                    type="button"
                    disabled={step.done}
                    onClick={() => setOpen(isOpen ? null : step.id)}
                    aria-expanded={step.done ? undefined : isOpen}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors",
                      !step.done && "hover:bg-surface-2/70",
                      isOpen && "bg-surface-2/70",
                    )}
                  >
                    <span
                      className={cn(
                        "relative z-[1] flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors",
                        step.done
                          ? "border-brand bg-brand text-brand-ink"
                          : isNext
                            ? "border-brand bg-surface text-brand ring-4 ring-brand/15"
                            : "border-line bg-surface text-subtle",
                      )}
                    >
                      {step.done ? <Check className="size-4" strokeWidth={3} /> : <Icon className="size-4" />}
                    </span>
                    <span className={cn("flex-1 text-sm font-medium", step.done && "text-muted line-through decoration-line-strong")}>{c.title}</span>
                    {isNext && !isOpen && <span className="text-xs font-medium text-brand">Next</span>}
                    {!step.done && <ChevronDown className={cn("size-4 text-subtle transition-transform", isOpen && "rotate-180")} />}
                  </button>
                  {isOpen && (
                    <div className="animate-fade-up pb-3 pl-[52px] pr-3">
                      <p className="text-sm text-muted">{c.body}</p>
                      {c.path && (
                        <Button asChild size="sm" className="mt-3">
                          <Link href={`/app/${slug}${c.path}`}>
                            {c.cta} <ArrowRight className="size-3.5" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Card>
  );
}

const STORAGE_EVENT = "regulars:storage";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(STORAGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(STORAGE_EVENT, callback);
  };
}

function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false; // Private mode: the checklist simply starts expanded.
  }
}

function writeFlag(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? "1" : "0");
  } catch {}
  window.dispatchEvent(new Event(STORAGE_EVENT));
}
