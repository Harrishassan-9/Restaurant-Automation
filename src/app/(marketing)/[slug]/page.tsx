import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentPageView } from "@/components/marketing/content-page";
import { INFO_PAGES } from "@/content/pages";

export function generateStaticParams() {
  return INFO_PAGES.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = INFO_PAGES.find((p) => p.slug === slug);
  return page ? { title: page.title, description: page.description } : {};
}

/** About, location, policies and support hours (content in src/content/pages.ts). */
export default async function InfoPage({ params }: PageProps<"/[slug]">) {
  const { slug } = await params;
  const page = INFO_PAGES.find((p) => p.slug === slug);
  if (!page) notFound();
  return <ContentPageView page={page} />;
}
