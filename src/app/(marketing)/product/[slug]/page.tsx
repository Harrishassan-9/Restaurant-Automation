import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPageView } from "@/components/marketing/content-page";
import { Reveal } from "@/components/marketing/reveal";
import { PRODUCT_PAGES } from "@/content/pages";

export function generateStaticParams() {
  return PRODUCT_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = PRODUCT_PAGES.find((p) => p.slug === slug);
  return page ? { title: page.title, description: page.description } : {};
}

export default async function ProductPage({ params }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  const page = PRODUCT_PAGES.find((p) => p.slug === slug);
  if (!page) notFound();

  return (
    <ContentPageView page={page}>
      <div className="grid gap-4 md:grid-cols-3">
        {page.highlights.map((h, i) => (
          <Reveal key={h.title} delay={i * 90} className="h-full">
            <div className="h-full rounded-2xl border border-line bg-surface p-6 shadow-card">
              <span className="font-mono text-xs text-subtle">0{i + 1}</span>
              <h2 className="mt-4 font-semibold">{h.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted">{h.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </ContentPageView>
  );
}
