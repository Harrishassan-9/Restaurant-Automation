#!/usr/bin/env node
/**
 * Seeds a realistic demo restaurant for reviewers:
 *   npm run db:seed-demo
 *
 *   - owner account DEMO_ACCOUNT_EMAIL (default demo@regulars.pk); with that env
 *     var set on the server, its sign-in code is shown on screen
 *   - "Kahwa House", Islamabad: Pro, 2 branches, loyalty card, menu
 *   - ~85 guests with 90 days of visits, rewards unlocked and redeemed
 *   - demo guest 0300 9990001 is one stamp away from a reward
 *
 * Idempotent: removes the previous demo restaurant and demo guests first.
 * Deterministic: the same data every run (seeded random).
 */
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const log = (level, msg) => console.log(`${new Date().toISOString().slice(11, 23)} ${level.padEnd(5)} [seed-demo] ${msg}`);

const env = process.env;
for (const key of ["SUPABASE_DB_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
  if (!env[key]) {
    log("ERROR", `${key} is missing in .env`);
    process.exit(1);
  }
}

const EMAIL = (env.DEMO_ACCOUNT_EMAIL || "demo@regulars.pk").toLowerCase();
const GUESTS = 85;
const PHONE = (i) => `+92300999${String(i).padStart(4, "0")}`;
const DAY = 86_400_000;
const NOW = Date.now();
const PKT = 5 * 3600_000; // Asia/Karachi, no DST

// Deterministic PRNG (mulberry32).
let seed = 20261215;
const rand = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (a, b) => a + Math.floor(rand() * (b - a + 1));
const businessDate = (ms) => new Date(ms + PKT).toISOString().slice(0, 10);
/** A time on a given day-offset during opening hours (11:00–23:00 PKT). */
const at = (daysAgo) => {
  const startOfDayPkt = Math.floor((NOW + PKT) / DAY) * DAY - PKT;
  return startOfDayPkt - daysAgo * DAY + (11 + rand() * 11.5) * 3600_000;
};

const NAMES = [
  "Ayesha", "Bilal", "Hamza", "Fatima", "Usman", "Zainab", "Ali", "Maryam", "Hassan", "Sana", "Omar", "Hira", "Danish", "Iqra",
  "Saad", "Mahnoor", "Fahad", "Areeba", "Taimur", "Noor", "Raza", "Amna", "Shahzaib", "Laiba", "Junaid", "Kiran",
];

// -----------------------------------------------------------------------------
// 1. Owner account (Supabase Auth)
// -----------------------------------------------------------------------------
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

let ownerId;
{
  const { data: existing } = await admin.from("profiles").select("id").eq("email", EMAIL).maybeSingle();
  if (existing) {
    ownerId = existing.id;
    log("INFO", `reusing demo owner ${EMAIL}`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({ email: EMAIL, email_confirm: true, user_metadata: { full_name: "Sana Malik" } });
    if (error) throw error;
    ownerId = data.user.id;
    log("INFO", `created demo owner ${EMAIL}`);
  }
}

// -----------------------------------------------------------------------------
// 2. Data (one transaction)
// -----------------------------------------------------------------------------
const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL });
await db.connect();
const q = (text, params) => db.query(text, params);

try {
  await q("begin");

  // Clean previous run: the demo owner's restaurants and the demo guest numbers.
  await q(
    `delete from public.organizations where id in (
       select organization_id from public.organization_members where user_id = $1 and role = 'owner')`,
    [ownerId],
  );
  await q(`delete from public.diners where phone_e164 like '+92300999%'`);
  await q(`update public.profiles set full_name = 'Sana Malik', phone = '+923001112233' where id = $1`, [ownerId]);

  const created = NOW - 120 * DAY;
  // Never touch a real restaurant that happens to own the slug.
  const { rows: taken } = await q(`select 1 from public.organizations where slug = 'kahwa-house'`);
  const slug = taken.length ? `kahwa-house-demo` : "kahwa-house";
  const { rows: [org] } = await q(
    `insert into public.organizations (name, slug, phone, city, brand_color, created_by, created_at, onboarding_completed_at, setup_status)
     values ('Kahwa House', $3, '+923001112233', 'Islamabad', '#0B8A5E', $1, $2, $2, 'completed')
     returning id, slug`,
    [ownerId, new Date(created), slug],
  );
  await q(`insert into public.organization_members (organization_id, user_id, role, created_at) values ($1, $2, 'owner', $3)`, [org.id, ownerId, new Date(created)]);
  await q(
    `insert into public.subscriptions (organization_id, plan, status, current_period_end) values ($1, 'pro', 'active', $2)`,
    [org.id, new Date(NOW + 20 * DAY)],
  );

  const { rows: branches } = await q(
    `insert into public.branches (organization_id, name, address, city, province, google_maps_url, created_at) values
       ($1, 'Kahwa House · F-7 Markaz', 'Shop 12, Jinnah Super Market, F-7 Markaz', 'Islamabad', 'islamabad', 'https://maps.app.goo.gl/demoF7', $2),
       ($1, 'Kahwa House · Blue Area', 'Ground floor, Saeed Plaza, Jinnah Avenue', 'Islamabad', 'islamabad', null, $3)
     returning id, name, public_code`,
    [org.id, new Date(created), new Date(created + 30 * DAY)],
  );

  const { rows: [program] } = await q(
    `insert into public.loyalty_programs (organization_id, version, visits_required, window_days, min_spend_minor, reward_title, reward_description, reward_validity_days, created_by, created_at)
     values ($1, 1, 5, 60, 80000, 'Free kahwa & cake slice', 'Any kahwa with a slice of the day''s cake', 30, $2, $3)
     returning id`,
    [org.id, ownerId, new Date(created)],
  );

  // Menu
  const menu = [
    ["Chai & Kahwa", "Brewed fresh all day", [["Karak chai", 25000, ["bestseller"]], ["Kashmiri chai", 35000, []], ["Green kahwa", 20000, ["sugar-free"]], ["Doodh patti", 22000, []]]],
    ["Breakfast", "Served until 1 pm", [["Halwa puri", 65000, ["bestseller"]], ["Paratha roll", 45000, []], ["Masala omelette", 40000, ["spicy"]]]],
    ["Desserts", "Made in our kitchen", [["Gajar halwa", 45000, ["new"]], ["Cake rusk (4)", 15000, ["vegetarian"]], ["Kheer", 35000, ["contains-nuts"]]]],
  ];
  for (const [ci, [name, description, items]] of menu.entries()) {
    const { rows: [cat] } = await q(
      `insert into public.menu_categories (organization_id, name, description, sort_order) values ($1, $2, $3, $4) returning id`,
      [org.id, name, description, ci],
    );
    for (const [ii, [item, price, tags]] of items.entries()) {
      await q(
        `insert into public.menu_items (organization_id, category_id, name, price_minor, tags, is_featured, sort_order) values ($1, $2, $3, $4, $5, $6, $7)`,
        [org.id, cat.id, item, price, tags, ci === 0 && ii === 0, ii],
      );
    }
  }

  // ---------------------------------------------------------------------------
  // Guests and their visit histories
  // ---------------------------------------------------------------------------
  const MIN = 80000;
  const WINDOW = 60 * DAY;
  let visitsTotal = 0;
  let rewardsTotal = 0;

  for (let i = 1; i <= GUESTS; i++) {
    // Visit days (days ago, descending = oldest first).
    let days;
    if (i === 1) {
      // The demo guest: one reward redeemed, now 4 stamps (one away).
      days = [50, 44, 38, 31, 25, 18, 12, 7, 2];
    } else {
      const kind = rand();
      if (kind < 0.25) {
        // Regular: every 3–7 days for most of the period.
        const start = between(55, 90);
        days = [];
        for (let d = start; d >= 0; d -= between(3, 7)) days.push(d);
      } else if (kind < 0.5) {
        const start = between(30, 85);
        days = [];
        for (let d = start; d >= 0; d -= between(8, 18)) days.push(d);
      } else if (kind < 0.68) {
        // Lapsed: came a few times, then stopped 35+ days ago.
        const start = between(70, 90);
        days = [];
        for (let d = start; d >= 36; d -= between(5, 12)) days.push(d);
      } else if (kind < 0.9) {
        days = [between(0, 45)];
      } else {
        days = []; // joined, never stamped
      }
    }
    days = [...new Set(days)].sort((a, b) => b - a);

    const joinedAt = days.length ? at(days[0]) - between(1, 20) * 60_000 : at(between(0, 30));
    const optIn = rand() < 0.6;
    const name = i === 1 ? "Ayesha (demo guest)" : rand() < 0.45 ? `${pick(NAMES)} ${String.fromCharCode(65 + between(0, 25))}.` : null;

    const { rows: [diner] } = await q(`insert into public.diners (phone_e164, created_at) values ($1, $2) returning id`, [PHONE(i), new Date(joinedAt)]);
    const homeBranch = rand() < 0.7 ? branches[0] : branches[1];
    const { rows: [customer] } = await q(
      `insert into public.customers (organization_id, diner_id, phone_e164, display_name, marketing_opt_in, marketing_opt_in_at, first_branch_id, created_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
      [org.id, diner.id, PHONE(i), name, optIn, optIn ? new Date(joinedAt) : null, homeBranch.id, new Date(joinedAt)],
    );

    // Apply the loyalty rules in time order (same rules as record_visit).
    const open = []; // counted stamps not yet used: { id, at }
    const countedDates = new Set();
    let total = 0, counted = 0, spend = 0, last = null;
    const pendingRewards = []; // { id, unlockedAt }

    for (const d of days) {
      const ts = at(d);
      const branch = rand() < 0.8 ? homeBranch : pick(branches);
      const bill = i === 1 ? between(1200, 2600) * 100 : (rand() < 0.12 ? between(300, 790) : between(850, 4500)) * 100;
      const date = businessDate(ts);
      const result = bill < MIN ? "below_minimum_spend" : countedDates.has(date) ? "daily_limit_reached" : "counted";

      // A guest with a reward ready redeems it on their next visit (most of the time).
      const ready = pendingRewards.find((r) => ts - r.unlockedAt < 30 * DAY);
      if (ready && rand() < (i === 1 ? 1 : 0.8)) {
        await q(`update public.rewards set status = 'redeemed', redeemed_at = $2, redeemed_by = $3, redeemed_branch_id = $4 where id = $1`, [
          ready.id,
          new Date(ts),
          ownerId,
          branch.id,
        ]);
        pendingRewards.splice(pendingRewards.indexOf(ready), 1);
      }

      const { rows: [visit] } = await q(
        `insert into public.visits (organization_id, branch_id, customer_id, program_id, bill_amount_minor, result, business_date, recorded_by, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
        [org.id, branch.id, customer.id, program.id, bill, result, date, ownerId, new Date(ts)],
      );
      total++;
      spend += bill;
      last = ts;
      visitsTotal++;

      if (result === "counted") {
        counted++;
        countedDates.add(date);
        // Drop stamps older than the window, then add this one.
        while (open.length && ts - open[0].at > WINDOW) open.shift();
        open.push({ id: visit.id, at: ts });
        if (open.length >= 5) {
          const used = open.splice(0, 5);
          const { rows: [reward] } = await q(
            `insert into public.rewards (organization_id, customer_id, program_id, title, unlocked_at, expires_at, created_at)
             values ($1, $2, $3, 'Free kahwa & cake slice', $4, $5, $4) returning id`,
            [org.id, customer.id, program.id, new Date(ts), new Date(ts + 30 * DAY)],
          );
          await q(`update public.visits set reward_id = $1 where id = any($2::uuid[])`, [reward.id, used.map((u) => u.id)]);
          pendingRewards.push({ id: reward.id, unlockedAt: ts });
          rewardsTotal++;
        }
      }
    }
    // Unredeemed rewards past their expiry are expired.
    await q(`update public.rewards set status = 'expired' where customer_id = $1 and status = 'available' and expires_at < now()`, [customer.id]);
    await q(
      `update public.customers set total_visits = $2, counted_visits = $3, total_spend_minor = $4, last_visit_at = $5 where id = $1`,
      [customer.id, total, counted, spend, last ? new Date(last) : null],
    );
  }

  // A few guests turned away before the restaurant went live (history for the paywall story).
  await q(
    `insert into public.audit_logs (organization_id, actor_type, action, entity_type, metadata, created_at)
     select $1, 'diner', 'customer.blocked_by_plan_limit', 'branch', jsonb_build_object('branch_id', $2::text, 'limit', 0), now() - (g || ' days')::interval
     from generate_series(100, 104) g`,
    [org.id, branches[0].id],
  );

  await q("commit");
  log("INFO", `seeded ${org.slug}: ${GUESTS} guests, ${visitsTotal} visits, ${rewardsTotal} rewards`);
  log("INFO", `owner: ${EMAIL} → /app/${org.slug}`);
  log("INFO", `guest card: /r/${branches[0].public_code} (demo guest 0300 9990001)`);
  if (!env.DEMO_ACCOUNT_EMAIL) log("WARN", "set DEMO_ACCOUNT_EMAIL on the server so this account's sign-in code is shown on screen");
} catch (err) {
  await q("rollback");
  log("ERROR", err.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
