#!/usr/bin/env node
/**
 * Grants platform-admin access (the /admin console) to an existing account.
 *   npm run admin:grant -- you@example.com
 * Creates the account if the email has never signed in, so the bootstrap admin
 * can sign in straight away. After that, admins add admins from /admin/users.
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
let userId = profile?.id;
if (!userId) {
  // The profile row is created by the auth.users trigger.
  const { data, error: createError } = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (createError) throw createError;
  userId = data.user.id;
  log("INFO", `created account for ${email}`);
}

const { error: insertError } = await admin
  .from("platform_admins")
  .upsert({ user_id: userId, note: "granted via scripts/grant-admin.mjs" }, { onConflict: "user_id" });
if (insertError) throw insertError;
log("INFO", `${email} is now a platform admin → /admin`);
