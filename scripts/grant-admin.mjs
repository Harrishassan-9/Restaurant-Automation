#!/usr/bin/env node
/**
 * Grants platform-admin access (the /admin console) to an existing account.
 *   npm run admin:grant -- you@example.com
 * The person must have signed in or registered at least once.
 */
import { createClient } from "@supabase/supabase-js";

const email = process.argv[2]?.trim().toLowerCase();
const log = (level, msg) => console.log(`${new Date().toISOString().slice(11, 23)} ${level.padEnd(5)} [admin:grant] ${msg}`);

if (!email) {
  log("ERROR", "usage: npm run admin:grant -- you@example.com");
  process.exit(1);
}

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

const { data: profile, error } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
if (error) throw error;
if (!profile) {
  log("ERROR", `no account for ${email}. Register or sign in once first.`);
  process.exit(1);
}

const { error: insertError } = await admin
  .from("platform_admins")
  .upsert({ user_id: profile.id, note: "granted via scripts/grant-admin.mjs" }, { onConflict: "user_id" });
if (insertError) throw insertError;
log("INFO", `${email} is now a platform admin → /admin`);
