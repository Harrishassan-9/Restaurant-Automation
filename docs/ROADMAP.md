# Regulars — Roadmap

> Working name. Renaming is a one-line change in `src/lib/site.ts`.

**Regulars turns first-time diners into regulars.** A restaurant registers, sets one rule ("5 visits in 60 days → free brownie") and prints a QR code. Guests scan it, verify their phone and get a digital stamp card. The cashier stamps it by typing a 4-digit code. Guests come back for the reward, and the owner finally sees who their regulars are.

Reference: `PRD Restaurant Retention Platform.docx`. That document describes a full platform (ordering, payments, tax, POS). This product is **the retention core of that PRD, done properly**. Everything else is sequenced in [Later](#later-beyond-the-assignment).

---

## 1. Why this scope

The assignment judges two things above all: **a first-time user gets value within a minute**, and **an obvious path to money**.

| Decision | Why |
|---|---|
| Lead with loyalty, not QR ordering | Ordering needs a menu, a kitchen workflow and payments before anyone gets value. A stamp card delivers value on day one with zero setup beyond one rule. |
| Cashier enters a 4-digit code with the bill amount | Works with any till, any POS and cash. No integration needed. It still enforces the PRD's rules: verified guest, minimum spend, one stamp per day. |
| Guests never install an app or create an account | A QR code and a phone OTP. The reward is shown *before* we ask for the number (PRD risk table). |
| One free plan + one paid plan | The simplest paywall story: Starter is free and capped, Pro is $199/month and unlimited. One decision for the owner. |

## 2. The moment of value

**Owner (the buyer), under 60 seconds:**
1. Clicks **Register your restaurant**, then enters restaurant name, city, their name and work email.
2. Enters the 6-digit code from their inbox. The account and restaurant are created together.
3. Sets the reward with a **live preview of the guest's card** next to the form.
4. Gets the **branch QR poster**, ready to print, and a "scan it with your phone now" prompt.

**Guest (scans the QR):** sees the reward → enters phone → OTP → card with a 4-digit code. The cashier types the code and bill amount, and the guest's card **fills a stamp live**.

## 3. Monetisation

| | **Starter** — Free | **Pro** — $199 / month per restaurant |
|---|---|---|
| Branches | 1 | Unlimited |
| Loyalty members | 100 | Unlimited |
| Staff seats | 2 | Unlimited |
| WhatsApp automations (progress, unlock, expiry reminders) | — | ✓ |
| Win-back campaigns for lapsed guests | — | ✓ |
| Customer list export, full analytics | — | ✓ |

Prices and limits live in the `public.plans` table, the single source of truth read by both the app and the database. Stripe IDs are stored there by `npm run stripe:setup`.

**Where the paywall sits:**
1. **Member cap.** Guest #101 cannot join. The attempt is logged, and the dashboard shows *"14 guests tried to join this week — your Starter plan is full"*. This is the strongest trigger, because the restaurant is already turning customers away.
2. **Locked revenue.** The dashboard shows *"23 guests are 1 visit away from a reward"* with a locked "Nudge them on WhatsApp" button.
3. **Second branch.** "Add branch" opens the upgrade sheet.

**Why they pay:** one returning table per week covers the plan. The dashboard frames Pro against measured repeat revenue, not features.

**Checkout:** Stripe Checkout (sandbox), Stripe Customer Portal for cancel and update card, and a webhook that keeps `public.subscriptions` in sync.

> Stripe does not onboard Pakistani merchants. In production, billing would run through a local aggregator (Safepay / PayFast) or a foreign entity. Stripe test mode demonstrates the full flow for the assignment.

## 4. Architecture

```
Next.js 16 (App Router, Vercel)
├── Marketing + auth       /  /register  /login  /invite/[token]
├── Restaurant app         /app/[org]/…           (signed-in restaurant users, RLS)
├── Guest card             /r/[branchCode]        (phone OTP, service role, server-only)
├── Platform admin         /admin/…               (platform_admins only)
├── Stripe webhook         /api/webhooks/stripe
└── proxy.ts               session refresh, route guards, x-request-id
        │
Supabase (Postgres 17, Auth, eu-west-1)
├── RLS on every table, tenant isolation by organization_id
├── SECURITY DEFINER RPCs for multi-step writes (loyalty rules run in one transaction)
└── private schema for auth helpers (not exposed via the API)
```

### Identities and auth

| Who | How they sign in | Data access |
|---|---|---|
| **Restaurant owner / manager / staff** | Supabase Auth, **email OTP** (6-digit code, no passwords). Registration = verify email → `register_restaurant()` RPC. | Signed-in client, RLS-scoped to their organizations and branch |
| **Guest (diner)** | Custom phone OTP (`otp_challenges`, hashed, 5-min TTL, 3 sends / 10 min, 5 attempts). Device remembered 90 days via signed cookie (`diner_devices`). | Server-only, service-role RPCs (`guest_card`, `guest_check_in`) |
| **Platform admin (us)** | Same email OTP as restaurant users. Access granted by a row in `platform_admins`. | Service-role client after the admin check |

B2B wording everywhere: *Register your restaurant*, *Sign in to your restaurant*, *Invite your team*. Never "sign up".

### Roles

| Role | Scope | Can |
|---|---|---|
| Owner | All branches | Everything, including billing, the loyalty program, team and branches |
| Manager | One branch, or all | Stamp, redeem, void visits (with reason), view customers and analytics |
| Staff | One branch | Stamp and redeem |

Enforced twice: RLS policies (reads), and permission checks inside every RPC (writes).

## 5. Data model

Migrations: `supabase/migrations/`. Smoke tests: `supabase/tests/`. Generated types: `src/types/database.ts`.

```
organizations ─┬─ organization_members ── auth.users ── profiles
  (tenant)     ├─ invitations
               ├─ branches ─────────────── check_ins
               ├─ subscriptions ── plans
               ├─ loyalty_programs (versioned, immutable)
               ├─ customers ── diners (global guest identity)
               │     ├─ visits (every bill: counted / below_minimum_spend / daily_limit_reached)
               │     └─ rewards (snapshot title + expiry)
               └─ audit_logs
```

| Rule (PRD) | Where it is enforced |
|---|---|
| One counted visit per guest per restaurant per day (LY-03) | Partial unique index `visits_one_counted_per_day` + check in `record_visit` |
| Minimum spend (LY-03/04) | `record_visit` compares against the current program |
| Rolling window (LY-06) | Progress counts unconsumed stamps newer than `window_days` |
| Reward unlock + counter reset (LY-07) | `record_visit` creates the reward and marks the stamps it used |
| Program edits don't hurt existing rewards (LY-12) | Programs are immutable versions; rewards snapshot title and expiry. In-progress stamps carry over to the new rule. |
| One reward per bill, no double redemption (LY-10) | `redeem_reward` row-locks and checks status |
| Audit of sensitive actions (BR-03) | `private.write_audit` called from every RPC |
| Plan limits | `guest_check_in` checks `plans.max_loyalty_members` under an advisory lock |

Money is `bigint` minor units. Timestamps are `timestamptz`. The business day uses the org's timezone.

### Built to scale to 10,000 restaurants

Rough load at 10k restaurants: ~30M customers, ~500k visits/day, ~180M visits/year.

- **Shared schema with `organization_id` on every tenant row.** No per-tenant schemas, which keeps migrations at O(1).
- **Every index RLS relies on leads with `organization_id`.** RLS helpers are `STABLE SECURITY DEFINER` and wrapped in `(select …)`, so Postgres evaluates them once per statement, not per row.
- **Composite foreign keys `(organization_id, id)`.** A visit cannot reference another tenant's branch or customer, even through a bug.
- **Denormalised counters** on `customers` (visits, spend, last visit), so list pages never aggregate `visits`.
- **Hot paths are single RPC round trips:** `guest_card`, `claim_check_in`.
- **When needed:** monthly range partitioning of `visits` and `audit_logs` (past ~50M rows), daily rollup tables refreshed by `pg_cron` for analytics, a Supabase read replica for dashboards, and Supavisor transaction pooling for serverless.

## 6. Engineering standards

- **Logging:** `createLogger(scope)` from `src/lib/logger.ts`. In development it prints readable coloured lines; in production, one JSON line per event. Secrets are redacted and phones/emails masked automatically. Every request gets an `x-request-id` from `proxy.ts`. Log at the boundaries: action start and finish with timing, every external call (Supabase, Stripe, OTP), and every failure with the serialised error.
- **Validation:** zod at every boundary (forms, server actions, webhooks, env).
- **Env:** `src/lib/env.ts` (public) and `src/lib/env.server.ts` (secrets, `server-only`). Both fail fast with a readable message.
- **Database:** never edit an applied migration; add a new one. Run `npm run db:test` after every schema change and `npm run db:types` to refresh types.
- **Git:** one branch per working session. Commits are prefixed `[FEAT]`, `[BUG]`, `[DOCS]`, `[TEST]`, `[CHORE]` or `[REFACTOR]`. Pushes happen after review, and merges into `main` via PR.

## 7. Milestones

### M0 — Foundation ✅ *(session 2026-12-14)*
- [x] Next.js 16 + TypeScript + Tailwind v4 scaffold
- [x] Supabase schema: tenancy, roles, plans, subscriptions, audit log, loyalty core (4 migrations)
- [x] RLS on every table; tenant isolation verified by smoke test
- [x] Loyalty rules as transactional RPCs; 7-step smoke test passes on the live DB
- [x] Stripe sandbox product (Pro $199/mo) linked to `plans`
- [x] Structured logger, validated env, Supabase clients (user / browser / admin), `proxy.ts`
- [x] Design tokens (light/dark), themed scrollbars, base layout

### M1 — Restaurant accounts
- [ ] UI kit: button, input, OTP input, custom select/combobox, dialog/sheet, toast, skeletons
- [ ] Marketing home with **Register your restaurant** and **Sign in**
- [ ] Register restaurant: details → email OTP → `register_restaurant()` → onboarding
- [ ] Sign in with email OTP (unknown email → "No restaurant registered with this email")
- [ ] Supabase Auth email template showing `{{ .Token }}`; custom SMTP (Resend) for deliverability
- [ ] App shell `/app/[org]`: sidebar, restaurant switcher, account menu, sign out
- [ ] Session → membership resolution; users without a restaurant land on onboarding

### M2 — Core loop: card → stamp → reward
- [ ] Onboarding: reward setup with live card preview → QR poster (PNG/PDF)
- [ ] Guest card `/r/[code]`: reward upfront → phone → OTP (dev mode shows the code) → card
- [ ] Marketing consent checkbox, unticked by default (CI-03)
- [ ] Live check-in code; card animates the new stamp after the cashier claims it
- [ ] Cashier **Stamp** screen: 4-digit code + bill amount → result (counted / below minimum / already today)
- [ ] Redeem reward at the till; void a visit (manager, with reason)

### M3 — Monetisation
- [ ] Pricing page (reads `plans`)
- [ ] Paywall moments: member cap banner, locked WhatsApp nudge, second branch
- [ ] Stripe Checkout → webhook (`/api/webhooks/stripe`, idempotent via `stripe_events`) → plan active
- [ ] Billing page + Stripe Customer Portal; past-due banner

### M4 — Owner dashboard
- [ ] Overview: new vs returning guests, repeat-visit rate, rewards unlocked/redeemed
- [ ] "Almost there" list (1 visit away) and "At risk" list (lapsed 30+ days)
- [ ] Customers table with search, filters and export (Pro)
- [ ] Blocked joins counter (Starter)

### M5 — Team & branches
- [ ] Invite manager/staff by email → accept via OTP
- [ ] Branch management (Pro): name, address, province, Google Maps link, QR per branch
- [ ] Audit log viewer

### M6 — Platform admin `/admin`
- [ ] Restaurants list: search, plan, status, members, visits, created date
- [ ] Restaurant detail: owners, branches, subscription, recent audit log
- [ ] Actions: suspend/reactivate, change plan (comp), logged support access
- [ ] KPIs: restaurants, paying restaurants, MRR, guests, visits / day

### M7 — Launch & submission
- [ ] Deploy to Vercel (`restaurant-automation-nu.vercel.app`); env vars; Stripe webhook live
- [ ] Seeded demo restaurant + demo guest for reviewers
- [ ] Submission note (idea, journey, monetisation, first 100 paying users)
- [ ] Loom walkthrough (5–10 min)

## Later (beyond the assignment)
In PRD order of value:
1. **WhatsApp delivery** (approved provider, templates, SMS fallback) for OTP, progress, unlock, expiry and win-back
2. **Feedback & Google review prompt** after a stamped visit
3. **QR table ordering:** menu, table sessions, staff order feed, printing
4. **In-app payments:** Raast QR via a licensed aggregator, bill split, tax by payment method
5. Urdu / Roman Urdu, birthday and referral rewards, FBR/PRA/SRB invoicing, POS export

## 8. Open questions
- Final product name and domain.
- Production billing provider for Pakistan (Safepay / PayFast vs foreign entity + Stripe).
- WhatsApp Business provider and SMS gateway.
- Multi-branch brands: stamps shared across branches (current default) or per branch?

## 9. Local setup

```bash
npm install
cp .env.example .env        # fill in Supabase + Stripe test keys
npm run db:push             # apply migrations
npm run db:test             # smoke-test loyalty rules (rolled back)
npm run stripe:setup        # create/reuse the Pro product, store price id
npm run dev                 # http://localhost:3000
```
