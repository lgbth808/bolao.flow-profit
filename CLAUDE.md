# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Betting-pool ("bolão") web app for World Cup 2026 games of the Brazilian national team, run for family/friend groups. Next.js 14 (App Router) + TypeScript + Tailwind + Prisma. Production runs on Vercel with Supabase PostgreSQL; local dev uses SQLite. External integrations: API-Football (live scores) and Evolution API (WhatsApp notifications).

All UI copy, API error messages, and most docs are in Brazilian Portuguese (pt-BR). Keep user-facing strings in pt-BR; code identifiers are English mixed with domain terms (`valorBolao`, `valorPago`).

## Commands

```bash
npm run dev                            # dev server (SQLite via DATABASE_URL="file:./dev.db")
npm run lint                           # next lint
npm run typecheck                      # tsc --noEmit
npm run build                          # prisma generate (SQLite schema) + next build
npm run build:postgres                 # PRODUCTION build — what Vercel runs
npm run prisma:generate                # generate client from SQLite schema
npm run prisma:generate:postgres       # generate client from Postgres schema
npm run prisma:migrate                 # migrate dev against SQLite schema
npm run prisma:migrate:dev:postgres    # migrate dev against Postgres schema
npm run prisma:migrate:deploy:postgres # deploy migrations to Postgres (production)
npm run db:seed                        # DESTRUCTIVE: wipes and recreates all data (prisma/seed.cjs)
```

There is no test framework. Validation before pushing = `npm run lint`, `npm run typecheck`, and both builds (`npm run build` and `npm run build:postgres`).

## Dual Prisma schema — critical convention

There are two schemas that must be kept in sync **manually**:

- `prisma/schema.prisma` — SQLite, local development, with its own `prisma/migrations/`
- `prisma-postgres/schema.prisma` — PostgreSQL, **production source of truth**, with its own `prisma-postgres/migrations/`

They are identical except for the datasource provider and Postgres-only native type annotations (`@db.Timestamptz(6)` on DateTimes, `@db.Decimal(10, 2)` on Decimals). Any model change must be applied to **both** files and get a migration in each directory. Production must never generate the client from the SQLite schema — the correct production build is `npm run build:postgres` (Vercel build command).

## Architecture

### Request flow

Pages are server components with `export const dynamic = "force-dynamic"`; they fetch via `lib/pool-data.ts` (`getPublicPoolData` / `getAdminPoolData`) and hand everything to large client components in `components/` (`admin-panel.tsx` and `public-pool.tsx` hold nearly all UI logic — thousands of lines each). API routes live under `app/api/`.

- `/` → player login (`components/player-entry.tsx`)
- `/apostas` → player betting area (`components/public-pool.tsx`)
- `/admin` + `/admin/login` → admin panel (`components/admin-panel.tsx`)
- `/tutorial` → static tutorial book
- `app/api/players/*`, `app/api/predictions*`, `app/api/public` → player-facing routes
- `app/api/admin/*` → admin routes

### Multi-tenant by hostname

`lib/pool-host.ts` maps the request `Host`/`x-forwarded-host` header to a pool configuration: `bolao.flow-profit.com` (and localhost) → "Família Silva e agregados" pool branded "Bet Barão by d. Rosa"; `bolaoamigos.flow-profit.com` → "Amigos SóDoido" pool with `strictPoolMatch`. `lib/pool-scope.ts` then resolves the actual database `Pool` row. Matching is by **pool name against hard-coded aliases**, not by ID — renaming a pool in the database breaks host resolution. WhatsApp links, metadata, and branding all derive from this resolution. New tenants require a new entry in `pool-host.ts` (see `scripts/create_amigos_sodoido_pool.sql` for the manual pool INSERT pattern).

### Auth (three layers, enforced in `middleware.ts`)

- **Admin**: single shared password (`ADMIN_PASSWORD`); session is a static SHA-256 token derived from password + `ADMIN_SESSION_SECRET`, stored in the `bolao_admin_session` cookie (`lib/admin-auth.ts`). Middleware guards `/admin/*` and `/api/admin/*`.
- **Cron**: `POST /api/admin/scores/sync` alternatively accepts `Authorization: Bearer <CRON_SECRET>` for external score-sync automation.
- **Player**: WhatsApp number + 4-digit PIN hashed with `PLAYER_PIN_SECRET` (`lib/player-pin.ts`). A player row with empty `pinHash` adopts the PIN on next login (`/api/players/identify`). Players are unique per `(poolId, whatsapp)`.

Note `lib/admin-auth.ts` uses Web Crypto (runs in middleware/edge) while `lib/player-pin.ts` uses `node:crypto`.

### Domain model and money rules

`Pool` → `Player`, `Game`, `Event`; `Prediction` joins Player×Game (multiple predictions per player per game are allowed). Games are always Brazil vs. `opponent` — the schema hard-codes `brazilScore`/`opponentScore`. `AppSetting` is a key-value table holding runtime service config.

- **Prediction lock**: `lib/pool-rules.ts` — predictions lock 10 minutes before kickoff (`PREDICTION_LOCK_MINUTES`) or when game status leaves `ABERTO`. Enforce on the backend for every create/update/delete.
- **Prize snapshot**: `lib/prize.ts` — prize pool = `valorBolao` × count of **paid** predictions (`paidAt` set); winners are paid exact-score predictions deduplicated by WhatsApp number (same number hitting twice counts one share). On finalization the result is frozen into the `finalized*` columns on `Game`; display code must read the snapshot, not recompute.
- **Audit**: every prediction create/update/delete records a `PredictionAudit` row via `lib/prediction-audit.ts`.
- Game statuses: `ABERTO` / `ENCERRADO` / `FINALIZADO`. Pool statuses: `ABERTO` / `FECHADO` (temporarily closed) / `ARQUIVADA` (gone) — player routes must check these and return 403/404 respectively.

### Score sync (API-Football)

`lib/score-sync.ts` calls `v3.football.api-sports.io` with the key stored in `AppSetting` (managed in the admin UI, **not** an env var). Sync runs opportunistically — `getPublicPoolData` triggers `syncDueGameScores()` on page/API access — plus via the cron endpoint. Per-game throttle is 5 minutes; only games with an `apiFootballFixtureId` sync. Final statuses (`FT`/`AET`/`PEN`) trigger finalization: status → `ENCERRADO`, prize snapshot, and WhatsApp winner messages. Never query API-Football unfiltered — always search by league/team/fixture IDs (free-tier quota).

### WhatsApp (Evolution API)

`lib/whatsapp.ts` sends via `POST {baseUrl}/message/sendText/{instance}`; config and per-event notification rules live in `AppSetting` (admin UI → WhatsApp tab). Rule: **database writes come first; WhatsApp sends are best-effort** — send helpers never throw; they return `{sent, skipped, warning}` and API routes pass the first `warning` back as `whatsappWarning` in an otherwise successful response. A failed send must never fail or roll back the main operation.

### API route pattern

Follow the existing shape when adding routes: `export const dynamic = "force-dynamic"`; parse body with a zod schema over `readJson(request)`; respond with `ok(data)` / `fail("mensagem em português", status)` from `lib/api.ts`; define narrow Prisma `select` constants instead of fetching whole rows; resolve tenant scope with `getPoolScopeFromHeaders(request.headers)` on player-facing routes.

### Other load-bearing details

- `lib/prisma.ts` singleton appends `connection_limit=1&pool_timeout=20` to Postgres URLs (Supabase pooler + Vercel serverless constraint) — don't bypass it with ad-hoc PrismaClient instances.
- All dates display in `America/Sao_Paulo` via `lib/datetime.ts`; datetime-local inputs are parsed as Brasília time.
- Money is Prisma `Decimal`; format with `formatBRL` (`lib/money.ts`), normalize input with `normalizeCurrencyInput`.
- WhatsApp numbers are stored as normalized digits (default country BR/+55) via `lib/phone.ts`; public views mask them (`maskBrazilianWhatsapp`).
- Path alias: `@/*` → repo root.

## Environment

`.env.example` lists the required vars: `DATABASE_URL`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`, `PLAYER_PIN_SECRET`, `CRON_SECRET`. API-Football key and Evolution API config are stored in the database (`AppSetting`) through the admin UI, not in env.

## Docs

`docs/` is the operational knowledge base (architecture, runbook, deploy, troubleshooting, decisions, changelog — mostly pt-BR). `docs/DECISIONS.md` records accepted technical decisions; `docs/CHANGELOG.md` and `BOLAO_FLOW_PROFIT_RUNBOOK.md` are "living documents" meant to be updated when architecture or operations change. `DEPLOY.md` at the root is the step-by-step Vercel/Supabase/DNS publishing guide.

## Deploy

Push to `main` → automatic Vercel deploy (build command `npm run build:postgres`). Domains are managed at WordPress.com DNS pointing CNAMEs to Vercel. Migrations are applied manually with `DATABASE_URL=... npm run prisma:migrate:deploy:postgres`.
