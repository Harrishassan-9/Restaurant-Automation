import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ContentPage } from "@/content/pages";
import { PageBack } from "./page-back";
import { Reveal } from "./reveal";

const anchor = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/** Shared layout for About, policies, support pages and product pages. */
export function ContentPageView({ page, children }: { page: ContentPage; children?: ReactNode }) {
  const showToc = page.sections.length > 3;

  return (
    <article className="px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
      <header className={showToc ? "mx-auto max-w-5xl" : "mx-auto max-w-3xl"}>
        <PageBack section={page.eyebrow} title={page.title} />
        <Reveal>
         <h1 className="text-4xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">{page.title}</h1>
          <p className="mt-5 max-w-2xl text-pretty text-lg text-muted">{page.description}</p>
          {page.updated && <p className="mt-6 text-sm text-subtle">Last updated {page.updated}</p>}
        </Reveal>
      </header>

      {children && <div className="mx-auto mt-14 max-w-5xl">{children}</div>}

      <div className={showToc ? "mx-auto mt-16 grid max-w-5xl gap-12 lg:grid-cols-[200px_minmax(0,1fr)]" : "mx-auto mt-14 max-w-3xl"}>
        {showToc && (
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24">
              <p className="text-xs font-medium uppercase tracking-wider text-subtle">On this page</p>
              <ul className="mt-4 grid gap-2.5 border-l border-line">
                {page.sections.map((s) => (
                  <li key={s.heading}>
                    <a href={`#${anchor(s.heading)}`} className="-ml-px block border-l border-transparent pl-4 text-sm text-muted transition-colors hover:border-brand hover:text-ink">
                      {s.heading}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </nav>
        )}

        <div className="grid gap-12">
          {page.sections.map((s, i) => (
            <Reveal key={s.heading} delay={Math.min(i, 3) * 60}>
              <section id={anchor(s.heading)} className="scroll-mt-24">
                <h2 className="text-xl font-semibold tracking-tight">{s.heading}</h2>
                <div className="mt-4 grid gap-4 text-[15px] leading-7 text-muted">
                  {s.body.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                {s.bullets && (
                  <ul className="mt-4 grid gap-2.5 text-[15px] leading-7 text-muted">
                    {s.bullets.map((b) => (
                      <li key={b} className="flex gap-3">
                        <span className="mt-[11px] size-1.5 shrink-0 rounded-full bg-brand" />
                        {b}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </Reveal>
          ))}

          {page.cta && (
            <Reveal>
              <div className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between">
                <p className="font-medium">Questions? We reply within a couple of hours during support hours.</p>
                <Button asChild>
                  <Link href={page.cta.href}>
                    {page.cta.label} <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </Reveal>
          )}
        </div>
      </div>
    </article>
  );
}
