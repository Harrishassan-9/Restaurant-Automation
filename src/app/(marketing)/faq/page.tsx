import type { Metadata } from "next";
import Link from "next/link";
import { Faq } from "@/components/marketing/faq";
import { PageBack } from "@/components/marketing/page-back";
import { Reveal } from "@/components/marketing/reveal";

export const metadata: Metadata = { title: "FAQs", description: "Answers to the questions restaurant owners ask us most." };

export default function FaqPage() {
  return (
    <div className="px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
      <div className="mx-auto max-w-3xl">
        <PageBack section="Customer support" title="FAQs" />
        <Reveal>
         <h1 className="text-4xl font-semibold tracking-[-0.035em] text-balance sm:text-5xl">Frequently asked questions</h1>
          <p className="mt-5 text-lg text-muted">
            Can&apos;t find what you need?{" "}
            <Link href="/support" className="font-medium text-brand hover:underline">
              Message customer service
            </Link>
            .
          </p>
        </Reveal>
        <Reveal className="mt-12">
          <Faq />
        </Reveal>
      </div>
    </div>
  );
}
