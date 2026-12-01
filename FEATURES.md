# SiPilah 3R — Feature Tracker

Status of every feature in [docs/PRD.md](docs/PRD.md). Tick items as they land; link the PR next to big ones.

**Legend:** `[x]` done · `[ ]` to do · 🟡 = partially done (see notes)
**Last updated:** 1 Dec 2026 (usability features: undo, repeat load, today panel, record detail, bell, setup checklist, printable report, deltas, guide search, impact, QR posters)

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
| Distribution / penyaluran | FK04 | ✅ Offline form, sync, confirmation, proof photo, cancel (FK09) |
| Residue to TPA | FK05 | ✅ Offline form, sync, confirmation, proof photo |
| Stock count & mass balance | FK06 | ✅ Stock count, loss, `/app/neraca` with book vs physical, 30 scenarios |
| Operational issues / kendala | FK07 | ✅ Offline report + photo, board, PIC, status flow, close needs action + date |
| Dashboard & reports | FK08 | ✅ Dashboard, data-quality header (operating days incl. closures, open issues), trend, CSV = dashboard (M03) |
| Validation, corrections, audit | FK09 | 🟡 Validation, reject/cancel, corrections, insert-only audit done; audit viewer to do |
| Attachments (RustFS) | §11.4 | 🟡 Proof upload/download done end to end; production hardening + issue photos to do |
| Public pages for warga | FK11 | ✅ /panduan (draft content), /jadwal, /hasil (hourly cache), OG images |
| Quality, ops & gates | NFK01–10, M01–M08 | 🟡 NFK03/05/07 + M03 suites done; k6 script ready (run after deploy); usability/backup/real-phone to do |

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
- [x] E2E for login, role redirects, `next` return, open-redirect guard and logout (`tests/e2e/auth-flow.spec.ts`)
- [ ] Production deployment (Vercel + Neon, or single server with Docker) — PRD §11.3, Q4
- [ ] `docs/ops/rustfs.md`: production RustFS setup, users/policies, restore steps

## Design system — Neo Brutalism (§15)

- [x] Tokens in `globals.css`: ink/paper palette, category + issue-status colours, hard shadows, radius
- [x] Fonts: Space Grotesk / DM Sans / Space Mono (self-hosted via `next/font`)
- [x] Restyled Button, Card, Input, Badge, Skeleton
- [x] Page-shaped skeleton loaders for every Suspense fallback (`src/components/skeletons.tsx`)
- [x] 403 page, landing page
- [x] Restyled components in use: Dialog, Sheet (mobile menu), Tabs (horizontal + vertical rail), Toast (ink border, hard shadow, colour by outcome). Select/Drawer/Table/Dropdown are unused (native elements instead)
- [x] `WeightInput` (decimal keypad, `,`/`.`, kg suffix, big net display)
- [x] `CategoryPicker` (colour tiles ≥ 64 px), `MethodToggle` — native radios, keyboard accessible
- [x] `SyncStatusPill` (online/offline, queue count, last sync, needs-review) in the app header
- [x] Offline fallback page `/~offline`
- [x] Mass-balance view (`/app/neraca`), data-quality header (Ringkasan), `StatusTimeline` (kendala)
- [x] Desktop sidebar navigation (all roles)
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
- [x] Multi-facility users: every monitoring page has a TPS 3R picker (`?tps=`), capture forms a facility select, validation/kendala/audit list all of the user's facilities (one facility is piloted; no global switcher needed)
- [x] 20-scenario unauthorized-access suite (PRD §16.4, NFK03): `src/server/security.integration.test.ts` (two facilities, PGlite) + `tests/e2e/security.spec.ts` (live HTTP, incl. RustFS anonymous → 403)
- [x] Another facility's record by direct URL → 404 (Indonesian not-found page); CSV route authenticates before checking params

## FK12 — Master data & administration

- [x] `/app/admin/pengguna`: create account, set/remove role per facility, deactivate/activate, reset password, grant/revoke admin
- [x] Self-protection: admins can't deactivate or demote themselves
- [x] Seed: pilot facility `TPS3R-PILOT`, admin, demo accounts (fixed dev passwords, random in production)
- [x] Delete next to every deactivate (master items, facilities, accounts): confirmation dialog; refused while anything references the item (FK RESTRICT → "nonaktifkan saja"); "hapus" audit row keeps the deleted values; audit has no FKs so history outlives deleted facilities/accounts (migration 0010)
- [x] `/app/admin/fasilitas`: create/edit/deactivate facilities (audited; deactivating warns about members losing access)
- [x] `/app/master` (PJ/admin): waste categories, containers with tare presets, service areas per facility
- [x] Seeded defaults: 7 categories, 5 containers, RW 01–05 for the pilot
- [x] Product types, process types (needed by FK03)
- [x] Partners per facility: pengepul, bank sampah, pengangkut, TPA (seeded: TPA Jatibarang + placeholders)
- [x] `/app/master` as 6 tabs (native select on phones)
- [x] Service schedule per area (Data master → Jadwal, feeds `/jadwal`)
- [x] Facility closures: Master → "Hari tutup" tab (PJ), one per facility per day, soft-deactivate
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
- [x] Storage status in Pengaturan: quota/usage meter + low-space warning, persistent-storage status and request, unsent/needs-review/photo counts, master-data age, offline readiness, device ID, app version
- [ ] PWA icons (blocks the Android install check — **drawn by the team**)

## FK02 — Intake / penerimaan

- [x] Schema: `intake` (gross/tare dag, generated net, method, area, category, container, dup flag, validation status)
- [x] `/app/catat/terima` form: category tiles, area + container defaults (remembered), live net weight
- [x] Validation (Zod, shared client/server): no negatives, tare ≤ gross, ≤ 2 decimals, max load
- [x] Soft duplicate warning on device + server flag `kemungkinan ganda` (same user/category/area/net within 10 min)
- [x] Clock-skew flag (§7.2): device time > 5 min after server receipt → "Jam perangkat maju" in validation (sorted first) and a CSV column; kept, not rejected
- [x] Saved locally first, works fully offline (reload offline included)
- [x] Tests: sync integration tests (PGlite) + Playwright offline e2e

## FK03 — Processing batches

- [x] Schema: `batch`, `batch_input`, `batch_output` (+ `loss_record.batch_id`)
- [x] `/app/catat/olah`: start batch (process type, input lines per category) and finish (product lines, residue, loss with reason), all offline
- [x] Open batches pulled to the device and merged with unsent starts; finish guarded server-side (exactly once, not before start, same facility)
- [x] Live "belum tercatat" (input − outputs − loss) shown, never auto-filled
- [x] Cancel a batch (FK09): batch stops and its batch loss is cancelled too

## FK04 — Distribution / penyaluran

- [x] Schema: `distribution` with delivery + proof status
- [x] `/app/catat/salur` offline form (product tiles, pengepul/bank sampah only, remembered recipient, duplicate warning); partial amounts allowed
- [x] Recipient confirmation at `/app/konfirmasi` (online): `diterima` + received kg / `ditolak penerima` with reason; never touches stock
- [x] Cancel with reason (FK09); cancelled records are excluded from every total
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
- [x] Book stock per bucket computed from movements (bahan / proses / produk / residu), shown next to physical stock
- [x] `/app/neraca`: weekly / monthly (WIB), signed rows, selisih "belum terjelaskan", framed by the counts around the period
- [x] "Tidak dapat dihitung — stok fisik belum dicatat" when a validated count is missing; losses never auto-filled; pending listed, not counted
- [x] 30 calculation scenarios exact to 0,01 kg (integer dag) + PRD §9.2 batch-across-weeks integration test (NFK02, M02)

## FK07 — Operational issues / kendala

- [x] Schema: `issue` (CHECK: `selesai` ⇒ action + resolved_at), `issue_event` history
- [x] `/app/catat/kendala` offline report (type tiles, severity, impact, optional photo via the attachment queue)
- [x] `/app/kendala` board (open by status / closed) + `/app/kendala/[id]` detail with status timeline and photos; any facility member can view
- [x] PJ moves one step at a time: verify (PIC = petugas/PJ of the facility) → handle → close (action + date, not future, not before the event); every move = event + audit row
- [x] Open-issues tile on the dashboard
- [x] Tests: 6 integration (flow, 422 rules, DB CHECK, no skipping, permissions) + e2e

## FK08 — Dashboard & reports

- [x] `/app/ringkasan` (PJ, DLH, admin): totals, residue ratio (— when intake = 0), per category, weighed vs estimated, 8-week trend (validated palette, readout, table view)
- [x] Data-quality header: operating days, pending validation, known pending on devices, mass-balance status; device list with last sync
- [x] Weekly / monthly period switcher (WIB) shared with Neraca; validated records only, pending shown separately
- [x] CSV export `/api/laporan` (`;`, decimal comma, UTF-8 BOM, Indonesian headers; `status=semua` for all statuses)
- [x] Open issues tile
- [x] Operating days = started calendar days − active closures (Ringkasan + public /hasil)

## FK09 — Validation, corrections & audit

- [x] `audit_log` insert-only (trigger rejects UPDATE/DELETE/TRUNCATE), written in the same transaction as: sync creates (with op id), validation, corrections, delivery confirmation, proof upload, master-data toggles
- [x] `/app/validasi` (PJ/admin): filter by type + status, bulk validate, reject / cancel with reason dialog, duplicates first
- [x] Cancelling a batch stops it and cancels its batch loss; cancelled is final and excluded from every total
- [x] Correction requests with `base_version` → approve (new version, validated) / reject (reason) / conflict; `/app/catatan` "Catatan saya" for petugas
- [x] `/app/audit` viewer (PJ, DLH, admin): per-facility scoping in the query, filters (type, record id, dates), field-level before/after, keyset paging
- [x] Production DB roles script (`scripts/sql/app-role.sql`, docs/OPERATIONS.md): owner runs migrations, app role is append-only on `audit_log` — apply on the production server
- [x] 30 audited-change suite (NFK07, `src/server/audit.integration.test.ts`): create ×8, validate/reject/cancel, correction request/approve/reject/conflict, delivery confirmation, proof upload, issue transitions; then UPDATE/DELETE/TRUNCATE/DISABLE TRIGGER/DROP fail as a non-owner app role
- [x] Correction version conflicts are audited (`koreksi_konflik`)

## Attachments on RustFS (§11.4)

- [x] S3 client for RustFS, dev bucket with versioning; keys `facility/{f}/{entity}/{id}/{attachmentId}.{webp|jpg}` (IDs only)
- [x] Schema: `attachment` (metadata only; row exists only once the object is stored)
- [x] Client capture (`capture="environment"`) + compression (≤ 1280 px, ~300 KB WebP, JPEG fallback) queued in IndexedDB
- [x] Upload only after the parent record syncs; blob deleted only after a 200; retry / discard in Antrean
- [x] `POST /api/lampiran`: session, facility write permission, not cancelled, ≤ 1 MB (Content-Length first), magic bytes, SHA-256, idempotent on `attachmentId` (409 on different bytes) → RustFS, then `proof_status = lengkap`
- [x] `GET /api/lampiran/[id]`: any role at the facility, streamed with `private, no-store` + `nosniff`
- [x] Tests: 11 upload integration tests (incl. other facility, DLH, non-image, oversize, checksum) + e2e (upload with record, upload later, anonymous 401)
- [x] Audit row per upload (`unggah_bukti`)
- [x] Issue photos (`foto_kendala`, FK07)
- [x] Orphan-object report `scripts/orphan-report.ts` (read-only; exit 1 when something needs a look) — schedule weekly on the server
- [ ] Production: least-privilege app key, TLS, console not public (PRD §11.4)

## FK11 — Public pages for warga

- [x] Landing page `/`
- [x] `/panduan` + `/panduan/[kategori]` (static). Content in `src/content/panduan.ts` is a **draft: the team reviews/rewrites it** (plain data instead of MDX so non-developers can edit)
- [x] `/jadwal` service schedule per area (hourly cache, refreshed when the PJ edits it)
- [x] `/hasil` last 3 months per facility: received, products, residue to TPA, residue ratio, days (validated only, no personal data, hourly cache; same `periodTotals` as the dashboard)
- [x] Open Graph images per page (drawn in code: text + colour blocks)
- [x] Public pages never touch the DB at build time (`connection()` before cached reads)

## Usability features (after the PRD baseline)

- [x] Intake "Ulangi muatan terakhir": one tap repeats category, area, container and method; only the weight is typed
- [x] Undo after saving: every capture form's toast has "Batalkan" for 10 s; new records wait out that window before syncing ("Sinkronkan" sends at once)
- [x] Beranda catat "Hari ini" panel (from the device, works offline): kg received today, records today, unsent / needs review, running batches
- [x] Record detail `/app/catatan/[jenis]/[id]`: fields, flags, validation, proof photos, correction requests, audit history; "Rincian" link on every record; other facility = 404
- [x] Notification bell (`/api/notifikasi`): pending validations, corrections, new / high issues, my rejected records, decided corrections, issues where I am PIC
- [x] "Siapkan TPS 3R" checklist on Ringkasan for PJ/admin until the facility is set up
- [x] Printable report `/app/laporan` (A4, print-to-PDF): totals vs previous period, categories, weekly bars, mass balance, open issues, data notes, signature
- [x] Ringkasan KPIs show ▲/▼ vs the previous period (residue and loss: down is good)
- [x] Panduan search "Buang ke mana?" across every example, with where it goes or doesn't
- [x] /hasil: 6-month trend bars and "Tidak berakhir di TPA" since the first record
- [x] QR posters `/jadwal/poster`: one A4 per area with its schedule and QR codes to /jadwal (that area) and /panduan

## Quality, operations & gates

- [x] NFK01 tooling: `tests/load/nfk01.js` (k6, 10 VUs, thresholds) + `scripts/seed-load.ts --yes` (10 000 validated intakes) — run against the deployed build
- [ ] NFK01: run k6 on the production-like deployment and keep the report (M07)
- [ ] NFK04: usability test with 5 users (intake ≤ 2 min)
- [x] NFK05: browser e2e with 50 records offline → reload offline → reconnect → exactly 50 server rows, 0 duplicates (`tests/e2e/offline-50.spec.ts`); session expiring while offline keeps records and syncs after sign-in
- [ ] NFK05: full 2-hour offline run on a real Android phone
- [ ] NFK06: nightly `pg_dump` + `rclone copy` off-site; restore drill (RTO ≤ 4 h)
- [x] NFK08: axe (WCAG 2.1 A/AA) on 25 key pages for every role (`tests/e2e/a11y.spec.ts`)
- [ ] NFK08: gloves + sunlight check on a real phone (team)
- [ ] SOP: shift checklist, emergency paper form; 15-minute training deck
- [ ] Gate evidence pack M01–M07; M08 site approval before real data (PRD §16.5)

## Open decisions (from PRD §18)

- [ ] Q1 Pilot TPS 3R site
- [ ] Q2 Course deadline / real pilot vs simulation
- [ ] Q4 Hosting: same server for app + DB + RustFS, or Vercel + Neon
- [ ] Q9 Update spreadsheet 2.3/2.4/3.1 from Android (Alt. C) to PWA (Alt. A)
- [ ] Q10 Who operates RustFS + where off-site backups go
