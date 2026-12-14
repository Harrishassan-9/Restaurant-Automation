/**
 * Copy for the public information pages linked from the footer. One source so
 * the footer, sitemap and pages never drift apart.
 *
 * Policies are written for a Pakistan-based SaaS selling to businesses. They
 * are a sensible starting point, not legal advice; have them reviewed before
 * taking real payments.
 */

export interface ContentSection {
  heading: string;
  body: string[];
  bullets?: string[];
}

export interface ContentPage {
  slug: string;
  title: string;
  eyebrow: string;
  description: string;
  updated?: string;
  sections: ContentSection[];
  cta?: { label: string; href: string };
}

const UPDATED = "14 December 2026";

export const INFO_PAGES: ContentPage[] = [
  {
    slug: "about",
    eyebrow: "Company",
    title: "We help restaurants keep the guests they already won",
    description: "Regulars is digital loyalty built for how restaurants and cafés in Pakistan actually work.",
    sections: [
      {
        heading: "Why we exist",
        body: [
          "Most restaurants spend heavily to win a first visit and then lose the guest at the door. There is no list, no phone number and no reason to come back, so every month starts from zero.",
          "Paper stamp cards were meant to fix this. They get lost, faked and forgotten, and they tell the owner nothing. We built Regulars to replace them with something guests actually keep: a card on the phone they already carry.",
        ],
      },
      {
        heading: "What we believe",
        body: ["A loyalty programme should be simple enough to explain at the till and fair enough that nobody feels cheated."],
        bullets: [
          "Guests should never need to install an app or remember a password.",
          "Cashiers should be able to stamp a visit in seconds, on any device.",
          "Owners should own their customer list and see the numbers that matter.",
          "Rewards should go to people who actually come back, not to everyone.",
        ],
      },
      {
        heading: "Where we are",
        body: [
          "We started in Islamabad and Rawalpindi, working directly with cafés, dessert parlours and casual dining brands, and we are expanding to Lahore and Karachi next.",
        ],
      },
    ],
    cta: { label: "Register your restaurant", href: "/register" },
  },
  {
    slug: "location",
    eyebrow: "Company",
    title: "Our location",
    description: "Based in Islamabad, serving restaurants across Pakistan.",
    sections: [
      {
        heading: "Where we work",
        body: [
          "Our team is based in Islamabad. Regulars runs entirely online, so restaurants anywhere in Pakistan can register and go live without a visit from us.",
          "For restaurants in Islamabad and Rawalpindi we offer on-site setup: we print and place your QR posters and train your cashiers in a single short visit.",
        ],
      },
      {
        heading: "Cities we actively support",
        body: ["On-site help is available in these cities, with remote onboarding everywhere else:"],
        bullets: ["Islamabad", "Rawalpindi", "Lahore (coming next)", "Karachi (coming next)"],
      },
      {
        heading: "Visiting us",
        body: ["We meet restaurant owners by appointment. Send us a message and we will arrange a time that suits your service hours."],
      },
    ],
    cta: { label: "Contact us", href: "/contact" },
  },
  {
    slug: "privacy",
    eyebrow: "Policies",
    title: "Privacy policy",
    description: "What we collect, why, and the control restaurants and guests have over it.",
    updated: UPDATED,
    sections: [
      {
        heading: "Who this applies to",
        body: [
          "This policy covers restaurant owners and staff who use the Regulars dashboard, and guests who join a restaurant's loyalty card. Each restaurant decides how it uses its own guest list; we process that data on the restaurant's behalf.",
        ],
      },
      {
        heading: "What we collect",
        body: ["We collect the minimum needed to run a loyalty card:"],
        bullets: [
          "Guests: mobile number (verified with a one-time code), visits, bill amounts entered by staff, rewards, and marketing consent. Name and birthday only if the guest chooses to add them.",
          "Restaurant users: name, work email, optional phone, role and activity in the dashboard.",
          "Technical: IP address and device information for security, rate limiting and fraud prevention.",
        ],
      },
      {
        heading: "How we use it",
        body: [
          "To verify identities, record visits and rewards, show restaurants their own statistics, prevent abuse, and keep the service running. We never sell personal data and we never share one restaurant's guests with another.",
          "Guests receive promotional messages only if they ticked the consent box, and can stop at any time by replying STOP or asking the restaurant.",
        ],
      },
      {
        heading: "Storage and security",
        body: [
          "Data is encrypted in transit and at rest and isolated per restaurant at the database level. One-time codes and device tokens are stored only as hashes. Card payments are handled by our payment provider; we never see or store card numbers.",
        ],
      },
      {
        heading: "Your choices",
        body: [
          "Guests can ask a restaurant, or us, to delete their data. Restaurant owners can export or delete their restaurant's data by contacting support. We respond to requests within 30 days.",
        ],
      },
    ],
  },
  {
    slug: "terms",
    eyebrow: "Policies",
    title: "Terms and conditions",
    description: "The agreement between Regulars and the restaurants that use it.",
    updated: UPDATED,
    sections: [
      {
        heading: "The service",
        body: [
          "Regulars provides a digital loyalty card, QR posters, a cashier stamping screen and an owner dashboard. By registering a restaurant you confirm that you are authorised to act for that business.",
        ],
      },
      {
        heading: "Your responsibilities",
        body: ["You are responsible for the rewards you promise and for how your staff use the service."],
        bullets: [
          "Honour rewards your guests have earned under the terms shown on their card.",
          "Only enter real bill amounts and only stamp visits that happened.",
          "Keep staff accounts to people who work for you and remove them when they leave.",
          "Only message guests who have opted in, and follow WhatsApp's business policies.",
        ],
      },
      {
        heading: "Subscription and payment",
        body: [
          "Pro is billed monthly in advance, per restaurant. Prices are shown before you subscribe. Taxes may apply. If a payment fails we retry for a short period, after which guests can no longer join until billing is resolved.",
        ],
      },
      {
        heading: "Availability",
        body: [
          "We aim for high availability during restaurant hours and schedule maintenance late at night. The service is provided as is; our total liability is limited to the fees you paid in the three months before a claim.",
        ],
      },
      {
        heading: "Ending the agreement",
        body: [
          "You can cancel at any time from your billing page. We may suspend accounts that abuse the service or the guests on it. Pakistani law governs these terms.",
        ],
      },
    ],
  },
  {
    slug: "refund-policy",
    eyebrow: "Policies",
    title: "Refund policy",
    description: "Simple, fair rules for subscription refunds.",
    updated: UPDATED,
    sections: [
      {
        heading: "First payment",
        body: [
          "If Regulars isn't right for your restaurant, ask for a refund within 7 days of your first Pro payment and we will refund it in full. No questions asked.",
        ],
      },
      {
        heading: "Renewals",
        body: [
          "Monthly renewals are not refunded once a billing period has started, but you keep full access until the end of the period you paid for. Cancel before your renewal date to avoid the next charge.",
        ],
      },
      {
        heading: "Billing mistakes",
        body: ["If you were charged twice or charged after cancelling, contact us and we will refund the incorrect charge in full."],
      },
      {
        heading: "How refunds are paid",
        body: ["Refunds go back to the original payment method and usually arrive within 5 to 10 business days, depending on your bank."],
      },
    ],
    cta: { label: "Request a refund", href: "/support" },
  },
  {
    slug: "cancellation-policy",
    eyebrow: "Policies",
    title: "Cancellation policy",
    description: "Cancel anytime, keep access until the end of your billing period.",
    updated: UPDATED,
    sections: [
      {
        heading: "How to cancel",
        body: ["Owners can cancel from Plan & billing → Manage billing in the dashboard. Cancellation takes effect at the end of the current billing period."],
      },
      {
        heading: "What happens to your guests",
        body: [
          "Until the period ends, everything keeps working. After that, new guests can't join and visits can't be stamped, but your data, guest list and earned rewards are kept for 90 days in case you come back.",
        ],
      },
      {
        heading: "Deleting your data",
        body: ["If you'd rather we delete everything straight away, contact support after cancelling and we will confirm once it's done."],
      },
    ],
  },
  {
    slug: "support-hours",
    eyebrow: "Customer support",
    title: "Support hours",
    description: "When to reach us, and how fast we reply.",
    sections: [
      {
        heading: "Hours (Pakistan time)",
        body: ["We match restaurant hours, not office hours."],
        bullets: [
          "Monday to Saturday: 11:00 am to 11:00 pm",
          "Sunday: 2:00 pm to 10:00 pm",
          "Public holidays: urgent issues only",
        ],
      },
      {
        heading: "Response times",
        body: ["Within support hours we reply to most messages within 2 hours. Anything stopping you from stamping visits is treated as urgent and handled first."],
      },
      {
        heading: "Before you write",
        body: ["Many questions are answered in our FAQs. If not, send us a message and include your restaurant name so we can help faster."],
      },
    ],
    cta: { label: "Contact customer service", href: "/support" },
  },
];

export interface ProductPage extends ContentPage {
  highlights: { title: string; body: string }[];
}

export const PRODUCT_PAGES: ProductPage[] = [
  {
    slug: "stamp-cards",
    eyebrow: "Product",
    title: "Digital stamp cards",
    description: "A loyalty card on every guest's phone. No app, no password, no paper.",
    highlights: [
      { title: "One clear rule", body: "\"Visit 5 times in 60 days, get a free brownie.\" Guests understand it in a second." },
      { title: "Fair by design", body: "Minimum spend, one stamp per day and a rolling window are enforced automatically." },
      { title: "Change it anytime", body: "Edits apply to new visits; rewards already earned keep their original terms." },
    ],
    sections: [
      {
        heading: "How guests use it",
        body: [
          "A guest scans your QR, sees the reward straight away, enters their mobile number and confirms a one-time code. Their card opens in the browser and remembers them for 90 days.",
          "When they pay, they show a 4-digit check-in code. The cashier enters it with the bill amount and the guest watches the stamp land on their card.",
        ],
      },
    ],
    cta: { label: "Design your card", href: "/register" },
  },
  {
    slug: "qr-posters",
    eyebrow: "Product",
    title: "QR table posters",
    description: "A unique, print-ready QR for every branch.",
    highlights: [
      { title: "Print in one click", body: "A ready-made poster with your reward, three simple steps and your QR." },
      { title: "Unique per branch", body: "Each branch gets its own unguessable code, so every visit is tied to the right location." },
      { title: "Use your own design", body: "Download the QR as a crisp SVG for menus, table tents and receipts." },
    ],
    sections: [
      {
        heading: "Where to put it",
        body: ["On every table, at the counter and on your menu. The more places guests see it, the more of them join before they leave."],
      },
    ],
    cta: { label: "Get your QR", href: "/register" },
  },
  {
    slug: "cashier",
    eyebrow: "Product",
    title: "Cashier stamp screen",
    description: "Stamp a visit in five seconds on any phone, tablet or laptop.",
    highlights: [
      { title: "Code + amount", body: "Type the guest's 4-digit code, see who it is, enter the bill. Done." },
      { title: "Rewards at the till", body: "Ready rewards appear automatically and are redeemed with one tap." },
      { title: "Everything logged", body: "Every stamp, redemption and correction is recorded with who did it and when." },
    ],
    sections: [
      {
        heading: "Works with your existing till",
        body: ["No POS integration, no new hardware. Staff sign in with their own account, so you always know who stamped what."],
      },
    ],
    cta: { label: "Register your restaurant", href: "/register" },
  },
  {
    slug: "dashboard",
    eyebrow: "Product",
    title: "Owner dashboard",
    description: "The numbers that tell you whether guests are coming back.",
    highlights: [
      { title: "Repeat-guest rate", body: "The share of your members who came back, the number loyalty is meant to move." },
      { title: "Guests at risk", body: "Who hasn't visited in 30 days, ready for a win-back message." },
      { title: "Reward ROI", body: "Rewards unlocked and redeemed against the visits they brought in." },
    ],
    sections: [
      {
        heading: "Built for owners, not analysts",
        body: ["Open it on your laptop or tablet and know in ten seconds how this week compares to the last."],
      },
    ],
    cta: { label: "See it with your data", href: "/register" },
  },
  {
    slug: "whatsapp",
    eyebrow: "Product",
    title: "WhatsApp reminders",
    description: "Bring guests back with the app they already check every day.",
    highlights: [
      { title: "Progress nudges", body: "\"You're one visit away from a free brownie\" after each stamp." },
      { title: "Expiry reminders", body: "A heads-up 7 days and 2 days before an earned reward expires." },
      { title: "Win-back", body: "A friendly message to guests who haven't visited in 30 days." },
    ],
    sections: [
      {
        heading: "Opt-in only",
        body: ["Messages only go to guests who ticked the consent box, capped at two per week, and anyone can stop them by replying STOP."],
      },
    ],
    cta: { label: "Register your restaurant", href: "/register" },
  },
];

export const FOOTER_COLUMNS = [
  {
    title: "Company",
    links: [
      { href: "/about", label: "About us" },
      { href: "/contact", label: "Contact us" },
      { href: "/location", label: "Our location" },
    ],
  },
  {
    title: "Product",
    links: PRODUCT_PAGES.map((p) => ({ href: `/product/${p.slug}`, label: p.title })),
  },
  {
    title: "Policies",
    links: [
      { href: "/privacy", label: "Privacy policy" },
      { href: "/terms", label: "Terms and conditions" },
      { href: "/refund-policy", label: "Refund policy" },
      { href: "/cancellation-policy", label: "Cancellation policy" },
    ],
  },
  {
    title: "Customer support",
    links: [
      { href: "/faq", label: "FAQs" },
      { href: "/support", label: "Customer service" },
      { href: "/support-hours", label: "Support hours" },
    ],
  },
] as const;
