# Regulars: submission note

**Live:** https://restaurant-automation-nu.vercel.app · **Repo:** github.com/Harrishassan-9/Restaurant-Automation

## The idea

Restaurants and cafés in Pakistan live on repeat customers but have no idea who they are. Paper stamp cards get lost, POS loyalty modules are expensive, and nobody installs a restaurant's app.

**Regulars turns first-time diners into regulars.** The restaurant prints a QR. A guest scans it, enters their phone number (no app, no account) and gets a digital stamp card. At the till, the cashier types the guest's 4-digit code and the bill amount. The card fills a stamp live on the guest's phone. After *N* visits the reward unlocks, and the owner finally sees who comes back, who's one visit from a reward and who's slipping away.

It is deliberately the **retention core** of the reference PRD. Ordering, payments and tax come later (see `docs/ROADMAP.md`), because loyalty delivers value on day one with no menu sync, kitchen workflow or POS integration.

## Try it in two minutes

| | |
|---|---|
| **Owner dashboard** | Sign in at `/login` with **demo@regulars.pk**. The code appears on screen (shared demo account). Restaurant: *Kahwa House*, 85 guests, 90 days of history. |
| **Guest card** | Open the guest page from *QR poster* (or scan the QR). Enter **0300 9990001**: this guest is one stamp away from a reward. The code is shown on screen in demo mode. |
| **Stamp a visit** | In the dashboard, *Stamp a visit* → type the guest's 4-digit code and a bill over Rs 800. Watch the guest's phone unlock the reward. |
| **Register your own** | `/register` → paywall → Stripe test card `4242 4242 4242 4242` → welcome → guided setup. Sign out mid-setup and sign back in: you resume on the same step. |

## The journeys

**Owner (the buyer).** Register (restaurant, city, name, email) → email code → **paywall** with benefits, price and the payback maths → Stripe Checkout → **welcome** → **guided setup**: design the card with a live preview, add the address, print the QR, invite cashiers, add the menu, stamp yourself once. Progress is stored on the restaurant, so leaving and coming back resumes on the same step. Skipping is allowed; a checklist stays on the dashboard.

**Cashier.** Invited by email → opens the link → email code → lands on the stamp screen for their branch. Every stamp is tracked to a person.

**Guest.** Scan → sees the reward *before* being asked for anything → phone + code → card with a 4-digit code → stamps arrive live. English and Urdu, 56px targets, one action per screen.

**Us (platform admin).** `/admin`: MRR and collected revenue, growth charts, every restaurant with its point of contact and performance, user management (admin access, suspend sign-in), CSV and PDF exports.

## How it makes money

- **One plan: Pro at $199 / month per restaurant.** No free tier. Registering and designing the card is free; going live is paid.
- **The paywall is felt, not explained.** Guests who scan an unpaid restaurant's QR are turned away and counted ("14 guests tried to join this month"). The dashboard lists guests one visit from a reward next to a locked "Nudge them on WhatsApp". A second branch or the first team invite opens the upgrade.
- **It pays for itself.** Four extra returning tables a week at Rs 3,500 ≈ Rs 60,000 a month, versus ≈ Rs 56,000 for Pro. The analytics page then shows the real repeat revenue, which is what keeps the subscription.
- Stripe Checkout, Customer Portal, webhook-synced subscriptions and invoices (downloadable as PDF). Stripe doesn't onboard Pakistani merchants; production billing would use Safepay/PayFast or a foreign entity.

## First 100 paying restaurants

1. **Founder-led, one city at a time (Islamabad → Lahore).** Café clusters (F-7, F-6, Blue Area; MM Alam, DHA) where owners know each other. Walk in with a printed poster and set the card up on the spot; the guided setup is built for that 8-minute visit.
2. **Show them the blocked-joins number.** Leave a free poster at the counter for a week before going live. "23 guests tried to join" is the close.
3. **Referral month free** for every owner who brings another restaurant (owners talk in WhatsApp groups).
4. **Partners:** POS resellers and café equipment suppliers already visit every new café; pay them a first-month commission.
5. **Proof content:** the analytics PDF is shareable. Publish anonymised "repeat rate before/after" stories from the first 10 cafés.

## Built to last

Next.js 16 (App Router, Cache Components) · Supabase Postgres with RLS on every table · loyalty rules in transactional `SECURITY DEFINER` RPCs (one stamp per day, minimum bill, rolling window, immutable program versions, no double redemption) · composite tenant foreign keys · SQL smoke tests (`npm run db:test`) · structured logs with request ids and PII masking · zod at every boundary. Details and the 10,000-restaurant scaling notes are in `docs/ROADMAP.md`.
