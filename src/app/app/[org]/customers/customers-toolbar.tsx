"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

const SEGMENT_TABS = [
  { value: "all", label: "All" },
  { value: "regulars", label: "Regulars" },
  { value: "new", label: "New" },
  { value: "at-risk", label: "At risk" },
  { value: "opted-in", label: "WhatsApp opt-in" },
] as const;

/** Search (debounced, kept in the URL so it survives refresh and sharing) + segment tabs. */
export function CustomersToolbar({ q, segment }: { q: string; segment: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(q);
  const [pending, startTransition] = useTransition();
  const first = useRef(true);

  const href = (next: { q?: string; segment?: string }) => {
    const qs = new URLSearchParams();
    const nq = next.q ?? value;
    const ns = next.segment ?? segment;
    if (nq.trim()) qs.set("q", nq.trim());
    if (ns !== "all") qs.set("segment", ns);
    const s = qs.toString();
    return s ? `${pathname}?${s}` : pathname;
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => startTransition(() => router.replace(href({ q: value }), { scroll: false })), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounce on the typed value only
  }, [value]);

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
      <div className="lg:w-80">
        <Input
          type="search"
          aria-label="Search customers"
          placeholder="Name or phone, e.g. 0300 1234"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          leading={pending ? <Spinner className="size-4" /> : <Search className="size-4" />}
          trailing={
            value ? (
              <button type="button" aria-label="Clear search" className="rounded-sm p-0.5 hover:text-ink" onClick={() => setValue("")}>
                <X className="size-4" />
              </button>
            ) : undefined
          }
        />
      </div>
      <nav aria-label="Customer segments" className="flex w-fit max-w-full gap-0.5 overflow-x-auto rounded-lg border border-line bg-surface-2/60 p-1">
        {SEGMENT_TABS.map((t) => {
          const active = segment === t.value;
          return (
            <Link
              key={t.value}
              href={href({ segment: t.value })}
              scroll={false}
              aria-current={active ? "page" : undefined}
              className={cn(
                // Outline drawn inside the tab: the scrolling row would clip one drawn outside.
                "h-8 shrink-0 rounded-md px-3 text-[13px] font-medium leading-8 transition-colors focus-visible:outline-offset-[-2px]",
                active ? "bg-surface text-ink shadow-card" : "text-muted hover:bg-surface hover:text-ink",
              )}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
