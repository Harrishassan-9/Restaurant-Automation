import { Clock, MapPin, MessageSquare } from "lucide-react";
import Link from "next/link";
import { PageBack } from "@/components/marketing/page-back";
import { Reveal } from "@/components/marketing/reveal";
import { ContactForm } from "./contact-form";

/** Shared layout for /contact (sales) and /support (customer service). */
export function ContactShell({ kind, eyebrow, title, description }: { kind: "sales" | "support"; eyebrow: string; title: string; description: string }) {
  const info = [
    { icon: Clock, title: "Support hours", body: "Mon–Sat 11 am – 11 pm, Sun 2 pm – 10 pm (PKT)", href: "/support-hours" },
    { icon: MapPin, title: "Where we are", body: "Islamabad, with on-site setup in Islamabad & Rawalpindi", href: "/location" },
    { icon: MessageSquare, title: "Quick answers", body: "Most questions are answered in our FAQs", href: "/faq" },
  ];

  return (
    <div className="px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
      <div className="mx-auto max-w-6xl">
        <PageBack section={eyebrow} title={title} />
      </div>
      <div className="mx-auto grid max-w-6xl gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Reveal>
         <h1 className="text-4xl font-semibold tracking-[-0.035em] text-balance sm:text-5xl">{title}</h1>
          <p className="mt-5 max-w-md text-lg text-muted">{description}</p>
          <ul className="mt-10 grid gap-3">
            {info.map(({ icon: Icon, title: t, body, href }) => (
              <li key={t}>
                <Link href={href} className="flex gap-4 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong">
                  <Icon className="mt-0.5 size-5 shrink-0 text-brand" />
                  <span>
                    <span className="block text-sm font-medium">{t}</span>
                    <span className="block text-sm text-muted">{body}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Reveal>
        <Reveal delay={120}>
          <ContactForm kind={kind} />
        </Reveal>
      </div>
    </div>
  );
}
