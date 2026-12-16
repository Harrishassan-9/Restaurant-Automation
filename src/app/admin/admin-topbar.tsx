"use client";

import { BarChart3, ChevronDown, CircleDollarSign, Download, FileText, Gift, Inbox, LayoutDashboard, LifeBuoy, Receipt, Settings, Store, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InviteAdmin } from "./users/invite-admin";

const TITLES: [string, string, LucideIcon][] = [
  ["/admin/restaurants", "Restaurants", Store],
  ["/admin/revenue", "Revenue", CircleDollarSign],
  ["/admin/invoices", "Invoices", Receipt],
  ["/admin/rewards", "Rewards", Gift],
  ["/admin/users", "Users", Users],
  ["/admin/messages", "Messages", Inbox],
  ["/admin/analytics", "Analytics", BarChart3],
  ["/admin/settings", "Settings", Settings],
  ["/admin", "Overview", LayoutDashboard],
];

/** Page title on the left, platform-wide actions on the right (every admin page). */
export function AdminTopbar() {
  const pathname = usePathname();
  const [href, title, Icon] = TITLES.find(([prefix]) => pathname.startsWith(prefix)) ?? TITLES.at(-1)!;
  const isDetail = pathname !== href;

  return (
    <div className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-line bg-canvas/85 px-6 backdrop-blur lg:flex lg:px-10">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        <Icon className="size-4 shrink-0 text-subtle" />
        {isDetail ? (
          <>
            <Link href={href} className="text-muted hover:text-ink">
              {title}
            </Link>
            <span className="text-subtle">/</span>
            <span className="truncate font-medium">Details</span>
          </>
        ) : (
          <span className="font-medium">{title}</span>
        )}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        {/* Other pages export their own filtered rows from the page header. */}
        {pathname === "/admin" && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm">
                <Download className="size-3.5" /> Export <ChevronDown className="size-3.5 text-subtle" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>Download</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <a href="/admin/restaurants/export?format=pdf" download>
                  <FileText /> Platform report (PDF)
                </a>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <a href="/admin/restaurants/export?format=csv" download>
                  <Store /> Restaurants (CSV)
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="/admin/revenue/export" download>
                  <CircleDollarSign /> Invoices (CSV)
                </a>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <a href="/admin/users/export" download>
                  <Users /> Users (CSV)
                </a>
              </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        )}
        <ThemeToggle />
        <Button asChild variant="ghost" size="sm">
          <Link href="/support">
            <LifeBuoy className="size-3.5" /> Help
          </Link>
        </Button>
        <InviteAdmin />
      </div>
    </div>
  );
}
