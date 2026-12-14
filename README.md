# Regulars

**Turn first-time diners into regulars.** Digital stamp cards on a QR code, automatic reminders, and a dashboard that shows who keeps coming back, for restaurants and cafés in Pakistan.

- Plan and architecture: [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Stack: Next.js 16 · TypeScript · Tailwind v4 · Supabase (Postgres, Auth, RLS) · Stripe (test mode)

## Getting started

Requires Node 22+.

```bash
npm install
cp .env.example .env     # fill in Supabase + Stripe test keys
npm run dev              # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:push` | Apply new migrations in `supabase/migrations` |
| `npm run db:test` | Run `supabase/tests/*.sql` against the database inside a rolled-back transaction |
| `npm run db:types` | Regenerate `src/types/database.ts` from the live schema |
| `npm run db:lint` | Supabase schema linter |
| `npm run stripe:setup` | Create or reuse the Stripe product and store its price id in `plans` |

`db:*` and `stripe:*` read `.env` and need `SUPABASE_DB_URL` (Supabase → Connect → **Session pooler**).

## Project layout

```
src/
  app/                 routes (App Router)
  lib/
    logger.ts          structured logging (pretty in dev, JSON in prod, redaction)
    env.ts             validated public env
    env.server.ts      validated server secrets (server-only)
    supabase/          user (server), browser, admin (service role), proxy clients
  proxy.ts             session refresh, route guards, request ids
  types/database.ts    generated from Supabase
supabase/
  migrations/          schema, RLS, RPCs (never edit an applied file)
  tests/               SQL smoke tests
scripts/               db + stripe helpers
docs/ROADMAP.md        product scope, architecture, milestones
```
