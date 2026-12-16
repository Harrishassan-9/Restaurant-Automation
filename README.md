# Regulars

**Turn first-time diners into regulars.** A digital stamp card, e-menu and table ordering for restaurants and cafés in Pakistan. Guests scan a QR code, no app to install. The restaurant sees who comes back, who is one visit from a reward and who is slipping away.

**Live:** https://restaurant-automation-nu.vercel.app

- Product scope, architecture and milestones: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Reviewer note and demo path: [`docs/SUBMISSION.md`](docs/SUBMISSION.md)

---

## What it does

**For guests** (`/r/[code]`, phone first, English / Roman Urdu / Urdu)

- Scan a table or counter QR and pick *I'm a regular*, *I'm new here* or *Just show me the menu*.
- Join with a phone number and a 4-digit code. Numbers from Pakistan and a short list of other countries are supported.
- A regular on the phone they used before signs in with just their number; on a new phone they confirm it once with a code.
- Show the 4-digit check-in code at the counter; the stamp lands on the card live. A new code is issued at every sign-in.
- Browse the menu with photos, order from the table and follow the order from kitchen to table.
- *My orders* shows this sitting's orders and the bills stamped on the card. Each table QR is its own sitting: once staff close the last order, the next scan starts fresh.
- The page takes the restaurant's colour from its logo.

**For restaurants** (`/app/[org]`)

- Overview: visits today, guests on the card, who came back, who is slipping away, a *Needs you* list and the loyalty card preview.
- Stamp a visit: a counter terminal with a keypad, the guest's progress and rewards ready to redeem.
- Orders board, customers, analytics with PDF and CSV exports, guest feedback.
- Menu with categories, photos, availability and featured dishes.
- Tables & QR with live table status, printable QR codes and a QR poster.
- Loyalty card rules with a live preview, team invites, plan and billing (Stripe test mode).
- Guided first-run setup after registering: card, logo and address, tables and QR, team, menu, first stamp.

**For us** (`/admin`): revenue, restaurants, invoices, rewards, users, analytics, messages and settings.

**Money:** one paid plan, **Pro at $199/month per restaurant**. Registering and designing the card is free; going live is paid.

---

## Try the demo

| Who | How |
|---|---|
| Owner | Sign in at `/login` with `demo@regulars.pk`. The sign-in code shows on screen (shared demo account). Restaurant: *Kahwa House*. |
| Guest | Open the guest page from *QR poster* and sign in with `0300 9990001`. In demo mode the code shows on screen. |
| Stamp | In the dashboard, *Stamp a visit*, type the guest's 4-digit code and the bill. |
| New restaurant | `/register`, then pay with Stripe test card `4242 4242 4242 4242`. |

Email, SMS and WhatsApp run in **demo mode**: codes show on screen and messages are recorded, not sent.

---

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS v4 · Supabase (Postgres, Auth, Row Level Security, Storage, pg_cron) · Stripe · Radix UI · zod · @react-pdf/renderer · Vercel.

## Architecture in brief

- **Multi-tenant by design.** Every tenant table has `organization_id`, RLS is on for every table, and composite foreign keys block cross-tenant references.
- **Rules live in the database.** Loyalty (stamps, minimum bill, rolling window, one stamp a day, rewards), order pricing and tax run in `SECURITY DEFINER` functions that re-check permissions. The UI only previews totals.
- **Least privilege.** API roles get column-level update grants; the anonymous role can read almost nothing. The service-role client is used only after our own check (guest flows after phone verification or the remembered-device cookie, the Stripe webhook after its signature check, `/admin` after the admin check).
- **Guests have no Supabase Auth account.** Phone OTP (4 digits, rate limited) plus a hashed remembered-device cookie.
- **Owners and staff** sign in with an email code; staff join through hashed invite links.
- **Money** is stored as `bigint` minor units and rates as basis points.
- **Observability:** structured logs with request ids; secrets are redacted and phones and emails masked.

---

## Getting started

### Prerequisites

- Node.js 22+
- A Supabase project (free tier is fine)
- A Stripe account in test mode (only needed for billing)

### 1. Install and configure

```bash
npm install
cp .env.example .env
```

Fill in `.env`. Every variable is documented in [`.env.example`](.env.example):

| Variable | Where it comes from |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys |
| `SUPABASE_DB_URL` | Supabase → Connect → **Session pooler** URI (CLI only, never on Vercel) |
| `GUEST_SESSION_SECRET` | Any random string of 32+ characters |
| `OTP_DELIVERY_MODE`, `EMAIL_DELIVERY_MODE`, `WHATSAPP_DELIVERY_MODE` | `dev` shows codes on screen and records messages without sending |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe dashboard (test mode) |

### 2. Set up the database

```bash
npm run db:push        # apply supabase/migrations
npm run db:test        # SQL tests, in a transaction that is always rolled back
npm run stripe:setup   # create the Pro product and store its price id
```

### 3. Run

```bash
npm run dev            # http://localhost:3000
```

### Optional: demo data and an admin

```bash
npm run admin:grant -- you@example.com   # first platform admin (creates the account if needed)
npm run db:seed-demo                     # "Kahwa House" demo restaurant (~4 min, idempotent)
npm run db:seed-islamabad                # 10 Islamabad restaurants with made-up guests (~15 min, idempotent)
```

Later admins are added from `/admin/users`.

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / serve it |
| `npm run typecheck` | `next typegen` + TypeScript |
| `npm run lint` | ESLint |
| `npm run db:push` | Apply new migrations in `supabase/migrations` |
| `npm run db:test` | Run `supabase/tests/*.sql` in a rolled-back transaction |
| `npm run db:types` | Regenerate `src/types/database.ts` from the live schema |
| `npm run db:lint` | Supabase schema linter |
| `npm run stripe:setup` | Create or reuse the Stripe product and store its price id in `plans` |
| `npm run admin:grant -- <email>` | Make the first platform admin |
| `npm run db:seed-demo` | Seed the *Kahwa House* demo restaurant |
| `npm run db:seed-islamabad` | Seed 10 Islamabad restaurants for the admin console |

The `db:*`, `stripe:*` and seed scripts read `.env`.

---

## Project layout

```
src/
  app/
    (marketing)/          landing, pricing, product and footer pages
    (auth)/               register, login, invite, email-code confirm
    start/[org]/          first run: paywall, welcome, guided setup
    app/[org]/            restaurant app (overview, stamp, orders, customers, menu, tables, …)
    r/[code]/             guest card, e-menu and table ordering
    admin/                platform admin console
    api/webhooks/stripe/  Stripe webhook
  components/             UI kit (ui/), dashboard blocks, charts, loyalty card
  lib/                    auth/session, supabase clients, guest flows, billing, pdf, csv,
                          email, messaging, phone, logger, validated env
  proxy.ts                session refresh, route guards, request ids
  types/database.ts       generated from Supabase
supabase/
  migrations/             schema, RLS, grants and RPCs (never edit an applied file)
  tests/                  SQL smoke tests
scripts/                  db, stripe, admin and seed helpers
docs/                     roadmap and submission note
```

---

## Testing and quality

Work is done when these pass:

```bash
npm run typecheck
npm run lint
npm run build
npm run db:test            # after any schema change
npm audit --omit=dev       # should report 0 vulnerabilities
```

The SQL tests cover the loyalty flow, team and branch limits, menu and analytics, ordering and tax invoices, grants and RLS, table sittings, guest visit history and check-in codes.

## Database changes

- Never edit an applied migration. Add a new file in `supabase/migrations/`, then run `db:push`, `db:types` and `db:test`.
- To replace a function, copy its latest body into the new migration.
- Every new function or table gets a test in `supabase/tests/`.
- Migrations are applied to the live project before the code that needs them is merged, so keep them backwards compatible with `main`.

## Deployment

- Hosted on Vercel (Next.js preset, Node 22).
- Set the same variables as `.env` on Vercel, **except** `SUPABASE_DB_URL`.
- Stripe webhook: `/api/webhooks/stripe` with checkout, subscription and `invoice.paid` / `invoice.payment_failed` events.
- Birthday rewards run daily inside Supabase via pg_cron; nothing to schedule on Vercel.

---

## Not built yet

- **WhatsApp campaigns** are recorded in demo mode; real sending needs an approved Meta Business number and templates. The sidebar shows them as *Coming soon*.
- **Branch management** is *Coming soon* in the sidebar.
- **Email** runs in demo mode until a sending domain is set up for Resend.
- **In-app payments** (Raast or card) need a licensed aggregator; the guest *Pay here* button is a disabled *Live soon* placeholder.
- **Menu import** from a photo, PDF or spreadsheet is a *Live soon* placeholder.
- **FBR/PRA real-time invoice reporting** is not built.
- Stripe doesn't onboard Pakistani merchants; production billing would use a local gateway (e.g. Safepay or PayFast) or a foreign entity.
