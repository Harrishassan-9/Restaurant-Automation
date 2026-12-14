import { ArrowRight, BellRing, Check, Gift, Lock, MapPin, QrCode, ShieldCheck, Smartphone, Stamp, TrendingUp, Users } from "lucide-react";
import Link from "next/link";
import { Faq } from "@/components/marketing/faq";
import { HeroDemo } from "@/components/marketing/hero-demo";
import { ProductTabs } from "@/components/marketing/product-tabs";
import { Reveal } from "@/components/marketing/reveal";
import { Button } from "@/components/ui/button";
import { getPublicPlans } from "@/lib/plans";

export default async function HomePage() {
  const plans = await getPublicPlans();

  return (
    <>
      <Hero />
      <Problem />
      <HowItWorks />
      <section id="product" className="flex min-h-[calc(100dvh-4rem)] flex-col justify-center px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <SectionHeading title="Built for the whole restaurant" subtitle="The owner sees the numbers, the cashier stamps in seconds, the guest just scans." />
          <Reveal className="mt-8">
            <ProductTabs />
          </Reveal>
        </div>
      </section>
      <Features />
      <Pricing plans={plans} />
      <section id="faq" className="flex min-h-[calc(100dvh-4rem)] flex-col justify-center px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <SectionHeading title="Questions owners ask us" />
          <Reveal className="mt-12">
            <Faq />
          </Reveal>
        </div>
      </section>
    </>
  );
}

function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
     <h2 className="text-3xl leading-[1.1] font-semibold tracking-[-0.035em] text-balance sm:text-[2.6rem]">{title}</h2>
      {subtitle && <p className="mt-3 text-pretty text-lg text-muted">{subtitle}</p>}
    </Reveal>
  );
}

function Hero() {
  const steps = [
    { icon: QrCode, title: "Guest scans", body: "QR on the table" },
    { icon: Stamp, title: "Cashier stamps", body: "4-digit code + bill" },
    { icon: Gift, title: "Reward unlocks", body: "They come back" },
  ];

  return (
    <section className="relative flex min-h-[calc(100dvh-4rem)] items-center overflow-hidden px-4 py-10 sm:px-6 lg:py-6">
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div className="absolute -left-40 top-0 size-[520px] rounded-full bg-brand/10 blur-[120px]" />
        <div className="absolute -right-20 bottom-0 size-[420px] rounded-full bg-accent/10 blur-[120px]" />
        <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(var(--line-strong)_1px,transparent_1px)] [background-size:24px_24px] [mask-image:radial-gradient(ellipse_60%_55%_at_30%_40%,black,transparent)]" />
      </div>

      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-6">
        <div className="text-center lg:text-left">
          <Reveal>
            <p className="inline-flex items-center gap-2 text-sm text-muted">
              <MapPin className="size-4 text-brand" /> For cafés and restaurants across Pakistan
            </p>
          </Reveal>
          <Reveal delay={80}>
            <h1 className="mt-4 text-[2.6rem] font-semibold leading-[1.05] tracking-[-0.035em] text-balance sm:text-[3.5rem]">
              Bring your guests back, visit after visit.
            </h1>
          </Reveal>
          <Reveal delay={160}>
            <p className="mx-auto mt-5 max-w-[30rem] text-pretty text-lg leading-relaxed text-muted lg:mx-0">
              Regulars puts a stamp card on your guests&apos; phones and shows you exactly who comes back. No app to download, no new till.
            </p>
          </Reveal>
          <Reveal delay={240}>
            <div className="mt-8 flex flex-col items-center gap-5 sm:flex-row sm:justify-center lg:justify-start">
              <Button asChild size="lg" className="w-full px-6 sm:w-auto">
                <Link href="/register">
                  Register your restaurant <ArrowRight className="size-4" />
                </Link>
              </Button>
              <a href="#how-it-works" className="group inline-flex items-center gap-1.5 text-[15px] font-medium text-ink">
                How it works
                <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </a>
            </div>
          </Reveal>
          <Reveal delay={320}>
            <ol className="mx-auto mt-10 grid max-w-lg grid-cols-3 gap-2 lg:mx-0">
              {steps.map(({ icon: Icon, title, body }, i) => (
                <li key={title} className="relative rounded-xl border border-line bg-surface/70 p-3 text-left backdrop-blur">
                  <div className="flex items-center justify-between">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
                      <Icon className="size-4" />
                    </span>
                    <span className="text-xs tabular-nums text-subtle">{i + 1}</span>
                  </div>
                  <p className="mt-3 text-[13px] font-semibold leading-tight">{title}</p>
                  <p className="mt-0.5 text-xs text-muted">{body}</p>
                </li>
              ))}
            </ol>
          </Reveal>
          <Reveal delay={380}>
            <p className="mt-5 text-sm text-subtle">$199 a month per restaurant · cancel anytime</p>
          </Reveal>
        </div>
        <Reveal delay={200}>
          <HeroDemo />
        </Reveal>
      </div>
    </section>
  );
}
function Problem() {
  const items = [
    { icon: Users, title: "You don't know your regulars", body: "Most guests pay and leave without a trace. There's no list, no number, no way to invite them back." },
    { icon: Stamp, title: "Paper cards don't work", body: "They get lost, faked or forgotten at home, and they tell you nothing about who visits or how often." },
    { icon: TrendingUp, title: "Discounts bleed margin", body: "Blanket deals reward everyone equally. A visit-based reward only pays out when a guest actually returns." },
  ];
  return (
    <section className="border-y border-line bg-surface px-4 py-20 sm:px-6">
      <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-3">
        {items.map(({ icon: Icon, title, body }, i) => (
          <Reveal key={title} delay={i * 100}>
            <div className="flex size-10 items-center justify-center rounded-lg bg-canvas text-muted ring-1 ring-line">
              <Icon className="size-5" />
            </div>
            <h3 className="mt-5 text-lg font-semibold">{title}</h3>
            <p className="mt-2 text-[15px] text-muted">{body}</p>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

function HowItWorks() {
  const steps = [
    { icon: Gift, title: "Pick your reward", body: "\"Visit 5 times in 60 days, get a free brownie.\" One rule, with a live preview as you type." },
    { icon: QrCode, title: "Print your QR", body: "Each branch gets a unique QR poster. Put it on tables and the counter." },
    { icon: Smartphone, title: "Guests scan & join", body: "Phone number, one-time code, done. They see their card and a 4-digit check-in code." },
    { icon: Stamp, title: "Cashier stamps", body: "Code + bill amount. The guest's card fills a stamp live, and rewards unlock automatically." },
  ];
  return (
    <section id="how-it-works" className="flex min-h-[calc(100dvh-4rem)] flex-col justify-center px-4 py-16 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <SectionHeading title="Live before your next customer walks in" subtitle="No hardware, no integrations, no training session." />
        <div className="relative mt-16 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div aria-hidden="true" className="absolute left-0 right-0 top-7 hidden h-px bg-gradient-to-r from-transparent via-line-strong to-transparent lg:block" />
          {steps.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={i * 110}>
              <div className="group relative h-full rounded-2xl border border-line bg-surface p-6 shadow-card transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-pop">
                <div className="flex items-center justify-between">
                  <div className="flex size-14 items-center justify-center rounded-2xl bg-brand-soft text-brand transition-transform duration-300 group-hover:scale-105">
                    <Icon className="size-6" />
                  </div>
                  <span className="font-mono text-sm text-subtle">0{i + 1}</span>
                </div>
                <h3 className="mt-6 font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-muted">{body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Features() {
  const features = [
    { icon: ShieldCheck, title: "Fraud-resistant by design", body: "Verified phones, minimum spend, one stamp a day and a full audit log of every stamp and redemption." },
    { icon: BellRing, title: "Reminders that bring them back", body: "WhatsApp nudges when a guest is one visit away, or their reward is about to expire. (Pro)" },
    { icon: TrendingUp, title: "Numbers that matter", body: "Repeat-guest rate, lapsed guests and reward redemptions, not vanity metrics." },
    { icon: Lock, title: "Your data stays yours", body: "Each restaurant sees only its own guests. Marketing only reaches guests who opted in." },
  ];
  return (
    <section className="bg-[#0c1311] px-4 py-24 text-[#eef3f0] sm:px-6">
      <div className="mx-auto max-w-6xl">
        <Reveal className="max-w-2xl">
         <h2 className="text-3xl leading-[1.1] font-semibold tracking-[-0.035em] text-balance sm:text-[2.6rem]">Loyalty that pays for itself, without the paperwork</h2>
        </Reveal>
        <div className="mt-14 grid gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-2">
          {features.map(({ icon: Icon, title, body }, i) => (
            <Reveal key={title} delay={i * 80} className="h-full">
              <div className="h-full bg-[#0c1311] p-7 transition-colors duration-300 hover:bg-white/[0.03]">
                <Icon className="size-5 text-brand" />
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-2 text-sm text-[#eef3f0]/60">{body}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const PLAN_FEATURES: Record<string, string[]> = {
  pro: [
    "Digital stamp card with a unique QR per branch",
    "Cashier stamp screen on any phone, tablet or laptop",
    "Unlimited loyalty members, branches and staff",
    "WhatsApp reward reminders and win-back messages",
    "Owner dashboard: repeat guests, lapsed guests, rewards",
    "Fraud controls and a full audit log",
  ],
};

function Pricing({ plans }: { plans: Awaited<ReturnType<typeof getPublicPlans>> }) {
  const plan = plans.find((p) => p.tier === "pro");
  const promises = [
    { title: "Pay when you go live", body: "Register and design your card first. Billing starts when guests can join." },
    { title: "7-day refund", body: "Not right for your restaurant? Full refund on your first payment." },
    { title: "Cancel anytime", body: "No contracts. Keep access until the end of the month you paid for." },
  ];

  return (
    <section id="pricing" className="flex min-h-[calc(100dvh-4rem)] flex-col justify-center px-4 py-12 sm:px-6">
      <div className="mx-auto grid w-full max-w-5xl items-center gap-12 lg:grid-cols-[minmax(0,1fr)_420px]">
        <Reveal>
         <h2 className="text-3xl leading-[1.1] font-semibold tracking-[-0.035em] text-balance sm:text-[2.6rem]">One plan. Everything included.</h2>
          <p className="mt-4 max-w-md text-pretty text-lg text-muted">One returning table a week covers it.</p>
          <ul className="mt-8 grid gap-5">
            {promises.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand">
                  <Check className="size-3.5" strokeWidth={3} />
                </span>
                <span>
                  <span className="block font-medium">{p.title}</span>
                  <span className="block text-sm text-muted">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
        </Reveal>

        {plan && (
          <Reveal delay={120}>
            <div className="relative rounded-3xl border border-brand/40 bg-surface p-7 shadow-pop ring-1 ring-brand/20">
              <p className="font-semibold">{plan.name}</p>
              <p className="mt-3 flex items-baseline gap-1.5">
                <span className="text-5xl font-semibold tracking-tight">${plan.price_minor / 100}</span>
                <span className="text-sm text-muted">/ month per restaurant</span>
              </p>
              <p className="mt-2 text-sm text-muted">{plan.tagline}</p>
              <ul className="mt-6 grid gap-2.5 text-sm">
                {(PLAN_FEATURES[plan.tier] ?? []).map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-success" /> {f}
                  </li>
                ))}
              </ul>
              <Button asChild size="lg" className="mt-7 w-full">
                <Link href="/register">Register your restaurant</Link>
              </Button>
            </div>
          </Reveal>
        )}
      </div>
    </section>
  );
}