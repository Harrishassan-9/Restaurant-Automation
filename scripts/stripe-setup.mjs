#!/usr/bin/env node
/**
 * Creates (or reuses) the Stripe catalogue for the paid plan and stores the
 * price id in public.plans. Safe to re-run: the price is found by lookup_key.
 *
 *   npm run stripe:setup
 */
import Stripe from "stripe";
import pg from "pg";

const LOOKUP_KEY = "pro_monthly_usd";
const PLAN_TIER = "pro";
const AMOUNT_CENTS = 19900;

const log = (level, msg, ctx) =>
  console.log(`${new Date().toISOString().slice(11, 23)} ${level.padEnd(5)} [stripe:setup] ${msg}`, ctx ?? "");

const { STRIPE_SECRET_KEY, SUPABASE_DB_URL } = process.env;
if (!STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
  log("ERROR", "STRIPE_SECRET_KEY must be a test-mode key (sk_test_…)");
  process.exit(1);
}
if (!SUPABASE_DB_URL) {
  log("ERROR", "SUPABASE_DB_URL is missing");
  process.exit(1);
}

const stripe = new Stripe(STRIPE_SECRET_KEY);

const existing = await stripe.prices.list({ lookup_keys: [LOOKUP_KEY], expand: ["data.product"] });
let price = existing.data[0];

if (price) {
  log("INFO", "price already exists, reusing", { price: price.id, product: price.product.id });
} else {
  const product = await stripe.products.create({
    name: "Regulars Pro",
    description:
      "Unlimited loyalty members, WhatsApp reward automations, win-back campaigns, customer export, analytics and every branch.",
    metadata: { plan_tier: PLAN_TIER },
  });
  price = await stripe.prices.create({
    product: product.id,
    currency: "usd",
    unit_amount: AMOUNT_CENTS,
    recurring: { interval: "month" },
    lookup_key: LOOKUP_KEY,
    nickname: "Pro — monthly, per restaurant",
    metadata: { plan_tier: PLAN_TIER },
  });
  await stripe.products.update(product.id, { default_price: price.id });
  log("INFO", "created product and price", { product: product.id, price: price.id });
}

const db = new pg.Client({ connectionString: SUPABASE_DB_URL });
await db.connect();
const res = await db.query("update public.plans set stripe_price_id = $1 where tier = $2", [price.id, PLAN_TIER]);
await db.end();
log("INFO", `plans.${PLAN_TIER}.stripe_price_id set`, { rows: res.rowCount, price: price.id });
