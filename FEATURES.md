# SiPilah 3R — Feature Tracker

Status of every feature in [docs/PRD.md](docs/PRD.md). Tick items as they land; link the PR next to big ones.

**Legend:** `[x]` done · `[ ]` to do · 🟡 = partially done (see notes)
**Last updated:** 30 Nov 2026 (M01 capture: batches, distribution, confirmation, stock count, loss, proof photos)

## Progress at a glance

| Area | PRD | Status |
|---|---|---|
| Project foundations | §11, §19 | ✅ Done |
| Design system (Neo Brutalism) | §15 | 🟡 Base + capture components done; dashboard components to do |
| Authentication & roles | FK01 | 🟡 Done except facility switcher + 20-scenario suite |
| User administration & master data | FK12 | 🟡 Users, categories, containers, areas, products, processes, partners done; facilities/schedule to do |
| PWA & offline sync | FK10, §12 | ✅ Service worker, outbox, idempotent sync, Antrean (icons pending) |
| Intake / penerimaan | FK02 | ✅ Done, works offline, e2e tested |
| Processing batches | FK03 | ✅ Start + finish offline, open-batch list, live "belum tercatat" check |
| Distribution / penyaluran | FK04 | 🟡 Offline form, sync, confirmation, proof photo done; cancel to do (FK09) |
| Residue to TPA | FK05 | ✅ Offline form, sync, confirmation, proof photo |
| Stock count & mass balance | FK06 | 🟡 Stock count + loss capture done; balance calculation/page to do |
| Operational issues / kendala | FK07 | ⬜ To do |
| Dashboard & reports | FK08 | ⬜ To do (placeholder page only) |
| Validation, corrections, audit | FK09 | ⬜ To do |
| Attachments (RustFS) | §11.4 | 🟡 Proof upload/download done end to end; production hardening + issue photos to do |
| Public pages for warga | FK11 | 🟡 Landing done, pages to do |
| Quality, ops & gates | NFK01–10, M01–M08 | 🟡 CI + first e2e (M05 slice); load/usability/backup to do |

---

## Project foundations (§11, §19)

- [x] Next.js 16 App Router + Bun + TypeScript + Biome
- [x] Tailwind CSS v4 + shadcn/ui (Radix) with 22 components
- [x] Server env validation with Zod (`src/server/env.ts`)
- [x] Drizzle ORM + PostgreSQL client, migrations in `drizzle/`
- [x] RustFS S3 client (`src/server/storage/s3.ts`) + `storage:setup` (bucket + versioning)
- [x] `compose.dev.yml` (Postgres 17 + RustFS 1.0.7) and `.env.example`
- [x] Weight helpers: integer dekagrams, `12,5` parsing, `1.234,56` formatting + tests (`src/lib/weight.ts`)
- [x] Shared dev server (10.28.78.116) migrated and seeded
- [x] CI on GitHub Actions: Biome, typecheck (app + SW), `bun test`, build (`.github/workflows/ci.yml`)
- [x] Playwright config (installed Edge/Chrome, one sign-in per run) + offline intake e2e
- [ ] E2E for login, role redirects and logout
- [ ] Production deployment (Vercel + Neon, or single server with Docker) — PRD §11.3, Q4
- [ ] `docs/ops/rustfs.md`: production RustFS setup, users/policies, restore steps

## Design system — Neo Brutalism (§15)

- [x] Tokens in `globals.css`: ink/paper palette, category + issue-status colours, hard shadows, radius
- [x] Fonts: Space Grotesk / DM Sans / Space Mono (self-hosted via `next/font`)
- [x] Restyled Button, Card, Input, Badge, Skeleton
- [x] Page-shaped skeleton loaders for every Suspense fallback (`src/components/skeletons.tsx`)
- [x] 403 page, landing page
- [ ] Restyle remaining shadcn components: Select, Dialog, Drawer, Sheet, Tabs, Table, Toast, Dropdown
- [x] `WeightInput` (decimal keypad, `,`/`.`, kg suffix, big net display)
- [x] `CategoryPicker` (colour tiles ≥ 64 px), `MethodToggle` — native radios, keyboard accessible
- [x] `SyncStatusPill` (online/offline, queue count, last sync, needs-review) in the app header
- [x] Offline fallback page `/~offline`
- [ ] `MassBalanceCard`, `DataQualityBar`, `StatusTimeline`
- [ ] Desktop sidebar navigation for PJ/DLH
- [ ] `/app/gaya` style-guide page (dev only)
- [ ] PWA icons 192 / 512 / maskable in `public/icons/` (**drawn by the team**)

## FK01 — Authentication & role-based access

- [x] Better Auth, username + password, **no public sign-up**
- [x] Global `admin` role + per-facility roles in `membership` (petugas, penanggung jawab, pemantau DLH)
- [x] Data Access Layer: `requireUser`, `requireRole(roles, facilityId?)`, `requireAdmin`, `authorizeRequest` (401/403)
- [x] `proxy.ts` optimistic redirect to `/masuk?next=…` (safe-path check, no open redirect)
- [x] `/masuk` login page (offline notice, rate-limit + banned messages)
- [x] Role-based landing via `/app` → `/app/catat` · `/app/ringkasan` · `/app/admin/pengguna` · `/app/tanpa-akses`
- [x] Logout from user menu; hard navigation on login/logout (no stale client state)
- [x] `/app/pengaturan`: account info + change password (signs out other devices)
- [x] 30-day sessions, sign-in rate limit (5/min), banned users blocked
- [x] `GET /api/sesi`: current user + memberships for the PWA
- [x] Auth integration tests on PGlite (10 tests) + role helper tests
- [x] Re-check session + membership on every sync push; revoked users' ops → `perlu diperiksa`
- [x] Block logout while the user has unsent offline ops; clear local data + page cache on logout
- [ ] Facility switcher for users with roles at more than one TPS 3R
- [ ] 20-scenario unauthorized-access test suite (PRD §16.4, NFK03)

## FK12 — Master data & administration

- [x] `/app/admin/pengguna`: create account, set/remove role per facility, deactivate/activate, reset password, grant/revoke admin
- [x] Self-protection: admins can't deactivate or demote themselves
- [x] Seed: pilot facility `TPS3R-PILOT`, admin, demo accounts (fixed dev passwords, random in production)
- [ ] `/app/admin/fasilitas`: create/edit/deactivate facilities
- [x] `/app/master` (PJ/admin): waste categories, containers with tare presets, service areas per facility
- [x] Seeded defaults: 7 categories, 5 containers, RW 01–05 for the pilot
- [x] Product types, process types (needed by FK03)
- [x] Partners per facility: pengepul, bank sampah, pengangkut, TPA (seeded: TPA Jatibarang + placeholders)
- [x] `/app/master` as 6 tabs (native select on phones)
- [ ] Service schedule (feeds `/jadwal`) and facility closures (operating days)
- [x] Soft-deactivate only; master data pulled to devices on sync

## FK10 — PWA & offline recording (§12)

- [x] Web app manifest (`src/app/manifest.ts`)
- [x] **Spike done:** Serwist configurator mode works with Next 16 + Turbopack (`next build && serwist build serwist.config.mjs`)
- [x] Service worker caching (§12.7): precache static + public pages, NetworkFirst for `/app` pages, NetworkOnly for `/api`
- [x] Offline fallback page `/~offline`; "Versi baru tersedia" prompt (reloads only when the user asks)
- [x] Dexie stores: `outbox`, `records`, `ref`, `meta` (device ID) — scoped per user
- [x] Sync engine: push (≤ 50 ops, UUIDv7 op IDs) + pull; triggers on start / online / visible / 30 s / new op / manual
- [x] `POST /api/sync/push` with `sync_op` idempotency ledger (same hash → replay, different hash → conflict)
- [x] `GET /api/sync/pull` (master data for the user's facilities, server status of own records)
- [x] Entity registry (`src/server/sync/entities`): each record type plugs in a schema, reference check and insert; `enqueueRecord()` on the device
- [x] `/app/antrean`: unsent / needs-review / sent, "Kirim ulang", "Buang", manual sync
- [x] `navigator.storage.persist()` requested on start
- [x] Device registry + "known pending" heartbeat (`device` table)
- [x] Attachments store in IndexedDB (Dexie v2 `attachments`); photos count as unsent and block logout
- [ ] Storage status in Pengaturan
- [ ] PWA icons (blocks the Android install check — **drawn by the team**)

## FK02 — Intake / penerimaan

- [x] Schema: `intake` (gross/tare dag, generated net, method, area, category, container, dup flag, validation status)
- [x] `/app/catat/terima` form: category tiles, area + container defaults (remembered), live net weight
- [x] Validation (Zod, shared client/server): no negatives, tare ≤ gross, ≤ 2 decimals, max load
- [x] Soft duplicate warning on device + server flag `kemungkinan ganda` (same user/category/area/net within 10 min)
- [x] Saved locally first, works fully offline (reload offline included)
- [x] Tests: sync integration tests (PGlite) + Playwright offline e2e

## FK03 — Processing batches

- [x] Schema: `batch`, `batch_input`, `batch_output` (+ `loss_record.batch_id`)
- [x] `/app/catat/olah`: start batch (process type, input lines per category) and finish (product lines, residue, loss with reason), all offline
- [x] Open batches pulled to the device and merged with unsent starts; finish guarded server-side (exactly once, not before start, same facility)
- [x] Live "belum tercatat" (input − outputs − loss) shown, never auto-filled
- [ ] Cancel a batch (with FK09 cancellation flow)

## FK04 — Distribution / penyaluran

- [x] Schema: `distribution` with delivery + proof status
- [x] `/app/catat/salur` offline form (product tiles, pengepul/bank sampah only, remembered recipient, duplicate warning); partial amounts allowed
- [x] Recipient confirmation at `/app/konfirmasi` (online): `diterima` + received kg / `ditolak penerima` with reason; never touches stock
- [ ] Cancel with reason (reversing entry) — with FK09
- [x] Proof photo (at creation or later from Konfirmasi)

## FK05 — Residue to TPA

- [x] Schema: `residue_shipment` (weight, method, destination partner, crew, vehicle, delivery + proof status)
- [x] `/app/catat/residu` offline form: destination tiles (TPA/pengangkut only, defaults to TPA Jatibarang), remembered crew/vehicle, duplicate warning
- [x] Server: destination must belong to the facility and be TPA/pengangkut; 7 integration tests
- [x] Confirmation by the destination at `/app/konfirmasi`
- [x] Proof photo (at creation or later from Konfirmasi); `bukti lengkap` once stored

## FK06 — Stock count & mass balance

- [x] Schema: `stock_count`, `stock_count_line`, `loss_record`
- [x] `/app/catat/stok-opname` offline form: every category, running batch, product and residue (blank = 0)
- [x] `/app/catat/susut`: standalone loss with mandatory reason (quick-pick reasons)
- [ ] Book-stock SQL view
- [ ] `/app/neraca`: per-week/month balance, signed rows, selisih, book vs physical stock
- [ ] "Tidak dapat dihitung" when a stock count is missing; never auto-fill losses
- [ ] 30 calculation scenarios ≤ 0,01 kg (NFK02, M02)

## FK07 — Operational issues / kendala

- [ ] Schema: `issue`, `issue_event`
- [ ] Report form (offline), `/app/kendala` board + detail
- [ ] Status flow dilaporkan → diverifikasi → ditangani → selesai; `selesai` needs action + date

## FK08 — Dashboard & reports

- [x] `/app/ringkasan` placeholder with role guard
- [ ] Dashboard: totals, residue ratio (— when intake = 0), per category, weighed vs estimated, open issues, weekly trend chart
- [ ] Data-quality header: operating days, coverage, completeness, last sync per device, known pending
- [ ] `/app/laporan`: weekly / monthly recap (validated records only, pending listed separately)
- [ ] CSV export (`;`, UTF-8 BOM, Indonesian headers)

## FK09 — Validation, corrections & audit

- [ ] `audit_log` (insert-only, DB trigger + grants), written in the same transaction as every change
- [ ] `/app/validasi`: bulk validation, reject
- [ ] Correction requests with `base_version` → approve / reject / conflict
- [ ] Cancellation with reason (record kept, excluded from totals)
- [ ] `/app/audit` viewer
- [ ] 30 audited-change test suite (NFK07)

## Attachments on RustFS (§11.4)

- [x] S3 client for RustFS, dev bucket with versioning; keys `facility/{f}/{entity}/{id}/{attachmentId}.{webp|jpg}` (IDs only)
- [x] Schema: `attachment` (metadata only; row exists only once the object is stored)
- [x] Client capture (`capture="environment"`) + compression (≤ 1280 px, ~300 KB WebP, JPEG fallback) queued in IndexedDB
- [x] Upload only after the parent record syncs; blob deleted only after a 200; retry / discard in Antrean
- [x] `POST /api/lampiran`: session, facility write permission, not cancelled, ≤ 1 MB (Content-Length first), magic bytes, SHA-256, idempotent on `attachmentId` (409 on different bytes) → RustFS, then `proof_status = lengkap`
- [x] `GET /api/lampiran/[id]`: any role at the facility, streamed with `private, no-store` + `nosniff`
- [x] Tests: 11 upload integration tests (incl. other facility, DLH, non-image, oversize, checksum) + e2e (upload with record, upload later, anonymous 401)
- [ ] Audit row per upload (with FK09 `audit_log`)
- [ ] Issue photos (`foto_kendala`, FK07)
- [ ] Weekly orphan-object report (never auto-deletes)
- [ ] Production: least-privilege app key, TLS, console not public (PRD §11.4)

## FK11 — Public pages for warga

- [x] Landing page `/`
- [ ] `/panduan` + `/panduan/[kategori]` sorting guide (MDX, written by the team)
- [ ] `/jadwal` service schedule
- [ ] `/hasil` monthly aggregated results (validated data only, hourly revalidation)
- [ ] Open Graph images

## Quality, operations & gates

- [ ] NFK01: k6 load test (10 users, 10 000 transactions, seed `--transactions`)
- [ ] NFK04: usability test with 5 users (intake ≤ 2 min)
- [x] NFK05 (part): 50-op idempotent push in integration tests; browser e2e offline → reload → reconnect → synced once
- [ ] NFK05: full 2-hour offline run on a real Android phone
- [ ] NFK06: nightly `pg_dump` + `rclone copy` off-site; restore drill (RTO ≤ 4 h)
- [ ] NFK08: axe checks on key pages; gloves + sunlight check
- [ ] SOP: shift checklist, emergency paper form; 15-minute training deck
- [ ] Gate evidence pack M01–M07; M08 site approval before real data (PRD §16.5)

## Open decisions (from PRD §18)

- [ ] Q1 Pilot TPS 3R site
- [ ] Q2 Course deadline / real pilot vs simulation
- [ ] Q4 Hosting: same server for app + DB + RustFS, or Vercel + Neon
- [ ] Q9 Update spreadsheet 2.3/2.4/3.1 from Android (Alt. C) to PWA (Alt. A)
- [ ] Q10 Who operates RustFS + where off-site backups go
