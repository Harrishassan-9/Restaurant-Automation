"use client";

import { Stamp } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { SupportDialog } from "./support-dialog";

const TITLES: Record<string, string> = {
  "": "Overview",
  orders: "Orders",
  stamp: "Stamp a visit",
  customers: "Customers",
  analytics: "Analytics",
  feedback: "Feedback",
  messages: "WhatsApp",
  menu: "Menu",
  tables: "Tables & QR",
  setup: "Loyalty card",
  qr: "QR poster",
  team: "Team",
  branches: "Branches",
  billing: "Plan & billing",
  settings: "Settings",
};

/** Page title on the left; theme, help and the one action cashiers use most on the right. */
export function AppTopbar() {
  const pathname = usePathname();
  const { org } = useParams<{ org: string }>();
  const base = `/app/${org}`;
  const [section = "", detail] = pathname.slice(base.length).split("/").filter(Boolean);
  const title = TITLES[section] ?? "Overview";

  return (
    <div className="sticky top-0 z-30 hidden h-14 items-center gap-3 border-b border-line bg-canvas/85 px-6 backdrop-blur lg:flex lg:px-10 print:hidden">
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
        {detail ? (
          <>
            <Link href={`${base}/${section}`} className="text-muted hover:text-ink">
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
        <ThemeToggle />
        <SupportDialog slug={org} />
        {section !== "stamp" && (
          <Button asChild size="sm">
            <Link href={`${base}/stamp`}>
              <Stamp className="size-3.5" /> Stamp a visit
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
