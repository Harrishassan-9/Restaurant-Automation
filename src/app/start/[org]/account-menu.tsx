"use client";

import { ChevronDown, LayoutDashboard, LogOut } from "lucide-react";
import Link from "next/link";
import { signOut } from "@/app/(auth)/actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function AccountMenu({ slug, email, restaurantName }: { slug: string; email: string; restaurantName: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex h-9 items-center gap-2 rounded-md px-2 text-sm outline-none transition-colors hover:bg-surface-2 data-[state=open]:bg-surface-2">
        <span className="flex size-7 items-center justify-center rounded-full bg-brand text-[11px] font-semibold uppercase text-brand-ink">{email.slice(0, 1)}</span>
        <span className="hidden max-w-48 truncate text-muted sm:block">{restaurantName}</span>
        <ChevronDown className="size-4 text-subtle" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="truncate">{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href={`/app/${slug}`}>
            <LayoutDashboard /> Go to dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
