"use client";

import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Back button + breadcrumb for information pages. Goes back in history when
 * the visitor came from this site, otherwise to the home page (e.g. when the
 * page was opened from a shared link).
 */
export function PageBack({ section, title }: { section: string; title: string }) {
  const router = useRouter();

  const goBack = () => {
    const cameFromSite = document.referrer && new URL(document.referrer).origin === window.location.origin;
    if (cameFromSite && window.history.length > 1) router.back();
    else router.push("/");
  };

  return (
    <div className="mb-10 flex flex-wrap items-center gap-x-5 gap-y-3">
      <button
        type="button"
        onClick={goBack}
        className="group inline-flex h-9 items-center gap-2 rounded-full border border-line bg-surface pl-3 pr-4 text-sm font-medium text-ink shadow-card transition-colors hover:border-line-strong"
      >
        <ArrowLeft className="size-4 transition-transform duration-200 group-hover:-translate-x-0.5" />
        Back
      </button>
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-subtle">
        <Link href="/" className="transition-colors hover:text-ink">
          Home
        </Link>
        <ChevronRight className="size-3.5" />
        <span>{section}</span>
        <ChevronRight className="size-3.5" />
        <span aria-current="page" className="truncate text-muted">
          {title}
        </span>
      </nav>
    </div>
  );
}
