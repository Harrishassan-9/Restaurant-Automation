"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Button, type ButtonProps } from "./button";

/**
 * Tracks whether a form differs from its last saved state.
 *   const form = useDirtyForm({ name: "Chai & Co." });
 *   form.values / form.set("name", v) / form.dirty / form.markSaved()
 * After markSaved() the current values become the new baseline and
 * `justSaved` is true for a moment so the button can say "Saved".
 */
export function useDirtyForm<T extends Record<string, unknown>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [baseline, setBaseline] = useState<T>(initial);
  const [justSaved, setJustSaved] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dirty = JSON.stringify(values) !== JSON.stringify(baseline);

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setJustSaved(false);
  }, []);

  const markSaved = useCallback(() => {
    setBaseline(values);
    setJustSaved(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setJustSaved(false), 2200);
  }, [values]);

  const reset = useCallback(() => setValues(baseline), [baseline]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return { values, set, dirty, justSaved, markSaved, reset };
}

/** Disabled until there are changes; shows "Saved" with a check right after saving. */
export function SaveButton({
  dirty,
  justSaved,
  loading,
  children = "Save changes",
  className,
  ...props
}: ButtonProps & { dirty: boolean; justSaved: boolean }) {
  const saved = justSaved && !dirty;
  return (
    <Button
      type="submit"
      loading={loading}
      disabled={!dirty || loading}
      variant={saved ? "secondary" : "primary"}
      className={cn("min-w-32 transition-all duration-300", saved && "!opacity-100 text-success", className)}
      {...props}
    >
      {saved ? (
        <>
          <Check className="size-4 animate-[stamp_0.4s_cubic-bezier(0.34,1.56,0.64,1)]" /> Saved
        </>
      ) : (
        children
      )}
    </Button>
  );
}
