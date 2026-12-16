"use client";

import {
  BarChart3,
  ChevronRight,
  CircleCheck,
  CircleDollarSign,
  Gift,
  Inbox,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Receipt,
  Rocket,
  Search,
  Settings,
  Store,
  Timer,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { signOut } from "@/app/(auth)/actions";
import { LogoMark } from "@/components/brand/logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { CommandPalette, type PaletteEntry } from "@/components/ui/command-palette";

export interface AdminNavProps {
  name: string | null;
  email: string;
  counts: { restaurants: number; live: number; notLive: number; pastDue: number; users: number; openMessages: number };
  needs: { total: number; due: number; replies: number; risk: number };
  restaurants: { id: string; name: string; city: string | null }[];
}

const PAGES: PaletteEntry[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, group: "Pages" },
  { href: "/admin/restaurants", label: "Restaurants", icon: Store, group: "Pages" },
  { href: "/admin/revenue", label: "Revenue", icon: CircleDollarSign, group: "Pages" },
  { href: "/admin/invoices", label: "Invoices", icon: Receipt, group: "Pages" },
  { href: "/admin/rewards", label: "Rewards", icon: Gift, group: "Pages" },
  { href: "/admin/users", label: "Users", icon: Users, group: "Pages" },
  { href: "/admin/messages", label: "Messages", icon: Inbox, group: "Pages" },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3, group: "Pages" },
  { href: "/admin/settings", label: "Settings", icon: Settings, group: "Pages" },
];

const noop = () => () => {};
const initials = (name: string | null, email: string) =>
  (name?.trim() ? name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]) : [email[0]]).join("").toUpperCase();

export function AdminNav({ name, email, counts, needs, restaurants }: AdminNavProps) {
  const pathname = usePathname();
  const filter = useSearchParams().get("filter");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [pipelineOpen, setPipelineOpen] = useState(true);
  const isMac = useSyncExternalStore(noop, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => false);

  const isActive = (href: string) => {
    const [path, query] = href.split("?");
    if (query) return pathname === path && `?${new URLSearchParams({ filter: filter ?? "" })}` === `?${query}`;
    if (path === "/admin") return pathname === path;
    if (path === "/admin/restaurants") return pathname.startsWith(path) && !filter;
    return pathname.startsWith(path!);
  };

  const meta: Record<string, React.ReactNode> = {
    "/admin/restaurants": <Count n={counts.restaurants} />,
    "/admin/invoices": counts.pastDue > 0 ? <span className="text-xs text-danger">{counts.pastDue} late</span> : null,
    "/admin/users": <Count n={counts.users} />,
    "/admin/messages": counts.openMessages > 0 ? <span className="text-xs font-semibold tabular-nums text-accent">{counts.openMessages}</span> : null,
  };

  const item = (href: string, label: string, Icon: LucideIcon, trailing?: React.ReactNode, tile?: string) => (
    <Link
      key={href}
      href={href}
      aria-current={isActive(href) ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
        isActive(href) ? "bg-surface-2 text-ink" : "text-muted hover:bg-surface-2/60 hover:text-ink",
      )}
    >
      {tile ? (
        <span className="flex size-5 items-center justify-center rounded-[5px]" style={{ background: `color-mix(in oklab, ${tile} 22%, transparent)`, color: tile }}>
          <Icon className="size-3.5" />
        </span>
      ) : (
        <Icon className={cn("size-[18px]", isActive(href) ? "text-brand" : "text-subtle")} />
      )}
      <span className="flex-1 truncate">{label}</span>
      {trailing}
    </Link>
  );

  const nav = PAGES.filter((p) => p.href !== "/admin/settings").map((p) => item(p.href, p.label, p.icon, meta[p.href]));

  return (
    <>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        placeholder="Search pages and restaurants, e.g. Kahwa House"
        entries={[...PAGES, ...restaurants.map((r) => ({ href: `/admin/restaurants/${r.id}`, label: r.name, hint: r.city ?? undefined, icon: Store, group: "Restaurants" }))]}
      />

      {/* Mobile */}
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b border-line bg-surface/90 px-3 backdrop-blur lg:hidden">
        <LogoMark className="size-6" />
        <Badge tone="brand">Admin</Badge>
        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Search"
          className="ml-auto flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
        >
          <Search className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => void signOut()}
          aria-label="Sign out"
          className="flex size-9 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-ink"
        >
          <LogOut className="size-4" />
        </button>
      </header>
      <nav className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-3 py-2 lg:hidden">
        {PAGES.map((p) => (
          <Link
            key={p.href}
            href={p.href}
            className={cn("shrink-0 rounded-md px-3 py-1.5 text-sm font-medium", isActive(p.href) ? "bg-surface-2 text-ink" : "text-muted")}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      {/* Desktop */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-2.5 px-4 pb-3 pt-4">
          <LogoMark />
          <span className="font-semibold">Regulars</span>
          <Badge tone="brand" className="ml-auto">
            Admin
          </Badge>
        </div>

        <div className="px-3">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-full items-center gap-2.5 rounded-md border border-line bg-canvas px-2.5 text-sm text-subtle transition-colors hover:border-line-strong hover:text-muted"
          >
            <Search className="size-4" />
            <span className="flex-1 text-left">Search</span>
            <kbd className="rounded border border-line bg-surface px-1.5 text-[11px] leading-5">{isMac ? "⌘" : "Ctrl"}</kbd>
            <kbd className="rounded border border-line bg-surface px-1.5 text-[11px] leading-5">K</kbd>
          </button>
        </div>

        {/* Fits a laptop screen; on very short ones the nav and the card scroll together, nothing is covered. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 py-3">
          <nav className="grid gap-0.5">{nav}</nav>

          <button
            type="button"
            onClick={() => setPipelineOpen((o) => !o)}
            aria-expanded={pipelineOpen}
            className="mt-4 flex w-full items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-subtle hover:text-muted"
          >
            <ChevronRight className={cn("size-3.5 transition-transform", pipelineOpen && "rotate-90")} />
            Pipeline
          </button>
          {pipelineOpen && (
            <div className="mt-1 grid gap-0.5">
              {item("/admin/restaurants?filter=live", "Live on Pro", Rocket, <Count n={counts.live} />, "var(--brand)")}
              {item("/admin/restaurants?filter=unpaid", "Not live yet", Timer, <Count n={counts.notLive} />, "var(--accent)")}
            </div>
          )}

          {/* Pushes the card to the bottom, and keeps a gap when the nav is long. */}
          <div className="min-h-4 flex-1" aria-hidden="true" />
          <Link
            href="/admin#needs-you"
            className="group block shrink-0 rounded-lg border border-line bg-canvas px-3 py-2.5 transition-colors hover:border-line-strong"
            aria-label={`Needs you: ${needs.total}`}
          >
            <span className="flex items-center justify-between">
              <span className="text-[13px] font-semibold">Needs you</span>
              <span className="flex items-center gap-1 text-xs tabular-nums text-muted group-hover:text-ink">
                {needs.total}
                <ChevronRight className="size-3.5" />
              </span>
            </span>
            {needs.total === 0 ? (
              <span className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                <CircleCheck className="size-3.5 text-success" /> All clear for today
              </span>
            ) : (
              <>
                <span className="mt-2 flex h-1 gap-0.5 overflow-hidden rounded-full">
                  {needs.due > 0 && <span className="bg-danger" style={{ flex: needs.due }} />}
                  {needs.replies > 0 && <span className="bg-brand" style={{ flex: needs.replies }} />}
                  {needs.risk > 0 && <span className="bg-warning" style={{ flex: needs.risk }} />}
                </span>
                <span className="mt-1.5 block truncate text-xs text-muted">
                  {[needs.due > 0 && `${needs.due} past due`, needs.replies > 0 && `${needs.replies} to reply`, needs.risk > 0 && `${needs.risk} at risk`]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </>
            )}
          </Link>
        </div>

        <div className="shrink-0 border-t border-line p-2">
          <DropdownMenu>
            <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left outline-none transition-colors hover:bg-surface-2 data-[state=open]:bg-surface-2">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold text-brand-ink">{initials(name, email)}</span>
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{name ?? email}</span>
              <MoreHorizontal className="size-4 text-subtle" />
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="w-[232px]">
              <div className="flex items-center gap-2.5 px-2.5 py-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold text-brand-ink">{initials(name, email)}</span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{name ?? email}</p>
                  <p className="truncate text-xs text-muted">Platform admin{name ? ` · ${email}` : ""}</p>
                </div>
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/admin/settings">
                  <Settings /> Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void signOut()}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </aside>
    </>
  );
}

function Count({ n }: { n: number }) {
  return <span className="text-xs tabular-nums text-subtle">{n}</span>;
}
