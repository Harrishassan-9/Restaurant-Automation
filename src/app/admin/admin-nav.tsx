"use client";

import { CircleDollarSign, Inbox, LayoutDashboard, LogOut, Store, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/(auth)/actions";
import { LogoMark } from "@/components/brand/logo";
import { Badge } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/restaurants", label: "Restaurants", icon: Store },
  { href: "/admin/revenue", label: "Revenue", icon: CircleDollarSign },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/messages", label: "Messages", icon: Inbox },
];

export function AdminNav({ email }: { email: string }) {
  const pathname = usePathname();
  const active = (href: string) => (href === "/admin" ? pathname === href : pathname.startsWith(href));

  const links = ITEMS.map(({ href, label, icon: Icon }) => (
    <Link
      key={href}
      href={href}
      aria-current={active(href) ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
        active(href) ? "bg-surface-2 text-ink" : "text-muted hover:bg-surface-2/60 hover:text-ink",
      )}
    >
      <Icon className={cn("size-[18px]", active(href) ? "text-brand" : "text-subtle")} />
      {label}
    </Link>
  ));

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 overflow-x-auto border-b border-line bg-surface/90 px-3 backdrop-blur lg:hidden">
        <LogoMark className="size-6" />
        <Badge tone="brand">Admin</Badge>
        <nav className="ml-2 flex gap-1">{links}</nav>
        <button
          type="button"
          onClick={() => void signOut()}
          aria-label="Sign out"
          className="ml-auto flex size-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <LogOut className="size-4" />
        </button>
      </header>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-2.5 border-b border-line px-4 py-4">
          <LogoMark />
          <span className="font-semibold">Regulars</span>
          <Badge tone="brand" className="ml-auto">
            Admin
          </Badge>
        </div>
        <nav className="grid gap-0.5 p-3">{links}</nav>
        <div className="mt-auto border-t border-line p-3">
          <p className="truncate px-2 text-xs text-muted">{email}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-2 flex w-full items-center gap-2 rounded-md px-2 py-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>
    </>
  );
}
