"use client";

import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  Check,
  ChevronDown,
  ChevronsUpDown,
  CreditCard,
  Gift,
  BarChart3,
  ClipboardList,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  MessageSquareQuote,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  Search,
  QrCode,
  Settings,
  Sparkles,
  Stamp,
  UserCog,
  UtensilsCrossed,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { signOut } from "@/app/(auth)/actions";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { CommandPalette, type PaletteEntry } from "@/components/ui/command-palette";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/misc";
import { toast } from "@/components/ui/toaster";
import { Tooltip, TooltipProvider } from "@/components/ui/tooltip";
import type { PlanUsage } from "@/lib/billing/usage";
import { SIDEBAR_COOKIE } from "@/lib/ui-prefs";
import { cn, initials } from "@/lib/utils";
import { setActiveBranch } from "./actions";

const noop = () => () => {};

// Folded nav groups: a per-browser convenience, so localStorage is enough (and may be unavailable).
const FOLD_KEY = "sidebar-folded";
const FOLD_EVENT = "regulars:sidebar-folded";
const subscribeFolded = (cb: () => void) => {
  window.addEventListener(FOLD_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(FOLD_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
};
const readFolded = () => {
  try {
    return localStorage.getItem(FOLD_KEY) ?? "";
  } catch {
    return "";
  }
};

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  show: boolean;
  /** Not built yet: shown greyed out with a "Coming soon" tooltip, never a link. */
  soon?: boolean;
}

export interface SidebarViewProps {
  slug: string;
  restaurant: { name: string; role: string; plan: string; logoUrl: string | null };
  restaurants: { slug: string; name: string; role: string }[];
  user: { email: string; name: string | null };
  branches: { id: string; name: string }[];
  activeBranchId: string;
  usage: PlanUsage;
  can: { manageProgram: boolean; manageBilling: boolean; manageTeam: boolean; manageBranches: boolean; exportCustomers: boolean };
  counts: { openOrders: number };
  initialCollapsed: boolean;
}

export function SidebarView({ slug, restaurant, restaurants, user, branches, activeBranchId, usage, can, counts, initialCollapsed }: SidebarViewProps) {
  const pathname = usePathname();
  const [switching, startSwitch] = useTransition();
  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? branches[0];
  const base = `/app/${slug}`;
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const isMac = useSyncExternalStore(noop, () => /Mac|iPhone|iPad/.test(navigator.userAgent), () => false);
  const displayName = user.name ?? user.email;
  // Server render shows every group open; the saved choice applies right after hydration.
  const foldedRaw = useSyncExternalStore(subscribeFolded, readFolded, () => "");
  const folded = new Set(foldedRaw ? foldedRaw.split("|") : []);
  const toggleGroup = (label: string) => {
    const next = new Set(folded);
    if (next.has(label)) next.delete(label);
    else next.add(label);
    try {
      localStorage.setItem(FOLD_KEY, [...next].join("|"));
    } catch {}
    window.dispatchEvent(new Event(FOLD_EVENT));
  };

  // Remember the last opened restaurant for /app.
  useEffect(() => {
    document.cookie = `last_restaurant=${slug}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [slug]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "1" : "0"}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  };

  // Keyboard shortcut: Ctrl/Cmd + B toggles the sidebar (desktop).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setCollapsed((c) => {
          document.cookie = `${SIDEBAR_COOKIE}=${c ? "0" : "1"}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
          return !c;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups: { label: string | null; items: NavItem[] }[] = [
    {
      label: null,
      items: [
        { href: base, label: "Overview", icon: LayoutDashboard, show: true },
        { href: `${base}/orders`, label: "Orders", icon: ClipboardList, show: true },
        { href: `${base}/stamp`, label: "Stamp a visit", icon: Stamp, show: true },
      ],
    },
    {
      label: "Guests",
      items: [
        { href: `${base}/customers`, label: "Customers", icon: Users, show: true },
        { href: `${base}/analytics`, label: "Analytics", icon: BarChart3, show: can.exportCustomers },
        { href: `${base}/feedback`, label: "Feedback", icon: MessageSquareQuote, show: can.exportCustomers },
        { href: `${base}/messages`, label: "WhatsApp", icon: MessageCircle, show: can.exportCustomers, soon: true },
      ],
    },
    {
      label: "Restaurant",
      items: [
        { href: `${base}/menu`, label: "Menu", icon: UtensilsCrossed, show: true },
        { href: `${base}/tables`, label: "Tables & QR", icon: QrCode, show: can.manageTeam },
        { href: `${base}/setup`, label: "Loyalty card", icon: Gift, show: can.manageProgram },
        { href: `${base}/qr`, label: "QR poster", icon: Printer, show: true },
        { href: `${base}/team`, label: "Team", icon: UserCog, show: can.manageTeam },
        { href: `${base}/branches`, label: "Branches", icon: MapPin, show: can.manageBranches, soon: true },
      ],
    },
  ];
  // Billing and settings live in the account menu at the bottom, not the main nav.
  const accountLinks: NavItem[] = [
    { href: `${base}/billing`, label: "Plan & billing", icon: CreditCard, show: can.manageBilling },
    { href: `${base}/settings`, label: "Account & settings", icon: Settings, show: true },
  ];
  // Small counts next to nav items, like the admin console.
  const notLive = <span className="rounded-full bg-warning-soft px-1.5 py-px text-[11px] font-semibold text-warning">Not live</span>;
  const trailing: Record<string, React.ReactNode> = {
    [`${base}/orders`]: counts.openOrders > 0 ? <span className="text-xs font-semibold tabular-nums text-accent">{counts.openOrders}</span> : null,
    [`${base}/customers`]: usage.members > 0 ? <span className="text-xs tabular-nums text-subtle">{usage.members.toLocaleString("en-US")}</span> : null,
    // Sending needs an approved WhatsApp Business number; until then campaigns are only recorded.
    [`${base}/messages`]: notLive,
    [`${base}/branches`]: notLive,
  };
  const paletteEntries: PaletteEntry[] = [...groups.flatMap((g) => g.items), ...accountLinks]
    .filter((it) => it.show && !it.soon)
    .map((it) => ({ href: it.href, label: it.label, icon: it.icon, group: "Pages" }));
  const isActive = (href: string) => (href === base ? pathname === base : pathname.startsWith(href));
  const isLive = usage.plan === "pro";

  /* ---------------------------------------------------------------- pieces */

  const switcher = (compact: boolean) => (
    <DropdownMenu>
      <Tooltip content={restaurant.name} disabled={!compact}>
        <DropdownMenuTrigger
          className={cn(
            "group flex w-full items-center gap-3 rounded-lg p-2 text-left outline-none transition-colors hover:bg-surface-2 data-[state=open]:bg-surface-2",
            compact && "justify-center",
          )}
        >
          {restaurant.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- public storage URL, shown small
            <img src={restaurant.logoUrl} alt="" className="size-9 shrink-0 rounded-md border border-line bg-surface object-cover" />
          ) : (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-brand-soft text-[13px] font-semibold text-brand">
              {initials(restaurant.name)}
            </span>
          )}
          {!compact && (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{restaurant.name}</span>
                <span className="block text-xs capitalize text-muted">{restaurant.role}</span>
              </span>
              <ChevronsUpDown className="size-4 text-subtle" />
            </>
          )}
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="start" side={compact ? "right" : "bottom"} className="w-64">
        <DropdownMenuLabel>Your restaurants</DropdownMenuLabel>
        {restaurants.map((r) => (
          <DropdownMenuItem key={r.slug} asChild>
            <Link href={`/app/${r.slug}`}>
              <span className="flex size-6 items-center justify-center rounded-sm bg-surface-2 text-[11px] font-semibold text-muted">{initials(r.name)}</span>
              <span className="flex-1 truncate">{r.name}</span>
              {r.slug === slug && <Check className="!text-brand" />}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled>
          <Plus /> Add another restaurant
          <Badge className="ml-auto">Soon</Badge>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  // Only all-branch users with more than one branch need to pick where they are.
  const branchSwitcher = (compact: boolean) =>
    branches.length > 1 && activeBranch ? (
      <DropdownMenu>
        <Tooltip content={`Branch: ${activeBranch.name}`} disabled={!compact}>
          <DropdownMenuTrigger
            disabled={switching}
            className={cn(
              "mb-2 flex h-9 w-full items-center gap-2.5 rounded-md border border-line bg-canvas px-2.5 text-left text-[13px] outline-none transition-colors hover:border-line-strong data-[state=open]:border-brand disabled:opacity-60",
              compact && "justify-center px-0",
            )}
          >
            <MapPin className="size-4 shrink-0 text-brand" />
            {!compact && (
              <>
                <span className="min-w-0 flex-1 truncate font-medium">{activeBranch.name}</span>
                <ChevronsUpDown className="size-3.5 text-subtle" />
              </>
            )}
          </DropdownMenuTrigger>
        </Tooltip>
        <DropdownMenuContent align="start" side={compact ? "right" : "bottom"} className="w-60">
          <DropdownMenuLabel>Working at</DropdownMenuLabel>
          {branches.map((b) => (
            <DropdownMenuItem
              key={b.id}
              onSelect={() =>
                b.id !== activeBranch.id &&
                startSwitch(async () => {
                  const res = await setActiveBranch(slug, b.id);
                  if (res.ok) toast.success(`Switched to ${b.name}`);
                  else toast.error(res.error);
                })
              }
            >
              <MapPin />
              <span className="flex-1 truncate">{b.name}</span>
              {b.id === activeBranch.id && <Check className="!text-brand" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    ) : null;

  const searchButton = (compact: boolean) => (
    <Tooltip content={`Search (${isMac ? "⌘" : "Ctrl"}+K)`} disabled={!compact}>
      <button
        type="button"
        onClick={() => setPaletteOpen(true)}
        aria-label="Search"
        className={cn(
          "mb-3 flex h-9 w-full items-center gap-2.5 rounded-md border border-line bg-canvas px-2.5 text-sm text-subtle transition-colors hover:border-line-strong hover:text-muted",
          compact && "justify-center px-0",
        )}
      >
        <Search className="size-4 shrink-0" />
        {!compact && (
          <>
            <span className="flex-1 text-left">Search</span>
            <kbd className="rounded border border-line bg-surface px-1.5 text-[11px] leading-5">{isMac ? "⌘" : "Ctrl"}</kbd>
            <kbd className="rounded border border-line bg-surface px-1.5 text-[11px] leading-5">K</kbd>
          </>
        )}
      </button>
    </Tooltip>
  );

  const link = ({ href, label, icon: Icon, soon }: NavItem, compact: boolean, onNavigate?: () => void) => {
    if (soon) {
      return (
        <Tooltip key={href} content={compact ? `${label}: coming soon` : "Coming soon"} side="right">
          <span
            role="link"
            aria-disabled="true"
            aria-label={`${label}, coming soon`}
            tabIndex={0}
            className={cn("flex h-9 cursor-not-allowed items-center gap-3 rounded-md px-3 text-sm font-medium text-subtle", compact && "justify-center px-0")}
          >
            <Icon className="size-[18px] shrink-0 text-subtle/70" />
            {!compact && <span className="flex-1 truncate">{label}</span>}
            {!compact && trailing[href]}
          </span>
        </Tooltip>
      );
    }
    const active = isActive(href);
    return (
      <Tooltip key={href} content={label} disabled={!compact}>
        <Link
          href={href}
          onClick={onNavigate}
          aria-current={active ? "page" : undefined}
          aria-label={compact ? label : undefined}
          className={cn(
            "group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors duration-150",
            compact && "justify-center px-0",
            active ? "bg-surface-2 text-ink" : "text-muted hover:bg-surface-2/60 hover:text-ink",
          )}
        >
          {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-brand" />}
          <Icon className={cn("size-[18px] shrink-0", active ? "text-brand" : "text-subtle group-hover:text-muted")} />
          {!compact && <span className="flex-1 truncate">{label}</span>}
          {!compact && trailing[href]}
        </Link>
      </Tooltip>
    );
  };

  const nav = (compact: boolean, onNavigate?: () => void) => (
    <nav className="grid gap-3">
      {groups.map((g, i) => {
        const shown = g.items.filter((it) => it.show);
        if (!shown.length) return null;
        const isFolded = !!g.label && folded.has(g.label);
        // A folded group holding the current page keeps a dot on its header, so you can still see where you are.
        const holdsActive = shown.some((it) => !it.soon && isActive(it.href));
        return (
          <div key={g.label ?? i} className="grid">
            {g.label &&
              (compact ? (
                // Icon-only sidebar: the divider is the fold toggle; folded, it turns into a chevron.
                <Tooltip content={`${isFolded ? "Show" : "Hide"} ${g.label}`}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(g.label!)}
                    aria-expanded={!isFolded}
                    aria-label={`${isFolded ? "Show" : "Hide"} ${g.label}`}
                    className="group/fold relative mx-auto my-0.5 flex h-5 w-10 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-ink"
                  >
                    {isFolded ? (
                      <>
                        <ChevronDown className="size-3.5 -rotate-90" />
                        {holdsActive && <span className="absolute right-1.5 top-[7px] size-1.5 rounded-full bg-brand" />}
                      </>
                    ) : (
                      <span className="h-px w-6 bg-line transition-colors group-hover/fold:bg-line-strong" />
                    )}
                  </button>
                </Tooltip>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleGroup(g.label!)}
                  aria-expanded={!isFolded}
                  className="group/fold flex items-center justify-between rounded-md px-3 pb-1 pt-1 text-xs font-medium text-subtle transition-colors hover:text-ink"
                >
                  <span className="flex items-center gap-1.5">
                    {g.label}
                    {isFolded && holdsActive && <span className="size-1.5 rounded-full bg-brand" aria-label="Current page is in this group" />}
                  </span>
                  <ChevronDown className={cn("size-3.5 transition-transform duration-300", isFolded && "-rotate-90")} />
                </button>
              ))}
            <div className={cn("grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]", isFolded ? "grid-rows-[0fr]" : "grid-rows-[1fr]")}>
              <div inert={isFolded} className={cn("grid min-h-0 gap-0.5 overflow-hidden transition-opacity duration-300", isFolded && "opacity-0")}>
                {shown.map((it) => link(it, compact, onNavigate))}
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );

  const planCard = (compact: boolean) =>
    compact ? (
      <Tooltip content={isLive ? `Live · ${usage.members} members` : "Not live yet. Go live"}>
        <Link
          href={can.manageBilling ? `${base}/billing` : base}
          className={cn("mx-auto flex size-9 items-center justify-center rounded-md transition-colors", isLive ? "hover:bg-surface-2" : "bg-warning-soft hover:brightness-95")}
        >
          {isLive ? <span className="size-2 rounded-full bg-success" /> : <Sparkles className="size-4 text-warning" />}
        </Link>
      </Tooltip>
    ) : !isLive ? (
      <div className="rounded-lg border border-warning/30 bg-warning-soft/60 p-3.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
          <span className="size-1.5 rounded-full bg-warning" /> Not live yet
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-muted">
          {usage.blockedJoins > 0 ? `${usage.blockedJoins} guests tried to join this month.` : "Guests can't join your card until you go live."}
        </p>
        {can.manageBilling && (
          <Button asChild size="sm" className="mt-3 w-full">
            <Link href={`${base}/billing`}>
              <Sparkles className="size-3.5" /> Go live
            </Link>
          </Button>
        )}
      </div>
    ) : (
      <div className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3 py-2.5 text-xs">
        <span className="size-1.5 rounded-full bg-success" />
        <span className="font-medium">Live</span>
        <span className="ml-auto tabular-nums text-muted">{usage.members} members</span>
      </div>
    );

  const account = (compact: boolean, onNavigate?: () => void) => (
    <DropdownMenu>
      <Tooltip content={displayName} disabled={!compact}>
        <DropdownMenuTrigger
          className={cn(
            "flex w-full items-center gap-2.5 rounded-md p-2 text-left text-sm outline-none transition-colors hover:bg-surface-2 data-[state=open]:bg-surface-2",
            compact && "justify-center",
          )}
        >
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand text-[11px] font-semibold uppercase text-brand-ink">{initials(displayName)}</span>
          {!compact && (
            <>
              <span className="min-w-0 flex-1 truncate font-medium">{displayName}</span>
              <MoreHorizontal className="size-4 text-subtle" />
            </>
          )}
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent align="start" side={compact ? "right" : "top"} className={compact ? "w-64" : "w-[var(--radix-dropdown-menu-trigger-width)] min-w-0"}>
        <div className="flex items-center gap-2.5 px-2.5 py-2">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-semibold uppercase text-brand-ink">{initials(displayName)}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{displayName}</p>
            <p className="truncate text-xs capitalize text-muted">
              {restaurant.role === "staff" ? "Cashier" : restaurant.role}
              {user.name ? <span className="normal-case"> · {user.email}</span> : null}
            </p>
          </div>
        </div>
        <DropdownMenuSeparator />
        {accountLinks
          .filter((it) => it.show)
          .map(({ href, label, icon: Icon }) => (
            <DropdownMenuItem key={href} asChild>
              <Link href={href} onClick={onNavigate}>
                <Icon /> {label}
              </Link>
            </DropdownMenuItem>
          ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  /* ---------------------------------------------------------------- layout */

  return (
    <TooltipProvider>
      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        entries={paletteEntries}
        placeholder="Search pages, or type a guest's name or number"
        fallback={(q) => ({ href: `${base}/customers?q=${encodeURIComponent(q)}`, label: `Search customers for "${q}"`, icon: Users, group: "Customers" })}
      />
      {/* Mobile header + drawer */}
      <div className="sticky top-0 z-40 lg:hidden print:hidden">
        <header className="flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-3 backdrop-blur">
          <Button variant="ghost" size="icon" aria-label={mobileOpen ? "Close menu" : "Open menu"} aria-expanded={mobileOpen} onClick={() => setMobileOpen((o) => !o)}>
            {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
          <LogoMark className="size-6" />
          <div className="min-w-0 flex-1">{switcher(false)}</div>
        </header>
        {mobileOpen && (
          <div className="absolute inset-x-0 top-14 max-h-[calc(100dvh-3.5rem)] overflow-y-auto border-b border-line bg-surface p-3 shadow-pop animate-[fade-up_0.18s_var(--ease-out-soft)]">
            {searchButton(false)}
            {branchSwitcher(false)}
            {nav(false, () => setMobileOpen(false))}
            <div className="mt-3 grid gap-2 border-t border-line pt-3">
              {planCard(false)}
              <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">{account(false, () => setMobileOpen(false))}</div>
                <ThemeToggle />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Desktop sidebar */}
      <aside
        data-collapsed={collapsed}
        className={cn(
          "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:flex print:hidden",
          collapsed ? "w-[72px]" : "w-64",
        )}
      >
        <div className={cn("flex items-center border-b border-line p-2", collapsed && "flex-col gap-1")}>
          <div className={cn("min-w-0", collapsed ? "w-full" : "flex-1")}>{switcher(collapsed)}</div>
          <Tooltip content={collapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"} side={collapsed ? "right" : "bottom"}>
            <button
              type="button"
              onClick={toggleCollapsed}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="flex size-9 shrink-0 items-center justify-center rounded-md text-subtle transition-colors hover:bg-surface-2 hover:text-ink"
            >
              {collapsed ? <PanelLeftOpen className="size-[18px]" /> : <PanelLeftClose className="size-[18px]" />}
            </button>
          </Tooltip>
        </div>

        {/* Nav and the plan card scroll together on short screens, so the card never covers the nav. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden p-3">
          {searchButton(collapsed)}
          {branchSwitcher(collapsed)}
          {nav(collapsed)}
          <div className="mt-auto shrink-0 pt-4">{planCard(collapsed)}</div>
        </div>

        <div className="grid shrink-0 gap-2 border-t border-line p-3">
          {account(collapsed)}
        </div>
      </aside>
    </TooltipProvider>
  );
}
