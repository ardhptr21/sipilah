# SiPilah 3R

Waste-flow recording and monitoring PWA for a pilot TPS 3R in Kota Semarang (Smart City final project, Kelompok 26).
Product requirements: [docs/PRD.md](docs/PRD.md).

**Stack:** Bun · Next.js 16 (App Router) · Tailwind CSS v4 · shadcn/ui (Radix) · Drizzle + PostgreSQL · RustFS (S3) · Neo Brutalism UI.

## Prerequisites

- [Bun](https://bun.sh) 1.4+
- Docker with Compose v2 (only for the local Postgres + RustFS)

## First-time setup

```bash
bun install
cp .env.example .env                 # defaults match compose.dev.yml

bun run services:up                  # = docker compose -f compose.dev.yml up -d
bun run storage:setup                # creates the RustFS bucket + enables versioning
bun run db:migrate                   # apply migrations in drizzle/
bun run db:seed                      # pilot facility + first admin (password printed once)
                                     # add --demo for petugas/PJ/DLH demo accounts

bun run dev                          # http://localhost:3000
```

| Service | URL | Login |
|---|---|---|
| App | http://localhost:3000 | — |
| PostgreSQL | `localhost:5432` (db/user/pass `sipilah`) | from `.env` |
| RustFS S3 API | http://localhost:9000 | `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` |
| RustFS console | http://localhost:9001 | `RUSTFS_ROOT_ACCESS_KEY` / `RUSTFS_ROOT_SECRET_KEY` |

Stop with `bun run services:down` (data stays in Docker volumes). `docker compose -f compose.dev.yml down -v` deletes all dev data.

## Scripts

| Script | What it does |
|---|---|
| `dev` / `start` | Next.js (the service worker is not registered in dev) |
| `build` | `next build` + `serwist build` → `public/sw.js` |
| `build:sw` | Rebuild only the service worker |
| `lint` / `format` | Biome check / format |
| `typecheck` | App + service worker (`tsconfig.sw.json`) |
| `test` | Unit tests with `bun test` |
| `e2e` | Playwright against a running prod build on :3123 (see below) |
| `services:up` / `services:down` | Local Postgres + RustFS |
| `db:generate` / `db:migrate` / `db:push` / `db:studio` | Drizzle Kit |
| `storage:setup` | Create the bucket on RustFS (idempotent) |
| `db:seed` | Pilot facility + first admin (`--demo` adds demo accounts) |

## Layout

```
src/app/            routes (App Router), globals.css (Neo Brutalism tokens), manifest.ts
src/components/ui/  shadcn components, restyled (PRD §15.6)
src/lib/            shared helpers (weight.ts: integer dekagrams, id-ID format)
src/offline/        device storage (Dexie) + sync engine
src/sw.ts           service worker source
src/server/         server-only: env.ts, auth/, db/ (Drizzle), storage/s3.ts (RustFS), sync/ (push/pull)
tests/e2e/          Playwright
scripts/            storage-setup.ts
docs/               PRD
```

## Authentication

- Better Auth with **username + password**, no public sign-up; admins create accounts at `/app/admin/pengguna`.
- Global role on `user.role` (`admin` = tim teknis); facility roles (`petugas`, `penanggung_jawab`, `pemantau_dlh`) in `membership`.
- `src/proxy.ts` only redirects cookie-less requests to `/masuk`. **Authorization lives in `src/server/auth/session.ts`:**
  `requireUser()`, `requireRole(roles, facilityId?)`, `requireAdmin()` for pages/actions; `authorizeRequest(req, rule)` for route handlers (401/403).
- Sessions last 30 days (offline PWA shifts). Sign-in is rate-limited to 5/min.
- `GET /api/sesi` returns the current user + memberships for the PWA.

## Offline & sync (PRD FK10, §12)

- **Service worker:** `src/sw.ts`, built by Serwist in configurator mode (Turbopack-compatible) after `next build`. Production only.
- **Device storage:** Dexie database `sipilah` (`src/offline/db.ts`): `outbox`, `records`, `ref` (master data), `meta`.
- **Every write goes to the outbox first**, then `src/offline/sync-engine.ts` pushes it to `POST /api/sync/push`.
  Op IDs are UUIDv7 and the server keeps a `sync_op` ledger, so retries never duplicate a record.
- Status is always visible in the header pill; details and retries live in `/app/antrean`.
- **Proof photos** (`src/offline/photos.ts`): compressed on the device, kept in the Dexie `attachments` store, and uploaded by the sync engine through `POST /api/lampiran` once the parent record is accepted. Browsers never reach RustFS; `GET /api/lampiran/[id]` streams photos after a permission check.
- **Adding a new offline record type:**
  1. Add its name to `SYNC_ENTITIES` and `ENTITY_LABEL` in `src/lib/sync-protocol.ts`.
  2. Put a shared Zod payload schema in `src/lib/` (it must include `id` and `facilityId`).
  3. Write a handler with `defineEntity()` in `src/server/sync/entities/`, then register it in `index.ts`. TypeScript fails until the handler is registered.
  4. Include the table in `recentRecords()` in `src/server/sync/pull.ts`.
  5. On the device, save it with `enqueueRecord(userId, entity, payload, summary)`.

## E2E tests

```bash
bun run build
BETTER_AUTH_URL=http://localhost:3123 bun run start -p 3123   # separate terminal
bun run e2e                     # uses installed Edge; PW_CHANNEL=chrome to switch
```

The suite signs in once as `petugas.demo` and writes synthetic intakes to the configured database.

## Conventions

- UI copy and routes in Bahasa Indonesia; code in English.
- Weights are integer dekagrams (`*_dag`); never use floats for kg (PRD §7.1).
- Anything under `src/server/` imports `server-only`; secrets never reach the client.
- Use design tokens (`bg-primary`, `shadow-brutal`, `border-ink`…) — no ad-hoc colors or shadows.
