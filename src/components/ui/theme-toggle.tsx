"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { THEME_KEY, type ThemeChoice } from "@/lib/ui-prefs";
import { cn } from "@/lib/utils";

const EVENT = "regulars-theme";

function readChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  media.addEventListener("change", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
    media.removeEventListener("change", onChange);
  };
}

function apply(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Private mode: the choice still applies for this page view.
  }
  if (choice === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  window.dispatchEvent(new Event(EVENT));
}

const OPTIONS: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

function useTheme() {
  const choice = useSyncExternalStore(subscribe, readChoice, () => "system" as const);
  const dark = useSyncExternalStore(
    subscribe,
    () => (choice === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : choice === "dark"),
    () => false,
  );
  return { choice, dark };
}

/** One click flips light and dark. The full choice (including System) lives in Settings. */
export function ThemeToggle({ className }: { className?: string }) {
  const { dark } = useTheme();
  const Icon = dark ? Sun : Moon;
  const label = dark ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      type="button"
      onClick={() => apply(dark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={cn("flex size-8 shrink-0 items-center justify-center rounded-md text-muted outline-none transition-colors hover:bg-surface-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      <Icon className="size-4" />
    </button>
  );
}

/** Light / Dark / System, for the Appearance section in Settings. */
export function ThemePicker() {
  const { choice } = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid max-w-md grid-cols-3 gap-2">
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={choice === value}
          onClick={() => apply(value)}
          className={cn(
            "flex flex-col items-center gap-2 rounded-lg border px-3 py-4 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            choice === value ? "border-brand bg-brand-soft text-ink" : "border-line text-muted hover:border-line-strong hover:text-ink",
          )}
        >
          <Icon className={cn("size-5", choice === value && "text-brand")} />
          {label}
        </button>
      ))}
    </div>
  );
}
