import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { FOOTER_COLUMNS } from "@/content/pages";
import { site } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="bg-[#0a110f] text-[#eef3f0]">
      <div className="mx-auto max-w-6xl px-4 pt-16 sm:px-6">
        <Link href="/" className="mx-auto flex w-fit flex-col items-center gap-2 text-center">
          <span className="flex items-center gap-3">
            <LogoMark className="size-11" />
            <span className="text-4xl font-semibold tracking-tight">{site.name}</span>
          </span>
          <span className="text-xs font-semibold uppercase tracking-[0.25em] text-[#3fd69c]">Every guest. Every visit. Every reward.</span>
        </Link>

        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-10 pb-14 md:grid-cols-4">
          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <p className="text-[15px] font-semibold text-white">{col.title}</p>
              <ul className="mt-5 grid gap-3.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="text-sm text-[#eef3f0]/70 transition-colors hover:text-[#3fd69c]">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-[#eef3f0]/60 sm:px-6">
          <p>
            Copyright © 2026 <span className="font-semibold text-white">{site.name}</span>. All rights reserved.
          </p>
          <p className="text-xs">Payments processed securely · Guest data stays with each restaurant</p>
        </div>
      </div>
    </footer>
  );
}
