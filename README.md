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
bun run db:migrate                   # apply migrations (after `bun run db:generate`)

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
| `dev` / `build` / `start` | Next.js |
| `lint` / `format` | Biome check / format |
| `typecheck` | `tsc --noEmit` |
| `test` | Unit tests with `bun test` |
| `e2e` | Playwright |
| `services:up` / `services:down` | Local Postgres + RustFS |
| `db:generate` / `db:migrate` / `db:push` / `db:studio` | Drizzle Kit |
| `storage:setup` | Create the bucket on RustFS (idempotent) |

## Layout

```
src/app/            routes (App Router), globals.css (Neo Brutalism tokens), manifest.ts
src/components/ui/  shadcn components, restyled (PRD §15.6)
src/lib/            shared helpers (weight.ts: integer dekagrams, id-ID format)
src/server/         server-only: env.ts, db/ (Drizzle), storage/s3.ts (RustFS)
scripts/            storage-setup.ts
docs/               PRD
```

## Conventions

- UI copy and routes in Bahasa Indonesia; code in English.
- Weights are integer dekagrams (`*_dag`); never use floats for kg (PRD §7.1).
- Anything under `src/server/` imports `server-only`; secrets never reach the client.
- Use design tokens (`bg-primary`, `shadow-brutal`, `border-ink`…) — no ad-hoc colors or shadows.
