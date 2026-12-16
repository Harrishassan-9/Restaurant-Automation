"use client";

import { CornerDownLeft, Search, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog as D } from "radix-ui";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export interface PaletteEntry {
  href: string;
  label: string;
  hint?: string;
  icon: LucideIcon;
  /** Section heading, e.g. "Pages" or "Restaurants". */
  group: string;
}

/**
 * Ctrl/Cmd+K: jump anywhere by name. `fallback` turns the typed text into a
 * search link (e.g. "Search customers for …") when nothing else matches.
 */
export function CommandPalette({
  open,
  onOpenChange,
  entries,
  placeholder,
  fallback,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entries: PaletteEntry[];
  placeholder: string;
  fallback?: (query: string) => PaletteEntry;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q ? entries.filter((e) => `${e.label} ${e.hint ?? ""}`.toLowerCase().includes(q)) : entries;
    const list = hits.slice(0, 12);
    if (q && fallback) list.push(fallback(query.trim()));
    return list;
  }, [query, entries, fallback]);

  const go = (entry: PaletteEntry | undefined) => {
    if (!entry) return;
    onOpenChange(false);
    router.push(entry.href);
  };

  return (
    <D.Root
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) {
          setQuery("");
          setActive(0);
        }
      }}
    >
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_0.2s]" />
        <D.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-surface shadow-pop outline-none data-[state=open]:animate-[palette-in_0.18s_var(--ease-out-soft)]">
          <D.Title className="sr-only">Search</D.Title>
          <D.Description className="sr-only">Type a name, then press Enter.</D.Description>
          <div className="flex items-center gap-3 border-b border-line px-4">
            <Search className="size-4 shrink-0 text-subtle" />
            <input
              autoFocus
              value={query}
              maxLength={80}
              onChange={(e) => {
                setQuery(e.target.value);
                setActive(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setActive((i) => Math.min(results.length - 1, i + 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setActive((i) => Math.max(0, i - 1));
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  go(results[active]);
                }
              }}
              placeholder={placeholder}
              aria-label="Search"
              className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle"
            />
            <kbd className="rounded border border-line px-1.5 py-0.5 text-[11px] text-subtle">Esc</kbd>
          </div>
          <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox" aria-label="Results">
            {results.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">Nothing matches &quot;{query}&quot;.</li>}
            {results.map((r, i) => {
              const Icon = r.icon;
              const showGroup = i === 0 || results[i - 1]!.group !== r.group;
              return (
                <li key={`${r.group}-${r.href}`} role="option" aria-selected={i === active}>
                  {showGroup && <p className="px-3 pb-1 pt-2 text-xs font-medium text-subtle">{r.group}</p>}
                  <button
                    type="button"
                    onMouseMove={() => setActive(i)}
                    onClick={() => go(r)}
                    className={cn("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm", i === active ? "bg-surface-2 text-ink" : "text-muted")}
                  >
                    <Icon className="size-4 shrink-0 text-subtle" />
                    <span className="flex-1 truncate">{r.label}</span>
                    {r.hint && <span className="truncate text-xs text-subtle">{r.hint}</span>}
                    {i === active && <CornerDownLeft className="size-3.5 text-subtle" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
