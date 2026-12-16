#!/usr/bin/env node
/**
 * Seeds ten Islamabad restaurants so the admin console and their dashboards
 * tell a believable story in a demo:
 *   npm run db:seed-islamabad
 *
 *   - names, areas, cuisines and public phone numbers of real Islamabad
 *     restaurants; everything else (guests, visits, plans, invoices) is
 *     made up. Owner accounts use @example.com addresses that can't receive mail.
 *   - most are live on Pro with 90 days of guests, visits and rewards and
 *     monthly paid invoices; one is past due, one is quiet, one hasn't gone
 *     live after a week and two registered this week (they show in Needs you)
 *
 * Idempotent: removes its own previous run first. Deterministic: seeded random.
 * Leaves Kahwa House (npm run db:seed-demo) alone.
 */
import { createClient } from "@supabase/supabase-js";
import pg from "pg";

const log = (level, msg) => console.log(`${new Date().toISOString().slice(11, 23)} ${level.padEnd(5)} [seed-islamabad] ${msg}`);

const env = process.env;
for (const key of ["SUPABASE_DB_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]) {
  if (!env[key]) {
    log("ERROR", `${key} is missing in .env`);
    process.exit(1);
  }
}

const DAY = 86_400_000;
const NOW = Date.now();
const PKT = 5 * 3600_000;
const PHONE_PREFIX = "+92300998"; // guest numbers for this seed only (demo guests use +92300999)

let seed = 20261216;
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
/** A time on a day offset during dinner-heavy opening hours (12:00–23:30 PKT), never in the future. */
const at = (daysAgo) => {
  const startOfDayPkt = Math.floor((NOW + PKT) / DAY) * DAY - PKT;
  const ts = startOfDayPkt - daysAgo * DAY + (12 + rand() * 11.5) * 3600_000;
  return ts > NOW ? NOW - between(5, 240) * 60_000 : ts;
};

const NAMES = [
  "Ayesha", "Bilal", "Hamza", "Fatima", "Usman", "Zainab", "Ali", "Maryam", "Hassan", "Sana", "Omar", "Hira", "Danish", "Iqra",
  "Saad", "Mahnoor", "Fahad", "Areeba", "Taimur", "Noor", "Raza", "Amna", "Shahzaib", "Laiba", "Junaid", "Kiran", "Zoya", "Faraz",
];

/**
 * story: live (Pro, busy) · past_due (Pro, last payment failed) · quiet (Pro, no visits for 12 days)
 *        not_live (registered 9 days ago, set up, never paid) · new_live (joined this week, live) · new_setup (joined yesterday, mid setup)
 */
const RESTAURANTS = [
  { name: "The Carnivore", slug: "the-carnivore", phone: "+923005326559", address: "Roomy Hotel, F-6 Markaz", color: "#9F1239", guests: 70, ageDays: 210, story: "live",
    reward: ["Free dessert", "Any dessert on the house"], visits: 5, minSpend: 500000,
    menu: [["Steaks", [["Ribeye 300g", 650000], ["Tenderloin 250g", 590000], ["T-bone 400g", 720000]]], ["Sides", [["Truffle fries", 120000], ["Creamed spinach", 95000]]]] },
  { name: "The Dome", slug: "the-dome", phone: "+923329636636", address: "View Point, Daman-e-Koh Road, E-7", color: "#1D4ED8", guests: 85, ageDays: 190, story: "live",
    reward: ["Free mint margarita jug", "One jug for the table"], visits: 4, minSpend: 300000,
    menu: [["Pakistani", [["Chicken karahi", 260000], ["Mutton handi", 320000]]], ["Continental", [["Grilled chicken", 220000], ["Beef stroganoff", 280000]]]] },
  { name: "Fuoco", slug: "fuoco", phone: "+923026333367", address: "1 Agha Khan Road, F-6 Markaz", color: "#C2410C", guests: 60, ageDays: 160, story: "live",
    reward: ["Free tiramisu", "Our house tiramisu"], visits: 5, minSpend: 400000,
    menu: [["Pizza", [["Margherita", 210000], ["Diavola", 260000]]], ["Pasta", [["Cacio e pepe", 240000], ["Lasagne", 270000]]]] },
  { name: "Wild Rice", slug: "wild-rice", phone: "+923005013084", address: "Islamabad Serena Hotel, G-5/1", color: "#047857", guests: 45, ageDays: 140, story: "past_due",
    reward: ["Free dim sum basket", "Chef's choice of dim sum"], visits: 5, minSpend: 600000,
    menu: [["Thai", [["Green curry", 290000], ["Pad thai", 260000]]], ["Chinese", [["Kung pao chicken", 270000], ["Dim sum basket", 180000]]]] },
  { name: "UMAMI – The Fifth Flavour", slug: "umami", phone: "+923202222071", address: "4th Floor, Pakland Tower 3, New Blue Area", color: "#111827", guests: 55, ageDays: 120, story: "live",
    reward: ["Free sushi platter", "Eight pieces, chef's selection"], visits: 6, minSpend: 450000,
    menu: [["Sushi", [["Salmon nigiri (2)", 150000], ["Dragon roll", 290000]]], ["Mains", [["Chicken katsu", 250000], ["Beef teriyaki", 310000]]]] },
  { name: "Royal Elephant", slug: "royal-elephant", phone: "+92512826121", address: "Islamabad Marriott Hotel, F-5", color: "#B45309", guests: 0, ageDays: 9, story: "not_live",
    reward: ["Free mango sticky rice", "Thai dessert on us"], visits: 5, minSpend: 500000,
    menu: [["Thai", [["Tom yum", 190000], ["Massaman curry", 310000]]]] },
  { name: "Kiku Japanese Restaurant", slug: "kiku", phone: "+9251111223344", address: "Islamabad Marriott Hotel, Aga Khan Road, F-5", color: "#BE123C", guests: 0, ageDays: 1, story: "new_setup",
    reward: ["Free miso soup", "With any main"], visits: 5, minSpend: 400000, menu: [] },
  { name: "Dawat", slug: "dawat", phone: "+9251111133133", address: "Islamabad Serena Hotel, G-5/1", color: "#7C2D12", guests: 75, ageDays: 175, story: "live",
    reward: ["Free kheer for two", "Traditional rice kheer"], visits: 5, minSpend: 400000,
    menu: [["Live cooking", [["Chicken tikka", 240000], ["Seekh kebab", 220000]]], ["Karahi", [["Mutton karahi (half)", 380000]]]] },
  { name: "Bistro Noir", slug: "bistro-noir", phone: "+923001888768", address: "Street 4, Gol Market, F-7/3", color: "#374151", guests: 35, ageDays: 100, story: "quiet",
    reward: ["Free crème brûlée", "Dessert for two"], visits: 4, minSpend: 450000,
    menu: [["French", [["Steak frites", 420000], ["Coq au vin", 380000]]], ["Dessert", [["Crème brûlée", 140000]]]] },
  { name: "Antler Restaurant", slug: "antler", phone: "+923325888855", address: "4th Floor, The Townhouse Hotel, F-7 Markaz", color: "#065F46", guests: 18, ageDays: 4, story: "new_live",
    reward: ["Free mocktail", "Any rooftop mocktail"], visits: 4, minSpend: 300000,
    menu: [["Rooftop grill", [["Smoked brisket", 390000], ["Grilled prawns", 420000]]], ["Drinks", [["Signature mocktail", 90000]]]] },
];

const SEED_MESSAGES = [
  { kind: "sales", name: "Hamza Qureshi", email: "hamza.q@example.com", phone: "+923001234567", restaurant: "Café in F-10 Markaz", topic: "Pricing", status: "open", hoursAgo: 5,
    message: "Assalam o alaikum. We have two branches in F-10 and I-8. Is Pro $199 per branch or for the whole restaurant? And can both branches share one loyalty card?" },
  { kind: "support", name: "Mahnoor Ali", email: "mahnoor.a@example.com", phone: null, restaurant: "Bakery, G-11", topic: "QR codes", status: "open", hoursAgo: 26,
    message: "Can we print the table QR codes on our own menu cards instead of the poster? Our designer needs the QR as a PNG or SVG." },
  { kind: "sales", name: "Usman Tariq", email: "usman.t@example.com", phone: "+923331112244", restaurant: "Burger joint, Blue Area", topic: "Demo", status: "resolved", hoursAgo: 52,
    message: "Saw you at the F-7 food street. Could someone show us how stamping works at a busy counter? Friday afternoon works for us." },
  { kind: "support", name: "Areeba Khan", email: "areeba.k@example.com", phone: "+923215556677", restaurant: "Dessert bar, E-11", topic: "Billing", status: "resolved", hoursAgo: 75,
    message: "We were charged on the 3rd but the dashboard still said Not live for a few minutes. It is fine now, just wanted to confirm the payment went through." },
  { kind: "sales", name: "Faraz Siddiqui", email: "faraz.s@example.com", phone: null, restaurant: "Chain of 4 cafés, Rawalpindi", topic: "Multi-branch", status: "resolved", hoursAgo: 120,
    message: "Do you support a single owner account across 4 cafés with separate reports per branch? We would also need staff accounts for each counter." },
];

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const ownerEmail = (slug) => `owner.${slug}@example.com`;

// Owner accounts (Supabase Auth), reused across runs.
const owners = {};
for (const r of RESTAURANTS) {
  const email = ownerEmail(r.slug);
  const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
  if (existing) owners[r.slug] = existing.id;
  else {
    const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: `${r.name} team` } });
    if (error) throw error;
    owners[r.slug] = data.user.id;
  }
}
log("INFO", `${RESTAURANTS.length} owner accounts ready`);

const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL });
await db.connect();
const q = (text, params) => db.query(text, params);

try {
  await q("begin");

  const ownerIds = Object.values(owners);
  await q(
    `delete from public.organizations where id in (
       select organization_id from public.organization_members where user_id = any($1::uuid[]) and role = 'owner')`,
    [ownerIds],
  );
  await q(`delete from public.diners where phone_e164 like $1`, [`${PHONE_PREFIX}%`]);
  await q(`delete from public.contact_messages where email = any($1::text[])`, [SEED_MESSAGES.map((m) => m.email)]);

  let guestNo = 0;
  const summary = [];

  for (const [ri, r] of RESTAURANTS.entries()) {
    const ownerId = owners[r.slug];
    const created = NOW - r.ageDays * DAY - between(1, 10) * 3600_000;
    const setUp = r.story !== "new_setup";
    const live = ["live", "past_due", "quiet", "new_live"].includes(r.story);

    // Owners "joined" when their restaurant registered, so the admin Users list reads naturally.
    await q(`update public.profiles set full_name = $2, phone = $3, created_at = $4 where id = $1`, [ownerId, `${r.name} team`, r.phone, new Date(created)]);
    await q(`update auth.users set created_at = $2 where id = $1`, [ownerId, new Date(created)]);

    const { rows: taken } = await q(`select 1 from public.organizations where slug = $1`, [r.slug]);
    const slug = taken.length ? `${r.slug}-isb` : r.slug;
    const { rows: [org] } = await q(
      `insert into public.organizations (name, slug, phone, city, brand_color, created_by, created_at, onboarding_completed_at, setup_status, setup_step)
       values ($1, $2, $3, 'Islamabad', $4, $5, $6, $7, $8, $9) returning id, slug`,
      [r.name, slug, r.phone, r.color, ownerId, new Date(created), setUp ? new Date(created + 2 * 3600_000) : null, setUp ? "completed" : "in_progress", setUp ? null : "menu"],
    );
    await q(`insert into public.organization_members (organization_id, user_id, role, created_at) values ($1, $2, 'owner', $3)`, [org.id, ownerId, new Date(created)]);

    const liveSince = created + (r.story === "new_live" ? 0.2 : between(1, 6)) * DAY;
    await q(
      `insert into public.subscriptions (organization_id, plan, status, current_period_end, created_at) values ($1, $2, $3, $4, $5)`,
      [org.id, live ? "pro" : "starter", r.story === "past_due" ? "past_due" : "active", live ? new Date(NOW + between(3, 27) * DAY) : null, new Date(created)],
    );

    const { rows: [branch] } = await q(
      `insert into public.branches (organization_id, name, address, city, province, created_at) values ($1, $2, $3, 'Islamabad', 'islamabad', $4) returning id, public_code`,
      [org.id, r.name, r.address, new Date(created)],
    );
    // Live restaurants have 12 tables, each with its own QR (Tables & QR page).
    if (live) {
      await q(
        `insert into public.restaurant_tables (organization_id, branch_id, label, seats)
         select $1, $2, g::text, case when g % 3 = 0 then 6 else 4 end from generate_series(1, 12) g`,
        [org.id, branch.id],
      );
    }
    const { rows: [program] } = await q(
      `insert into public.loyalty_programs (organization_id, version, visits_required, window_days, min_spend_minor, reward_title, reward_description, reward_validity_days, created_by, created_at)
       values ($1, 1, $2, 90, $3, $4, $5, 30, $6, $7) returning id`,
      [org.id, r.visits, r.minSpend, r.reward[0], r.reward[1], ownerId, new Date(created)],
    );

    for (const [ci, [cat, items]] of r.menu.entries()) {
      const { rows: [c] } = await q(`insert into public.menu_categories (organization_id, name, sort_order) values ($1, $2, $3) returning id`, [org.id, cat, ci]);
      for (const [ii, [item, price]] of items.entries()) {
        await q(`insert into public.menu_items (organization_id, category_id, name, price_minor, sort_order, is_featured) values ($1, $2, $3, $4, $5, $6)`, [
          org.id, c.id, item, price, ii, ci === 0 && ii === 0,
        ]);
      }
    }

    // Guests and visits, applying the loyalty rules in time order (same rules as record_visit).
    const liveDays = Math.max(0, Math.floor((NOW - liveSince) / DAY));
    const recentCutoff = r.story === "quiet" ? 12 : 0; // quiet: nothing in the last 12 days
    let visitsTotal = 0;
    let rewardsTotal = 0;

    for (let g = 0; g < r.guests; g++) {
      guestNo++;
      const phone = `${PHONE_PREFIX}${String(ri * 1000 + g).padStart(4, "0")}`;
      const span = Math.min(liveDays, 90);
      let days = [];
      const kind = rand();
      if (span > 0) {
        if (kind < 0.3) for (let d = between(Math.floor(span * 0.6), span); d >= recentCutoff; d -= between(4, 9)) days.push(d);
        else if (kind < 0.55) for (let d = between(Math.floor(span * 0.4), span); d >= recentCutoff; d -= between(10, 20)) days.push(d);
        else if (kind < 0.72) for (let d = span; d >= Math.max(recentCutoff, 35); d -= between(6, 14)) days.push(d);
        else if (kind < 0.93) days = [between(recentCutoff, span)];
      }
      days = [...new Set(days.filter((d) => d >= recentCutoff && d <= span))].sort((a, b) => b - a);

      const joinedAt = days.length ? at(days[0]) - between(1, 20) * 60_000 : liveSince + rand() * Math.max(1, NOW - liveSince);
      const name = rand() < 0.5 ? `${pick(NAMES)} ${String.fromCharCode(65 + between(0, 25))}.` : null;
      const optIn = rand() < 0.6;

      const { rows: [diner] } = await q(`insert into public.diners (phone_e164, created_at) values ($1, $2) returning id`, [phone, new Date(joinedAt)]);
      const { rows: [customer] } = await q(
        `insert into public.customers (organization_id, diner_id, phone_e164, display_name, marketing_opt_in, marketing_opt_in_at, first_branch_id, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
        [org.id, diner.id, phone, name, optIn, optIn ? new Date(joinedAt) : null, branch.id, new Date(joinedAt)],
      );

      const open = [];
      const countedDates = new Set();
      const pending = [];
      let total = 0, counted = 0, spend = 0, last = null;
      for (const d of days) {
        const ts = Math.max(at(d), joinedAt + 60_000);
        const bill = (rand() < 0.1 ? between(Math.floor(r.minSpend / 200), Math.floor(r.minSpend / 100) - 1) : between(Math.ceil(r.minSpend / 100), Math.ceil(r.minSpend / 100) * 3)) * 100;
        const date = businessDate(ts);
        const result = bill < r.minSpend ? "below_minimum_spend" : countedDates.has(date) ? "daily_limit_reached" : "counted";

        const ready = pending.find((p) => ts - p.unlockedAt < 30 * DAY);
        if (ready && rand() < 0.75) {
          await q(`update public.rewards set status = 'redeemed', redeemed_at = $2, redeemed_by = $3, redeemed_branch_id = $4 where id = $1`, [ready.id, new Date(ts), ownerId, branch.id]);
          pending.splice(pending.indexOf(ready), 1);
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
          while (open.length && ts - open[0].at > 90 * DAY) open.shift();
          open.push({ id: visit.id, at: ts });
          if (open.length >= r.visits) {
            const used = open.splice(0, r.visits);
            const { rows: [reward] } = await q(
              `insert into public.rewards (organization_id, customer_id, program_id, title, unlocked_at, expires_at, created_at) values ($1, $2, $3, $4, $5, $6, $5) returning id`,
              [org.id, customer.id, program.id, r.reward[0], new Date(ts), new Date(ts + 30 * DAY)],
            );
            await q(`update public.visits set reward_id = $1 where id = any($2::uuid[])`, [reward.id, used.map((u) => u.id)]);
            pending.push({ id: reward.id, unlockedAt: ts });
            rewardsTotal++;
          }
        }
      }
      await q(`update public.rewards set status = 'expired' where customer_id = $1 and status = 'available' and expires_at < now()`, [customer.id]);
      await q(`update public.customers set total_visits = $2, counted_visits = $3, total_spend_minor = $4, last_visit_at = $5 where id = $1`, [
        customer.id, total, counted, spend, last ? new Date(last) : null,
      ]);
    }

    // Monthly Pro invoices since going live ($199). The past-due restaurant's latest one is unpaid.
    if (live) {
      let n = 0;
      for (let start = liveSince; start <= NOW; start += 30 * DAY) {
        n++;
        const lastOne = start + 30 * DAY > NOW;
        const unpaid = r.story === "past_due" && lastOne;
        await q(
          `insert into public.invoices (id, organization_id, number, status, amount_due_minor, amount_paid_minor, currency, period_start, period_end, paid_at, created_at)
           values ($1, $2, $3, $4, 19900, $5, 'usd', $6, $7, $8, $6)`,
          [`in_seed_${r.slug}_${n}`, org.id, `SEED-${String(ri + 1).padStart(2, "0")}${String(n).padStart(3, "0")}`, unpaid ? "open" : "paid", unpaid ? 0 : 19900,
           new Date(start), new Date(start + 30 * DAY), unpaid ? null : new Date(start + 3600_000)],
        );
      }
    }

    summary.push(`${r.name} (${r.story}): ${r.guests} guests, ${visitsTotal} visits, ${rewardsTotal} rewards → /admin/restaurants/${org.id}`);
  }

  // Website and in-app enquiries (fictional senders): some open for Needs you, some already answered.
  for (const m of SEED_MESSAGES) {
    await q(
      `insert into public.contact_messages (kind, name, email, phone, restaurant, topic, message, status, created_at, resolved_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, now() - make_interval(hours => $9), case when $8 = 'resolved' then now() - make_interval(hours => $9 - 3) end)`,
      [m.kind, m.name, m.email, m.phone, m.restaurant, m.topic, m.message, m.status, m.hoursAgo],
    );
  }

  await q("commit");
  for (const line of summary) log("INFO", line);
  log("INFO", `done: ${RESTAURANTS.length} restaurants, ${guestNo} guests`);
} catch (err) {
  await q("rollback");
  log("ERROR", err.message);
  process.exitCode = 1;
} finally {
  await db.end();
}
