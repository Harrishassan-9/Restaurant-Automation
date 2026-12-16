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
| One paid plan, no free tier | Owners register and design their card for free, then "Go live" with Pro. One decision, one price, and every guest who scans an unpaid restaurant's QR is a measured paywall signal. |

## 2. The moment of value

**Owner (the buyer), under 60 seconds:**
1. Clicks **Register your restaurant**, then enters restaurant name, city, their name and work email.
2. Enters the 6-digit code from their inbox. The account and restaurant are created together.
3. Sets the reward with a **live preview of the guest's card** next to the form.
4. Gets the **branch QR poster**, ready to print, and a "scan it with your phone now" prompt.

**Guest (scans the QR):** sees the reward → enters phone → OTP → card with a 4-digit code. The cashier types the code and bill amount, and the guest's card **fills a stamp live**.

## 3. Monetisation

**Pro: $199 / month per restaurant.** Every branch, member and seat included. Owners can register, design their card and look around for free; guests can only join once the restaurant goes live.

| Included in Pro | |
|---|---|
| Unlimited loyalty members, branches and team seats | ✓ |
| Cashier stamp screen, rewards, fraud controls (min bill, one stamp a day) | ✓ |
| Menu with categories and photos | ✓ |
| Analytics with PDF and CSV reports, customer export | ✓ |
| WhatsApp nudges and win-back (rolling out) | ✓ |

Prices and limits live in `public.plans` (the hidden `starter` row = "not live": 0 members, 1 branch, 1 seat). Stripe IDs are stored there by `npm run stripe:setup`.

**Where the paywall sits:**
1. **First run.** After registering, the owner lands on a full-screen paywall (benefits, price, the maths), then a welcome screen and a guided setup that resumes where they left off.
2. **Blocked joins.** Guests who scan an unpaid restaurant's QR are turned away and counted: *"14 guests tried to join this month"*.
3. **Locked revenue.** The dashboard lists guests one visit from a reward with a locked "Nudge them on WhatsApp".
4. **Growth.** A second branch or the first team invite opens the upgrade sheet.

**Checkout:** Stripe Checkout (test mode) → webhook (`subscriptions` + `invoices` kept in sync, idempotent via `stripe_events`) → Customer Portal for card and cancellation. Invoices are downloadable as PDF from the billing page; the admin console reports MRR and collected revenue from them.

> Stripe does not onboard Pakistani merchants. In production, billing would run through a local aggregator (Safepay / PayFast) or a foreign entity. Stripe test mode demonstrates the full flow for the assignment.

## 4. Architecture

```
Next.js 16 (App Router, Vercel)
├── Marketing + auth       /  /register  /login  /invite/[token]  /auth/confirm
├── First run              /start/[org] (paywall) → /welcome → /setup (guided, resumable)
├── Restaurant app         /app/[org]/…           (signed-in restaurant users, RLS)
├── Guest card + e-menu    /r/[branchCode]?t=[table]  (menu, ordering, phone OTP, service role)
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

### M0 — Foundation ✅ *(Iteration 1)*
Next.js 16 + Supabase scaffold, tenancy/loyalty schema with RLS, transactional loyalty RPCs, Stripe product, structured logging, validated env, design tokens.

### M1–M4 — Accounts, core loop, monetisation, dashboard ✅ *(Iteration 2)*
- [x] UI kit (custom select, dialog, dropdown, OTP input, toasts, skeletons) and marketing site
- [x] Register / sign in with email codes (rate limited, no passwords)
- [x] Loyalty card with live preview, QR poster, guest card `/r/[code]` (EN/Urdu, phone OTP)
- [x] Cashier stamp screen, reward redemption
- [x] Paid-only pricing, Stripe Checkout, Customer Portal, webhook
- [x] Overview dashboard, customers list, platform admin console

### M5 — Team, branches, insights ✅ *(Iteration 3)*
- [x] Invite managers/cashiers by email; accept via link + email code; remove members; seat limits
- [x] Branch management (Pro) with a branch switcher; QR poster and stamp screen per branch
- [x] Customers: search, segments, pagination, guest detail with visit history, void a visit (with reason)
- [x] CSV export (Pro, audited); "one visit away" list with locked WhatsApp nudge
- [x] Analytics: KPIs vs previous period, charts (returning vs new, bills, busiest days, guest mix), top regulars; PDF and CSV reports
- [x] Menu: categories, items, prices, labels, photos (resized in the browser), sold-out toggle

### M6 — First-run experience ✅ *(Iteration 3)*
- [x] Full-screen paywall → welcome → guided 6-step setup, progress saved server-side (resumes after sign-out)
- [x] Dashboard onboarding checklist derived from real data
- [x] Number-only inputs with a short toast, placeholders everywhere, live field validation
- [x] Production email templates (code + one-click fallback link + raw link, plain-text part)

### M7 — Platform admin ✅ *(Iteration 3)*
- [x] Overview with MRR, collected revenue and growth charts
- [x] Restaurants: point of contact, performance, status filters, CSV and PDF platform report
- [x] Restaurant detail: contact (email/phone/WhatsApp), 30-day activity chart, invoices, team, audit log, grant Pro / suspend
- [x] Revenue: monthly chart, invoice list, CSV
- [x] Users: search, platform-admin access, suspend sign-in, CSV; admins are added only by another admin ("Add admin" by email, or `npm run admin:grant` for the first one)

### M8 — Launch & submission
- [x] Seeded demo restaurant + demo guest (`npm run db:seed-demo`)
- [x] Submission note (`docs/SUBMISSION.md`)
- [x] Vercel env: `DEMO_ACCOUNT_EMAIL`, Stripe webhook events incl. `invoice.paid`
- [ ] Loom walkthrough (5–10 min)

### M9 — Ordering, invoicing, growth loops, security ✅ *(Iteration 4)*
- [x] Tables with their own QR (`/r/{branch}?t={table}`), bulk add, printable QR sheet
- [x] Guest e-menu on every QR: categories, photos, labels, sold-out
- [x] QR table ordering: cart, verified-phone ordering, live status for the guest, orders board for staff (chime, kitchen flow, cancel with reason)
- [x] Tax invoices: tax authority, NTN/registration, rate by payment method (cash vs card/Raast/wallets), service charge, gapless invoice numbers, A5 PDF for staff and guest
- [x] Closing a bill stamps the guest's card automatically (no separate code)
- [x] Roman Urdu on the guest card (EN / Roman / اردو)
- [x] Birthday rewards (guest sets birthday once; issued daily by pg_cron and at check-in)
- [x] Referral rewards (share link on WhatsApp; reward when the friend's first bill is stamped)
- [x] Feedback after a visit, with a one-tap Google review prompt for 4–5 stars
- [x] WhatsApp campaigns (one-visit-away nudge, win-back) with consent, cooldowns and an outbox; Meta Cloud API or demo mode
- [x] Security pass: column-level grants (owners can't lift a suspension, bypass branch limits or edit counters), anon locked out of every table and function, CSP and security headers, upload content sniffing, PostgREST filter allow-list, `npm audit` clean, SQL tests for all of it

## Later (beyond the assignment)
1. **WhatsApp go-live:** approved templates and a Business number (the code path exists; `WHATSAPP_DELIVERY_MODE=meta`), SMS fallback for OTP
2. **In-app payments:** Raast QR / card via a licensed aggregator (today the payment method is recorded at the till), bill split
3. **FBR / PRA real-time invoice reporting** (POS integration with each authority's API and QR on the invoice)
4. Kitchen display screen and printer integration, multi-language menu items, modifiers (sizes, add-ons)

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
npm run db:seed-demo        # optional: demo restaurant "Kahwa House" with 90 days of data
npm run dev                 # http://localhost:3000
```
