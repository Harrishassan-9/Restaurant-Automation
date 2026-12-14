#!/usr/bin/env node
/**
 * Database helper. Reads SUPABASE_DB_URL from .env (via `node --env-file`).
 *
 *   npm run db:push   apply pending migrations in supabase/migrations
 *   npm run db:types  regenerate src/types/database.ts from the live schema
 *   npm run db:lint   run the Supabase schema linter
 *   npm run db:test   run every supabase/tests/*.sql inside a rolled-back transaction
 */
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";

const log = (level, msg) => console.log(`${new Date().toISOString().slice(11, 23)} ${level.padEnd(5)} [db] ${msg}`);

const dbUrl = process.env.SUPABASE_DB_URL;
if (!dbUrl) {
  log("ERROR", "SUPABASE_DB_URL is missing. Add the Session pooler URI to .env");
  process.exit(1);
}

function supabase(args, { capture = false } = {}) {
  const res = spawnSync("npx", ["supabase", ...args, "--db-url", dbUrl], {
    shell: true,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "inherit"] : "inherit",
  });
  if (res.status !== 0) {
    log("ERROR", `supabase ${args.join(" ")} failed (exit ${res.status})`);
    process.exit(res.status ?? 1);
  }
  return res.stdout;
}

async function runTests() {
  const dir = path.resolve("supabase/tests");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  const client = new pg.Client({ connectionString: dbUrl });
  client.on("notice", (n) => log("TEST", n.message));
  await client.connect();
  let failed = 0;
  for (const file of files) {
    log("INFO", `▶ ${file}`);
    try {
      await client.query("begin");
      await client.query(readFileSync(path.join(dir, file), "utf8"));
      log("INFO", `✔ ${file}`);
    } catch (err) {
      failed++;
      log("ERROR", `✖ ${file}: ${err.message}${err.hint ? ` (hint: ${err.hint})` : ""}`);
    } finally {
      await client.query("rollback");
    }
  }
  await client.end();
  if (failed) process.exit(1);
}

const command = process.argv[2];
switch (command) {
  case "push":
    supabase(["db", "push", "--yes"]);
    break;
  case "types": {
    const out = supabase(["gen", "types", "typescript", "--schema", "public"], { capture: true });
    writeFileSync("src/types/database.ts", out.trimStart(), "utf8");
    log("INFO", "wrote src/types/database.ts");
    break;
  }
  case "lint":
    supabase(["db", "lint", "--level", "warning"]);
    break;
  case "test":
    await runTests();
    break;
  default:
    log("ERROR", `unknown command "${command}". Use push | types | lint | test`);
    process.exit(1);
}
