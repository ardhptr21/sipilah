# SiPilah 3R — Product Requirements Document

> Planning and execution baseline for the Smart City final project, **Kelompok 26 — Kota Semarang**.
> Stack baseline: **Bun · Next.js (App Router) · Tailwind CSS · shadcn/ui**, delivered as a **PWA**, styled in **Neo Brutalism**.

| | |
|---|---|
| Product | SiPilah 3R: a waste-flow recording and monitoring PWA for one pilot TPS 3R |
| Document version | 0.3 (draft for team review) |
| Date | 30 November 2026 |
| Team | Moch. Rizki Nasrullah (5027241038) · Ardhi Putra Pradana (5027241022) · Tiara Fatimah Azzahra (5027241090) |
| Sources | Proposal Bab 1–3 (`../../Proposal_FP_Smart_City_Kelompok26_Bab1-3.pdf`); project spreadsheet modules 1.1–3.1 (FK01–FK10, NFK01–NFK07, M01–M08, risk table) |
| Status | Draft. Open questions are in §18. |

**Language convention.** This document and the code are in English. Everything a user sees (UI copy, routes, CSV headers) is in **Bahasa Indonesia**. Domain terms keep their Indonesian names; see the glossary in §19.1.

---

## Contents

1. [Summary](#1-summary)
2. [Background and problem](#2-background-and-problem)
3. [Goals, non-goals, success metrics](#3-goals-non-goals-success-metrics)
4. [Decision record: why a PWA](#4-decision-record-why-a-pwa)
5. [Users, roles, permissions](#5-users-roles-permissions)
6. [Scope and release slicing](#6-scope-and-release-slicing)
7. [Domain rules](#7-domain-rules)
8. [Functional requirements](#8-functional-requirements)
9. [Key user flows](#9-key-user-flows)
10. [Non-functional requirements](#10-non-functional-requirements)
11. [Architecture and tech stack](#11-architecture-and-tech-stack)
12. [Offline and sync design](#12-offline-and-sync-design)
13. [Data model](#13-data-model)
14. [Routes and API](#14-routes-and-api)
15. [Design system: Neo Brutalism](#15-design-system-neo-brutalism)
16. [Execution plan](#16-execution-plan)
17. [Risks and mitigations](#17-risks-and-mitigations)
18. [Open questions](#18-open-questions)
19. [Appendix](#19-appendix)

---

## 1. Summary

SiPilah 3R is a mobile-first Progressive Web App for the staff of **one pilot TPS 3R in Kota Semarang**. It records every kilogram that:

- enters the facility,
- is processed,
- leaves as a product (to pengepul / bank sampah), or
- leaves as residue to TPA Jatibarang.

Recording keeps working **without a signal**; records sync later without duplicates.

From these records the app builds three views:

- a **mass balance** (neraca massa),
- a **residue ratio**,
- an **operational issue tracker**.

The facility manager acts on these views, and DLH monitors them read-only. A small public section tells residents (warga) how to sort waste, when the service runs, and what the TPS 3R achieved.

The app **supports** operations and evaluation. Reducing landfill load still depends on processing capacity and human action. The app must never imply that recording alone reduces waste.

## 2. Background and problem

### 2.1 Context

| Fact | Value | Source |
|---|---|---|
| City waste generation (2024) | 1.189,71 ton/day (≈0,70 kg/person/day) | Perda 8/2025 RPJMD |
| Share processed | 27,16% | Perda 8/2025 RPJMD |
| Waste entering TPA Jatibarang (2024) | 849 ton/day; the site is over capacity | Perda 8/2025 RPJMD (p. 391) |
| Households that sort | ≈48% | Wali Kota, via detikNews (2025) |
| Facility level | Many TPS 3R / bank sampah are inactive or under-performing | Undip eprints 5617, 47056 |

### 2.2 Problem statements (from proposal Bab 2)

- **P1.** A TPS 3R has no reliable way to record its waste flow (in → processed → product out → residue out) that still works when the connection is unstable.
- **P2.** Managers and DLH cannot see the mass balance, the residue ratio or the status of operational issues. They therefore cannot tell whether a facility is actually reducing what goes to TPA.
- **P3.** Residents lack a simple channel that explains how to sort and shows what their TPS 3R produces. This weakens sorting at the source.

Module 1.4 validation still applies: weak data integration is a **supporting** need, not a proven root cause. The product exists to make the operation measurable and its issues actionable.

## 3. Goals, non-goals, success metrics

### 3.1 Goals (from proposal "Tujuan")

- **G1.** Ship a working **SiPilah 3R PWA prototype**. It installs on staff phones, records offline, and syncs without loss or duplication.
- **G2.** Provide a **dashboard and reports** in the same app: mass balance, residue ratio, stock, issues, and CSV export.
- **G3.** Provide a **public information page** for warga: sorting guide, service schedule, facility results.
- **G4.** **Pilot** the app at one TPS 3R: a baseline period followed by a pilot period with equal coverage.

### 3.2 Non-goals (this term)

- City-wide rollout or multi-facility operations. The schema supports many facilities, but only one is piloted.
- IoT sensors, automatic scale integration, or controlling any machine or actuator. Weights are typed in manually.
- Resident accounts, points or rewards, payments, or e-commerce for bank sampah.
- Collecting NIK, household addresses or other personal data of residents. Areas are recorded at RT/RW or kelurahan level only.
- Integration with SIPSN or other government systems.
- A native Android or iOS app.
- Any claim that the app by itself reduces landfill load.

### 3.3 Success metrics

| # | Metric | Definition | Target | Notes |
|---|---|---|---|---|
| S1 | Gates passed | M01–M07 evidence complete (§16.5) | 7/7 before pilot | M08 depends on the site |
| S2 | Data completeness | Operating days with ≥1 validated intake ÷ operating days | ≥ 90% during pilot | Proposed target |
| S3 | Weighed share | Weighed kg ÷ total kg received (vs. estimated) | Reported, no target | Indicates data quality |
| S4 | Residue per day | kg of residue leaving ÷ operating days | Baseline vs. pilot, same coverage | From spreadsheet 2.1-E |
| S5 | Residue ratio | kg residue out ÷ kg received | Baseline vs. pilot | Not computed when intake = 0 |
| S6 | Issue follow-through | Issues closed with an action and a date ÷ issues closed | 100% | Enforced by FK07 |
| S7 | Sync freshness | Median time from record to server acceptance while online | ≤ 1 min | Proposed |
| S8 | Usability | Users finishing an intake in ≤ 2 min after ≤ 15 min of introduction | ≥ 4 of 5 | NFK04 |

## 4. Decision record: why a PWA

**Decision.** Build spreadsheet **Alternative A: PWA offline + central service**. The spreadsheet's WDM had chosen Alternative C (Android + Django).

| | Alternative A (chosen) | Alternative C (spreadsheet WDM pick) |
|---|---|---|
| Client | One web codebase: capture, dashboard and public pages | Native Android app plus a separate web dashboard |
| Offline store | IndexedDB (Dexie) + service worker | Room/SQLite + WorkManager |
| Distribution | A URL; "Install app" from the browser | APK/Play Store; device compatibility issues |
| Team fit | Web skills only (TypeScript/React) | Needs both Android and Django skills |
| Weak spots | Browser storage can be evicted; iOS limits; no guaranteed background sync | Android lock-in; more devices to procure |

**Rationale**

- One codebase serves all four audiences: petugas, PJ, DLH and warga.
- There is no app-store distribution step.
- With equal criterion weights, the spreadsheet's own WDM ranks A first.

**Accepted trade-offs and their mitigations** (detailed in §12 and §17):

- request persistent storage;
- recommend installing the PWA on Android Chrome;
- sync whenever the app is open;
- show queue counts in the UI;
- add an SOP step for each shift change.

**Follow-up (course consistency).** Spreadsheet sheets 2.3, 2.4, the DFD and 3.1 still describe Alternative C. Before submission, the team must either:

- re-weight the AHP or justify choosing A, and
- update the architecture, the DFD and the risk rows to PWA terms (Room → IndexedDB, WorkManager → foreground sync, Django → Next.js route handlers).

## 5. Users, roles, permissions

### 5.1 Personas

| Role (code) | Who | Main device | Context | Primary jobs |
|---|---|---|---|---|
| `petugas` | Recording and processing staff at the TPS 3R | Android phone (installed PWA) | Outdoors, gloves, weak signal, sunlight | Record intake, batches, distributions, residue shipments, stock counts, issues |
| `penanggung_jawab` (PJ) | Facility manager or coordinator | Phone and laptop | Office and site | Validate records, approve corrections, manage issues, maintain master data, export reports |
| `pemantau_dlh` | DLH monitoring officer granted access | Laptop | Office | Read the dashboard and reports for permitted facilities only |
| `admin` | Project technical team | Laptop | — | Manage users, memberships and facilities. Has no business-data write rights beyond PJ. |
| Warga (public) | Residents in the service area | Any browser | — | Read the sorting guide, schedule and results. No login. |

### 5.2 Permission matrix

All permissions are enforced **on the server for every request**, per facility. Hiding a button in the UI is never a control (FK01, M04).

| Capability | petugas | PJ | pemantau_dlh | admin | public |
|---|:-:|:-:|:-:|:-:|:-:|
| Create intake, batch, distribution, residue, stock count, loss, issue (own facility) | ✅ | ✅ | ❌ | ❌ | ❌ |
| View own facility's records | ✅ | ✅ | ✅ (read-only) | ❌ | ❌ |
| Request correction or cancellation | ✅ | ✅ | ❌ | ❌ | ❌ |
| Validate records; approve or reject corrections | ❌ | ✅ | ❌ | ❌ | ❌ |
| Change issue status, assign PIC | report only | ✅ | ❌ | ❌ | ❌ |
| Mass balance, dashboard, reports | own facility (simplified) | ✅ | ✅ | ❌ | ❌ |
| CSV export | ❌ | ✅ | ✅ | ❌ | ❌ |
| Master data (categories, containers, areas, partners, schedule, closures) | ❌ | ✅ | ❌ | ❌ | ❌ |
| View audit log | ❌ | ✅ | ✅ | ✅ | ❌ |
| Modify or delete audit log | ❌ | ❌ | ❌ | ❌ | ❌ |
| Users, memberships, facilities | ❌ | ❌ | ❌ | ✅ | ❌ |
| Public pages, aggregated results | ✅ | ✅ | ✅ | ✅ | ✅ |

## 6. Scope and release slicing

Gates M01–M07 together cover FK01–FK10, so **all FK are in scope**. Slicing decides **order and depth**, not inclusion.

| Release | Content | Purpose |
|---|---|---|
| **R0: Foundations** | Scaffold, design system, auth and roles, DB schema, deploy, PWA install and offline shell | Everything below builds on it |
| **R1: Capture MVP** | FK02 intake, FK10 offline queue and sync, FK05 residue, FK04 distribution, FK03 batch, stock count, losses | Demo of the full material flow (M01, M05) |
| **R2: Control and insight** | FK09 validation, corrections and audit; FK06 mass balance; FK07 issues; FK08 dashboard, reports and CSV; DLH read-only | M02, M03, M04 |
| **R3: Public and hardening** | FK11 warga pages; performance, security, backup and usability tests; SOP and training material | M06, M07, pilot readiness |
| **Later / could** | Web Push for PJ, digital scale via Web Bluetooth / Web Serial, dark mode, multi-facility comparison, WhatsApp share of reports | Future development (proposal "pengembangan lanjut") |

## 7. Domain rules

These rules are the contract between UI, API and reports. Any change requires a PRD update.

### 7.1 Weights

- Unit is **kg**, entered with **at most 2 decimals**. The input accepts `,` or `.` as the decimal separator; Indonesian users type `12,5`.
- Weights are stored as **integers in dekagrams (`*_dag`, 1 dag = 10 g = 0,01 kg)**, on both device and server. JavaScript never does floating-point arithmetic on weights. This satisfies NFK02 (error ≤ 0,01 kg).
- Parsing is string-based: `"12,34"` → `1234`. Inputs with more than 2 decimals are rejected, not rounded.
- Display uses `Intl.NumberFormat('id-ID')`, giving `1.234,56 kg`.
- `net = gross − tare`. Reject negative values, `tare > gross`, and empty required fields (FK02).
- Each measurement carries a `method`: **`ditimbang`** (weighed) or **`perkiraan`** (estimated). Reports show both separately.

### 7.2 Time and periods

- Timestamps are stored as `timestamptz` (UTC).
- Periods and days are computed in **Asia/Jakarta (WIB)**:
  - a week runs Monday–Sunday WIB;
  - a month is the calendar month in WIB.
- Every record has an `occurred_at` (event time, taken from the device) and a `received_at` (server acceptance time). If `occurred_at > received_at + 5 min`, the record is flagged for clock skew.
- **Operating days** are calendar days in the period minus closures declared by the PJ (`facility_closure`).

### 7.3 Stock buckets and movements

Mass at the facility is in exactly one bucket:

| Bucket | Enters via | Leaves via |
|---|---|---|
| `bahan` (unprocessed input, per category) | Intake (FK02) | Batch input (internal) |
| `proses` (work in progress, per batch) | Batch input (internal) | Batch output (internal) or recorded loss |
| `produk` (ready product, per product type) | Batch output (internal) | **Distribution** (FK04), which leaves the facility |
| `residu` (awaiting pickup) | Batch output or sorting reject (internal) | **Residue shipment** (FK05), which leaves the facility |

Rules:

- **Internal transfers never count as output** (FK06).
- Stock leaves **once**, when goods physically leave the facility. Confirmation by the recipient only changes `delivery_status`; it never deducts stock a second time (FK04, FK05).
- **Losses** (for example compost moisture loss or spillage) are separate records with a **mandatory reason**. They are **never auto-filled** to make the balance close.

### 7.4 Mass balance (FK06)

For a period *p* at a facility:

```
Selisih = StokAwalFisik(p) + Masuk(p) − ProdukKeluar(p) − ResiduKeluar(p) − KehilanganTercatat(p) − StokAkhirFisik(p)
```

| Term | Data |
|---|---|
| StokAwalFisik | The physical stock count at or just before the period start (all buckets) |
| Masuk | Σ net weight of **validated** intakes in the period |
| ProdukKeluar | Σ weight of **validated** distributions in the period |
| ResiduKeluar | Σ weight of **validated** residue shipments in the period |
| KehilanganTercatat | Σ weight of **validated** loss records in the period |
| StokAkhirFisik | The physical stock count at or just after the period end |

Rules:

- If either stock count is missing, the system shows **"Tidak dapat dihitung — stok fisik belum dicatat"**. It never guesses.
- A non-zero `Selisih` is shown as **"selisih belum terjelaskan"**. It is never hidden or auto-closed (M02 fails if it is hidden).
- The **book stock** (computed from movements) is shown next to the physical stock to help explain the difference.
- Cancelled and pending records are excluded from the totals. Pending records are listed separately.

**Worked example.** Stok awal 120,00 + masuk 850,50 − produk 210,25 − residu 300,00 − susut 45,00 − stok akhir 410,00 = **selisih 5,25 kg**.

### 7.5 Record lifecycle

Two independent statuses are shown on every record:

1. **Device sync status** (FK10), visible only on the device that created the record:
   - `tersimpan di perangkat` (saved on device),
   - `tersinkron` (synced),
   - `perlu diperiksa` (needs review).
2. **Server validation status** (FK08, FK09):
   - `menunggu validasi` (awaiting validation),
   - `tervalidasi` (validated),
   - `ditolak` (rejected),
   - `dibatalkan` (cancelled).

Only `tervalidasi` records count in reports. The PJ can validate in bulk, for example "validasi semua penerimaan hari ini".

Distributions and residue shipments also have a **delivery status**:

- `menunggu konfirmasi` (awaiting confirmation),
- `diterima` (received), with an optional received weight,
- `ditolak penerima` (refused by recipient).

They also have a **proof status**: `bukti lengkap` or `bukti belum lengkap`.

Records are **never deleted**. Corrections create a new version, and cancellation keeps the history.

## 8. Functional requirements

IDs follow the spreadsheet for traceability. FK11 and FK12 are new. Priority: **M** = must, **S** = should.

### FK01 — Role-based access (M)

- Accounts are individual; no shared logins.
- Roles are per facility through `membership`. A user can hold different roles at different facilities, though the pilot has one facility.
- Every route handler, server action and data-access function calls a permission guard such as `requireRole(facilityId, [...])`. `proxy.ts` (the Next.js 16 middleware) only redirects; it is **not** the authorization layer.
- Sessions are re-checked during sync. A revoked membership causes the pending operations to be rejected and marked `perlu diperiksa`.

**Acceptance:** all 20 scenarios in §16.4 are rejected. Each of the three roles plus an anonymous user can do exactly what the matrix in §5.2 allows.

### FK02 — Intake / penerimaan (M)

**Fields**

- `id` (UUIDv7 generated on the device)
- facility
- `occurred_at` (defaults to now)
- service area (defaults to the last used)
- category
- container (fills tare from a preset)
- gross kg, tare kg, net kg (computed)
- method (`ditimbang` / `perkiraan`)
- note
- recorder (the session user)

**Behaviour**

- Validation follows §7.1. Net weight updates live while the user types.
- A container preset (for example "Karung besar — 0,40 kg") fills the tare, which stays editable.
- Saving confirms locally in ≤ 300 ms, even offline.
- **Soft duplicate warning:** if the same user, category, area and net weight are recorded within 10 minutes, the user must confirm. If saved anyway, the record is flagged `kemungkinan ganda` for the PJ.

**Acceptance:** an intake can be completed in ≤ 2 minutes by a trained user (NFK04). Invalid weights are blocked both in the UI and on the server.

### FK03 — Processing batches / pengolahan (M)

- **Start a batch:** process type (from master data, for example pengomposan, pencacahan plastik, pemilahan lanjut), start time, and input lines (category + kg) drawn from the `bahan` stock.
- **Finish a batch:** end time; product lines (product type + kg + method); residue kg; optional loss with a reason.
- A batch can span periods. While running, its mass stays in `proses` stock.
- Batch status flow: `berjalan` (running) → `selesai` (finished) or `dibatalkan` (cancelled).

**Acceptance:** a batch started in week 1 and finished in week 2 produces correct mass balances for both weeks (NFK02 scenario set).

### FK04 — Distribution / penyaluran (M)

- **Fields:** id, `occurred_at`, product type, kg, recipient (a partner: pengepul or bank sampah), handover proof photo (optional at creation), note.
- Stock is deducted once at creation (§7.3).
- Delivery status starts at `menunggu konfirmasi`. The PJ or petugas records the confirmation: `diterima` with the received kg, or `ditolak penerima`.
- Proof can be uploaded later **without creating a new transaction**. Until then the proof status is `bukti belum lengkap`.
- Partial distribution, meaning less than the full product stock, is allowed. Cancelling requires a reason and returns the stock through a reversing entry.

**Acceptance:** tests cover a distribution without proof, a proof uploaded later, a partial distribution and a cancellation. No report counts "recycled" mass only because it was handed over.

### FK05 — Residue shipment / residu ke TPA (M)

- **Fields:** id, `occurred_at`, kg, destination (partner of type `TPA` / `pengangkut`; TPA Jatibarang is the default), staff, vehicle or plate (optional), proof photo, delivery status.
- Stock rules are the same as FK04.

**Acceptance:** residue is never counted twice when it is confirmed. The residue ratio uses residue shipments only, not batch residue.

### FK06 — Mass balance / neraca massa (M)

- Implements §7.4 for a chosen week or month.
- The page shows each term as a signed row, the selisih in a highlighted block, and book stock vs. physical stock.
- It links to the records behind each total.
- **Stock count (stok opname)** is a form for petugas: one line per bucket and category with kg and method. It is recorded at least at each period boundary. The PJ validates it like any other record.

**Acceptance:** 30 calculation scenarios match the reference values with an error of ≤ 0,01 kg (M02, NFK02).

### FK07 — Operational issues / kendala (M)

- **Fields:**
  - type: `mesin rusak`, `timbangan bermasalah`, `petugas kurang`, `sampah tidak terpilah`, `listrik padam`, `armada terlambat`, `lainnya`;
  - `occurred_at`;
  - impact (text plus severity: rendah / sedang / tinggi);
  - optional photo;
  - PIC;
  - status.
- Status flow: **`dilaporkan` → `diverifikasi` → `ditangani` → `selesai`**. Each transition is stored as an event with user, time and note.
- `selesai` requires both a **resolution action** and a **resolution date**. Without them the transition is rejected on the server.
- Petugas can report issues, including offline. The PJ verifies, assigns the PIC and closes issues.

**Acceptance:** no issue can reach `selesai` without an action and a date, and the history is preserved (M03).

### FK08 — Dashboard and reports / laporan (M)

**Dashboard** (PJ and DLH), for the selected period:

- totals: intake, product out, residue out, stock;
- residue ratio, shown as "—" when intake is 0;
- kg per category;
- weighed vs. estimated share;
- open issues;
- a trend chart per week.

**Every report shows a data-quality header:**

- operating days;
- coverage (areas with intake ÷ active areas);
- completeness (S2);
- **last sync time per device**;
- **known pending items** (counts reported by devices at their last contact).

The app never claims to know the queues of devices that are currently offline.

**Weekly and monthly recaps** contain intake, products, distributions, residue, stock and open issues.

- **CSV export** uses UTF-8 with BOM (so Excel opens it correctly), Indonesian headers, kg values with 2 decimals, and `;` as the separator for Excel with Indonesian locale.
- Recaps use `tervalidasi` records only. Pending records appear in a separate section and are **never mixed in**.

**Acceptance:** report totals equal the sums of the source data in tests, and CSV totals equal the screen totals (M03).

### FK09 — Data quality, corrections and audit / mutu & koreksi (M)

- **Required-field and weight checks:** the same Zod schema runs on the client and the server.
- **Duplicate protection:** idempotent operation IDs (§12) plus the soft duplicate warning (FK02).
- **Correction flow:**
  1. Petugas submits a correction request: proposed new values, a **mandatory reason**, and the `base_version`.
  2. The PJ approves or rejects it.
  3. On approval the record's `version` increments.
  4. If the record changed in the meantime (`version ≠ base_version`), the request becomes a **conflict** and the PJ must review it manually.
- **Cancellation** is a status with a reason. The record stays visible, struck through, and is excluded from totals.
- **Audit log:** one row per change, written **in the same DB transaction** as the change. It contains entity, action, before and after values (JSON), reason, actor, time and op id.
- The audit log is **insert-only**: a Postgres trigger blocks UPDATE and DELETE, and the app's DB role has no such grants.

**Acceptance:** 30 of 30 test changes produce complete audit rows, and every attempt to modify the audit fails (NFK07, M04).

### FK10 — Offline recording / pencatatan offline (M)

- Every petugas write first goes to the **IndexedDB outbox**. The UI confirms the local save immediately.
- The sync engine pushes operations when the app is open and online (§12). It retries with the **same op id**, so a retry can never create a duplicate.
- Each record shows `tersimpan di perangkat` / `tersinkron` / `perlu diperiksa`. A header pill always shows the queue count and the last sync time.
- The **Antrean** page lists pending, failed and conflicting operations. Actions: "Kirim ulang" (retry), view the error, edit and resubmit (as a correction).
- Constraints from the spreadsheet:
  - The app must already be installed or opened, and the user already logged in, before going offline. A first login needs internet.
  - Offline data is bound to the user who created it.
  - Logout is blocked while that user has pending operations.

**Acceptance:** 50 operations survive 2 hours offline, then sync within ≤ 5 minutes of reconnecting with the app open, with no loss and no duplicates (NFK05, M05).

### FK11 — Public information for residents / informasi warga (S)

Routes:

- `/panduan`: a sorting guide per category, with examples ("Masuk organik: sisa makanan, daun…"; "Jangan dicampur: popok, baterai → B3"). The content is MDX in the repo, written by the team.
- `/jadwal`: the service schedule per area (day and time window). The PJ manages it in master data.
- `/hasil`: monthly aggregated results from **validated** data: kg received, kg of compost or products, residue ratio, operating days. No personal data. The page is cached and regenerated hourly.

The pages are public, readable on low-end phones and shareable as links (Open Graph image per page).

**Acceptance:** pages load without login, show no individual records, and `/hasil` equals the corresponding report totals.

### FK12 — Master data and administration (M)

- **PJ** maintains:
  - waste categories (code, name, group, colour token),
  - product types,
  - process types,
  - containers with tare presets,
  - service areas (RT/RW or kelurahan),
  - partners (pengepul, bank sampah, pengangkut, TPA),
  - the service schedule,
  - facility closures.
- **Admin** maintains users (username plus password; email optional), facility memberships with roles, and facilities.
- Master data, facilities and accounts can be **deactivated** at any time. They can be **deleted** only while nothing references them (enforced by `ON DELETE RESTRICT`), so historical records always keep their references; every delete is audited with the deleted values.
- Reference data is cached on devices for offline forms and refreshed on every sync pull.

## 9. Key user flows

### 9.1 Petugas records an intake while offline

1. The petugas opens the installed **SiPilah** app. The header shows `● Offline · 3 di perangkat`.
2. They tap **Terima Sampah** on the home grid.
3. They pick a **category** from large colour tiles, the **area** (defaults to the last used) and the **container** (fills the tare).
4. They type the **gross** weight. The **net** weight appears in large numerals. They choose `Ditimbang`.
5. They tap **Simpan**. A toast shows "Tersimpan di perangkat", the pill becomes `4 di perangkat`, and the form resets for the next load.
6. When the signal returns, the sync engine pushes the operations. The pill turns `✓ Tersinkron 08.42`.

### 9.2 Processing batch across a week boundary

On Friday the petugas starts a composting batch with 300 kg organik, which moves from `bahan` to `proses`. On Sunday the stock count records the WIP. On Wednesday the petugas finishes the batch: compost 120 kg, residue 20 kg, moisture loss 160 kg with reason "susut kadar air". Both weeks' balances reconcile.

### 9.3 Correction

The petugas notices a wrong gross weight on a synced intake and taps **Ajukan koreksi** with a new value and a reason. The PJ sees it in **Validasi → Koreksi** with a before/after diff and approves. The record moves to version 2, an audit row is written, and the reports update.

### 9.4 Weekly review (PJ) and monitoring (DLH)

1. The PJ opens **Validasi** and bulk-validates the week's records, rejecting one suspected duplicate.
2. The PJ opens **Neraca**, sees a selisih of 5,25 kg and opens the term rows to investigate.
3. The PJ exports the CSV.
4. DLH opens the same dashboard read-only and sees the data-quality header (completeness, last sync per device).

## 10. Non-functional requirements

| ID | Requirement | Web implementation | How it's verified |
|---|---|---|---|
| NFK01 Performance | ≥ 95 of 100 metadata saves are accepted by the server in ≤ 3 s; the monthly report renders in ≤ 5 s. Measured at 10 concurrent users, 10.000 transactions, ≥ 5 Mbps and ≤ 100 ms latency. Offline, measure the **local** save confirmation instead. | Indexed queries on `(facility_id, occurred_at)`; aggregate SQL instead of in-JS sums; hosting region Singapore | k6 script (10 VUs) on a seeded DB (`bun run db:seed --transactions 10000`); report-timing log |
| NFK02 Accuracy | Error vs. reference ≤ 0,01 kg for identical input | Integer dekagrams end to end (§7.1); SQL `SUM` on integers | 30 table-driven scenarios in `bun test` (§16.4) |
| NFK03 Access security | 20 of 20 unauthorized scenarios rejected | HTTPS only; server-side guards; per-facility scoping in every query; private RustFS bucket that browsers never reach directly; every photo upload and download passes a permission-checked route handler (§11.4) | Playwright plus route-handler tests (§16.4) |
| NFK04 Usability | ≥ 4 of 5 users finish an intake unaided in ≤ 2 min after ≤ 15 min of introduction (timer starts when the weight is known) | Big tiles, defaults, tare presets, numeric keypad, one screen | Moderated test with 5 candidate users on the same device |
| NFK05 Connectivity | 50 transactions survive 2 hours offline; with the app open after reconnect, all sync in ≤ 5 min with no loss or duplication. Metadata ≤ 50 KB per op; attachments sync separately. | Dexie outbox, idempotent push, persistent-storage request | Playwright `context.setOffline()` plus a real-device run of the 2-hour script |
| NFK06 Backup and recovery | Backup interval ≤ 24 h, RTO ≤ 4 h, RPO (central data) ≤ 24 h; covers DB, attachments, config and permissions | Nightly `pg_dump` plus an `rclone copy` of the RustFS bucket to an **off-site** S3-compatible target on a different machine (§11.3); bucket versioning on; RustFS bucket, users and policies are recreated from a setup script plus `docs/ops/rustfs.md` | A restore drill to a clean DB **and** a fresh RustFS instance, with the duration timed and every `attachment` row matched to an object |
| NFK07 Audit trail | 30 of 30 changes audited; recorders cannot alter the audit | FK09 insert-only audit plus a DB trigger | Tests attempting UPDATE/DELETE as the app role |
| NFK08 Accessibility (new) | WCAG 2.2 AA contrast; touch targets ≥ 48 px (56 px on petugas screens); full keyboard navigation on dashboards; respects `prefers-reduced-motion` | Neo Brutalism tokens chosen for contrast (§15) | `@axe-core/playwright` on key pages; manual check with gloves and in sunlight |
| NFK09 Compatibility (new) | Petugas: Android Chrome (current and previous major), installed PWA. Dashboard: latest Chrome, Edge and Firefox. iOS Safari 17+ is best-effort and must be installed to the home screen. | Progressive enhancement; no Chromium-only API on the critical path | Device matrix in the test plan |
| NFK10 Privacy (new) | No NIK or household addresses; areas at RT/RW level; attachments private; no passwords in IndexedDB | Schema design plus code review checklist | Review before using real data (M08) |

## 11. Architecture and tech stack

### 11.1 Overview

> This text sketch is for engineering only. The course's architecture and DFD figures must be drawn by the team; generative AI is not allowed for visual deliverables.

```
Petugas phone (installed PWA)                 PJ / DLH browser            Warga browser
┌──────────────────────────────────┐         ┌──────────────────┐        ┌──────────────┐
│ React UI (forms, antrean)        │         │ RSC pages        │        │ Static/ISR   │
│   │ write                        │         │ dashboard/report │        │ /panduan     │
│   ▼                              │         └────────┬─────────┘        │ /jadwal      │
│ IndexedDB (Dexie)                │                  │                  │ /hasil       │
│  outbox · ref-cache · lampiran   │                  │                  └──────┬───────┘
│   │ sync engine (foreground)     │                  │                         │
│ Service worker (Serwist):        │                  │                         │
│  app shell + static + fonts      │                  │                         │
└───┬──────────────────────────────┘                  │                         │
    │ HTTPS: /api/sync/* · /api/lampiran/*            │                         │
    │ (photos ≤ 1 MB go through the app)              │                         │
    ▼                                                 ▼                         ▼
┌──────────────────────── Next.js app (App Router, one deployment) ─────────────────────┐
│ proxy.ts (redirects only) → route handlers / server actions / server components       │
│ Better Auth (sessions) → permission guard (role × facility) → Zod validation          │
│ services: sync (idempotency), ledger/stock, mass balance, reports/CSV, audit, files   │
└──────────────────────┬───────────────────────────────────┬────────────────────────────┘
                       ▼                                   ▼ S3 API (PutObject · GetObject)
      PostgreSQL (Drizzle ORM)                    RustFS (self-hosted, S3-compatible)
      data · audit (insert-only)                  private bucket sipilah-lampiran
      attachment metadata                         not reachable from browsers
                       │                                   │
                       └─────────────────┬─────────────────┘
                                         ▼ nightly: pg_dump + rclone copy
                Off-site backup target on another machine (restore drill monthly)
```

### 11.2 Stack and versions

Versions are the latest stable releases on npm as of 30 Nov 2026. Pin exact versions in `bun.lock` at scaffold time.

| Layer | Choice | Version | Why |
|---|---|---|---|
| Runtime and package manager | **Bun** | 1.4.x (1.4.3 installed locally) | Fast install and scripts, built-in test runner (`bun test`), TypeScript scripts with no build step |
| Framework | **Next.js**, App Router, TypeScript | 16.4.x | One app for PWA capture, dashboard, API and public pages; RSC for dashboards; route handlers for sync |
| Styling | **Tailwind CSS** v4 (CSS-first `@theme`) | 4.3.x | Design tokens live in CSS variables, which fits the Neo Brutalism tokens |
| Components | **shadcn/ui** (CLI) on Radix primitives, lucide icons | CLI 4.23.x | Components are copied into the repo, so we own and restyle them |
| Forms and validation | react-hook-form + **Zod** | latest | One schema shared by client and server |
| Offline store | **Dexie** (IndexedDB) + `dexie-react-hooks` | 4.4.x | Reactive queries for the queue UI, transactions, schema versioning |
| Service worker | **Serwist** (`@serwist/next`) | 9.6.x | Precaching and runtime caching for Next.js. Compatibility check in Phase 0 (§17, R12). |
| Database | **PostgreSQL** (Neon, region Singapore) | 16+ | Relational integrity, transactions for audit, aggregate SQL |
| ORM and migrations | **Drizzle ORM** + drizzle-kit, `postgres` driver | 0.45.x | Typed SQL, simple migrations, works under both Bun and Node |
| File storage | **RustFS**, self-deployed, S3-compatible (Apache-2.0), accessed with AWS SDK v3 `@aws-sdk/client-s3` | RustFS 1.0.7 · SDK 3.1181.x | Storage the team controls, with versioning and AWS-style IAM policies. Any S3 client or tool works against it. Only the server talks to it (§11.4). |
| Auth | **Better Auth** (username plugin, Drizzle adapter) | 1.7.x | Self-hosted sessions in our DB; roles live in our `membership` table |
| IDs | UUIDv7 (`uuid`) | latest | Time-sortable IDs generated on the device serve as idempotency keys |
| Charts | shadcn `chart` (Recharts) | — | Restyled to brutal flat bars (§15.6) |
| Dates | `date-fns` + `@date-fns/tz` | latest | WIB period boundaries |
| Lint and format | **Biome** | latest | One fast tool. `next lint` was removed in Next 16. |
| Unit and integration tests | **`bun test`** | built-in | Mass balance, weights, permissions, sync service |
| E2E tests | **Playwright** + `@axe-core/playwright` | latest | Offline simulation, role matrix, accessibility |
| Load tests | **k6** | latest | NFK01 |
| CI | GitHub Actions (`oven-sh/setup-bun`) | — | Lint, typecheck, test and build on every PR |

**Runtime note.** Use `bun run dev` and `bun run build`, which run Next.js with Node under the hood; this is the most compatible setup. `bun --bun next dev` (Bun as the server runtime) is optional and must not be required in production.

### 11.3 Hosting (proposed)

| Concern | Choice | Notes |
|---|---|---|
| App | **Vercel** (Hobby for the course), function region `sin1` | HTTPS out of the box, which service workers require. Preview deploys per PR. |
| Database | **Neon** Postgres, region `aws-ap-southeast-1` (Singapore), pooled connection string | Free tier. Branches for preview and test databases. |
| File storage | **RustFS 1.0.7**, self-deployed with Docker on the team's server. Single node and single volume for the pilot. Buckets: `sipilah-lampiran` (production) and `sipilah-lampiran-dev` (development and preview). | A single node has no redundancy, so the off-site backup is what protects the photos. Deployment settings are in §11.4. |
| Backups | Nightly cron (GitHub Actions or the server's own cron): `pg_dump` plus `rclone copy` of the RustFS bucket → an **off-site** S3-compatible target on a different machine or provider, versioned, with 30-day retention | Must live neither on the RustFS server nor in Neon (M06). The backup job has its own credentials: read-only on RustFS, write-only on the target. |
| Alternative (simpler if you already run the RustFS server) | One server with Docker Compose: Next.js standalone, Postgres, RustFS, Caddy | RustFS then stays on the internal Docker network and is never exposed to the internet. Code is unchanged; only the env config differs (§18 Q4). |

### 11.4 Attachments on RustFS (proof photos)

Photos are stored in a private bucket on a **self-deployed RustFS**, an S3-compatible object store (Apache-2.0; 1.0.7 is the stable release as of 26 Nov 2026). Postgres keeps only the metadata in the `attachment` table.

**Browsers never talk to RustFS.** Every upload and download goes through a permission-checked Next.js route handler, and that handler calls RustFS with `@aws-sdk/client-s3`.

**Why the app proxies photos instead of handing out presigned URLs** (the v0.2 design for AWS S3):

- RustFS supports POST Object form uploads, but its docs don't say it enforces POST-policy conditions such as `content-length-range`. A size limit on the storage side therefore can't be relied on.
- RustFS sets CORS for the whole server through `RUSTFS_CORS_ALLOWED_ORIGINS`, not per bucket.
- Photos are ≤ 1 MB after compression, well below Vercel's 4.5 MB request-body limit, so passing them through the app costs little.
- Keeping RustFS away from browsers means no CORS, no presigned URLs in circulation, and a much smaller attack surface on a self-managed server.

Direct presigned upload can be reconsidered later if a Phase 0 test shows RustFS enforces POST policies.

**Capture and queue (works offline)**

- Capture with `<input type="file" accept="image/*" capture="environment">`.
- Compress on the client to a long edge of ≤ 1280 px and ≤ 300 KB (WebP, or JPEG as a fallback).
- Store the blob in IndexedDB with a device-generated `attachmentId` (UUIDv7) and status `menunggu unggah`.
- Upload starts only **after** the parent record has been accepted by the server, and only while online.

**Upload flow** (`POST /api/lampiran`, multipart: the file plus `{ attachmentId, entityType, entityId, kind, sha256 }`)

1. **Checks.** The server checks, in this order:
   - the session;
   - that the user may write to the entity's facility;
   - that the entity exists and is not cancelled;
   - that the body is ≤ 1 MB, rejecting it from `Content-Length` before reading;
   - the **real** file type from its magic bytes (JPEG `FF D8 FF`; WebP `RIFF….WEBP`). The declared MIME type is never trusted.
   - that the SHA-256 matches.
2. **Store.** The server calls `PutObject` to RustFS with the key below and the `ContentType`. Then, in one DB transaction, it:
   - inserts the `attachment` row;
   - sets the parent's `proof_status` to `bukti lengkap`;
   - writes an audit row.
3. **Idempotent retries.** The same `attachmentId` always maps to the same key.
   - Same SHA-256 and a row that already exists: return OK without uploading again.
   - Different SHA-256: 409 conflict.
   - `PutObject` succeeded but the DB transaction failed: the retry writes the same key again (versioning keeps the earlier copy) and completes the row.
4. **Cleanup on device.** The device deletes its local blob **only after** the server replies 200.

**Reading**

`GET /api/lampiran/[id]` checks the session and the facility permission, then streams the object from RustFS with these headers:

- `Content-Type` taken from the stored metadata;
- `Content-Disposition: inline`;
- `Cache-Control: private, no-store`.

The service worker never caches this route (§12.7).

**Object keys**

`facility/{facilityId}/{entityType}/{entityId}/{attachmentId}.{webp|jpg}`

Keys contain IDs only: no names, plates or other personal data.

**RustFS deployment (pilot)**

| Setting | Value |
|---|---|
| Version | Pin `rustfs/rustfs:1.0.7`, never `latest`. Upgrade deliberately after reading the release notes, and back up before upgrading. |
| Topology | Single node, single volume. The host data directory must be owned by UID `10001`, because the container runs as the non-root `rustfs` user. |
| S3 API (port 9000) | Reachable **only by the app**. On the same server as the app: internal Docker network, not published. If the app stays on Vercel: published behind Caddy with HTTPS on its own subdomain (for example `s3.<domain>`), with strong credentials and rate limiting. |
| Console (port 9001) | Never public. Bind to `127.0.0.1` and reach it over an SSH tunnel or VPN. |
| TLS | Required whenever traffic leaves the host: Caddy with automatic certificates, or RustFS's own `RUSTFS_TLS_PATH` |
| Root credentials | Replace the well-known default `rustfsadmin` via `RUSTFS_ACCESS_KEY` / `RUSTFS_SECRET_KEY`. Root is for administration only and is never used by the app. |
| CORS | Leave `RUSTFS_CORS_ALLOWED_ORIGINS` unset; browsers never call RustFS |
| Addressing and region | Path-style addressing is the RustFS default, so set `S3_FORCE_PATH_STYLE=true`. `S3_REGION` must equal `RUSTFS_REGION` (default `us-east-1`). |
| Versioning | On for `sipilah-lampiran` |
| Public access | No bucket policy grants anonymous access; public access block on. RustFS does not support ACLs, so none are used. |
| Encryption at rest | RustFS supports SSE-S3 and SSE-KMS. Its docs mark the Local/Static key backends as development-only, with Vault or AWS KMS for production. Phase 0 checks whether SSE-S3 works without an external KMS. If it needs one and no Vault is available, the pilot relies on host disk encryption, recorded as a known limitation. |
| Monitoring | An uptime check on the S3 endpoint, plus a disk-usage alert at 80% |

Starting `compose.yml` fragment. Check it against the RustFS Docker guide for the pinned version before use.

```yaml
services:
  rustfs:
    image: rustfs/rustfs:1.0.7
    restart: unless-stopped
    command: /data
    environment:
      RUSTFS_ACCESS_KEY: ${RUSTFS_ROOT_ACCESS_KEY}   # not "rustfsadmin"
      RUSTFS_SECRET_KEY: ${RUSTFS_ROOT_SECRET_KEY}
      # RUSTFS_CORS_ALLOWED_ORIGINS intentionally unset
    volumes:
      - ./rustfs-data:/data                          # chown -R 10001:10001 ./rustfs-data
    ports:
      - "127.0.0.1:9001:9001"                        # console: SSH tunnel only
    # S3 API (9000): not published when the app runs on the same Docker network;
    # otherwise expose it only through Caddy with HTTPS.
```

**Least-privilege access**

- **App key.** A dedicated RustFS user or service account. Its policy allows only `PutObject` and `GetObject` under `facility/*`:

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject"],
      "Resource": ["arn:aws:s3:::sipilah-lampiran/facility/*"]
    }]
  }
  ```

  RustFS's IAM is modelled on the AWS policy language. Phase 0 verifies that the app key **cannot** list the bucket, delete objects or touch other buckets. Without `ListBucket`, a missing key may return 403 instead of 404; treat both as "not found".
- **Backup key.** A separate account with read-only access (`s3:GetObject`, `s3:ListBucket`) on the bucket.
- **Rotation and storage.** Rotate keys each semester. Keep them only in server environment variables, and import the S3 module with `import "server-only"` so keys can never reach the client bundle.

**Setup as code.** A fresh RustFS can be rebuilt from two pieces, and the restore drill (M06) uses both:

- `scripts/storage-setup.ts` (Bun + AWS SDK) creates the bucket and enables versioning. It is safe to re-run.
- `docs/ops/rustfs.md` records, step by step, how users and policies are created in the RustFS Console or admin CLI.

**Configuration** (`.env`):

| Variable | Value |
|---|---|
| `S3_ENDPOINT` | RustFS URL: `http://rustfs:9000` on an internal network, or `https://s3.<domain>` |
| `S3_REGION` | `us-east-1` (must match `RUSTFS_REGION`) |
| `S3_BUCKET` | `sipilah-lampiran` |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | App key |
| `S3_FORCE_PATH_STYLE` | `true` |

The `S3_` prefix avoids the `AWS_*` names that Vercel reserves.

**Local development:** the same `rustfs/rustfs:1.0.7` image in Docker on each developer's machine, using the `sipilah-lampiran-dev` bucket.

**Housekeeping and volume**

- Records whose `proof_status` is still `bukti belum lengkap` after 7 days are listed on the PJ dashboard.
- A weekly script reports RustFS objects that have no `attachment` row. It never auto-deletes them.
- Expected pilot volume is about 5 photos/day × 300 KB × 60 days ≈ 90 MB, which is trivial for one disk.

## 12. Offline and sync design

### 12.1 What works offline

| Works offline (petugas) | Online only |
|---|---|
| Creating intake, batch start/finish, distribution, residue, stock count, loss and issue records; reporting a correction request; viewing own pending and recent records; attachments (queued) | Login, validation, approvals, dashboard, mass balance, reports, CSV, master data, admin. These pages show an "Butuh koneksi internet" state instead of breaking. |

### 12.2 Client storage (Dexie)

| Table | Content |
|---|---|
| `outbox` | `{ opId (UUIDv7), userId, facilityId, deviceId, kind: 'create' \| 'correct' \| 'cancel' \| 'status', entity, entityId, baseVersion?, payload, payloadHash, createdAt, status: 'pending' \| 'syncing' \| 'synced' \| 'rejected' \| 'conflict', attempts, lastError? }` |
| `records` | A local mirror of the user's own recent records (last 14 days) with sync status, used for "Riwayat" offline |
| `ref` | Cached master data (categories, containers, areas, partners, product and process types, open batches, latest stock snapshot) plus `pulledAt` |
| `attachments` | `{ id (UUIDv7), entity, entityId, kind, blob, mime, size, sha256, status: 'menunggu unggah' \| 'mengunggah' \| 'terunggah' \| 'gagal', attempts }`. The blob is deleted only after the server confirms the upload (§11.4). |
| `meta` | `deviceId`, last sync time, schema version |

### 12.3 Push protocol (`POST /api/sync/push`)

1. The client sends up to 50 ops in creation order, plus `deviceId` and its current pending count (used for the "known pending" heartbeat in FK08).
2. The server authenticates the session. On 401, the client keeps the ops and asks the user to log in again.
3. For each op, in its own DB transaction:
   1. Look up `sync_op` by `opId`.
      - **Found with the same hash:** return the stored result. This is the duplicate-safe path.
      - **Found with a different hash:** return `conflict`.
   2. Check permissions for `userId × facilityId`.
   3. Validate the payload with Zod.
   4. Apply the change, update the ledger, write the audit row, and insert into `sync_op`.
   5. Return `accepted` with `serverVersion`, or `rejected` with errors.
4. The client marks an op `synced` **only** on `accepted`. A `rejected` or `conflict` result goes to the Antrean page as `perlu diperiksa`.
5. Attachments upload after their parent op is accepted, through `POST /api/lampiran`, which stores them in RustFS (§11.4).

### 12.4 Pull protocol (`GET /api/sync/pull?since=<cursor>`)

Returns:

- changed master data;
- status changes for the user's records (validated, rejected, delivery confirmations, correction decisions);
- the open-batch list;
- the latest stock snapshot.

### 12.5 Triggers

Sync is triggered by:

- app start;
- the `online` event;
- `visibilitychange` to visible;
- right after each new op;
- every 30 s while online with pending > 0;
- the manual **Sinkronkan** button.

The Background Sync API is used only as a progressive enhancement on Chromium. It is **not** relied on for NFK05, since Safari and Firefox lack it.

### 12.6 Storage durability

- The app calls `navigator.storage.persist()` after login and shows the result and `storage.estimate()` in Settings.
- The SOP requires an **installed** PWA on the operational phone. Installed apps are less likely to be evicted, and on iOS home-screen apps are exempt from Safari's 7-day storage cap.
- At each shift change the petugas checks the queue count, which must be 0 before handing over the phone.
- Logout is blocked while ops are pending.
- A numbered paper **emergency form** is used if the phone dies. It is reconciled later by entering the records through the PJ, never by bulk re-import.

### 12.7 Service worker caching (Serwist)

| Request | Strategy |
|---|---|
| App shell, JS/CSS chunks, fonts (`next/font` self-hosts them), icons | Precache |
| Navigations to `/app/catat/**`, `/app/antrean`, `/app/riwayat` | NetworkFirst, with a 3 s timeout falling back to the cached shell |
| Other `/app/**` navigations | NetworkFirst, with the offline page as fallback |
| `/api/sync/**`, `/api/lampiran/**`, `/api/laporan/**`, `/api/auth/**` | **NetworkOnly**. Business data is never served from the HTTP cache. || Public pages | StaleWhileRevalidate |

When a new service worker is waiting, show "Versi baru tersedia — Muat ulang". **Never auto-reload** while a form is dirty.

## 13. Data model

All tables have:

- `id uuid` (UUIDv7 from the client for transactional records; server-generated otherwise);
- `created_at`, `updated_at`;
- `facility_id` where applicable.

Transactional tables also have:

- `occurred_at`, `received_at`;
- `recorded_by`;
- `validation_status`, `validated_by`, `validated_at`;
- `version int`;
- `cancelled_at`, `cancel_reason`;
- `source_op_id`.

Weights are `integer` dekagrams (`*_dag`).

| Table | Key columns | Notes |
|---|---|---|
| `user`, `session`, `account`, `verification` | Managed by Better Auth; `user.username`, `user.is_admin` | Passwords are hashed by Better Auth |
| `facility` | code, name, address, kelurahan, active | |
| `membership` | user_id, facility_id, role (`petugas` \| `penanggung_jawab` \| `pemantau_dlh`), active | Unique on (user, facility) |
| `device` | id, user_id, label, last_seen_at, last_sync_at, reported_pending | Feeds the "known pending" header |
| `waste_category` | code, name, group (`organik` \| `anorganik` \| `residu` \| `b3`), color_token, sort, active | |
| `product_type` / `process_type` | name, active | For example kompos, cacahan PET; pengomposan, pencacahan |
| `container` | name, tare_dag, active | Tare presets |
| `service_area` | facility_id, name (RT/RW or kelurahan), active | No household data |
| `partner` | facility_id, name, type (`pengepul` \| `bank_sampah` \| `pengangkut` \| `tpa`), contact?, active | |
| `intake` | service_area_id, category_id, container_id?, gross_dag, tare_dag, **net_dag** (generated: gross − tare), method, note, dup_flag | CHECK `tare_dag ≤ gross_dag`, `tare_dag ≥ 0` |
| `batch` | process_type_id, started_at, ended_at?, status (`berjalan` \| `selesai` \| `dibatalkan`) | |
| `batch_input` | batch_id, category_id, weight_dag | |
| `batch_output` | batch_id, kind (`produk` \| `residu`), product_type_id?, weight_dag, method | Internal movement only |
| `distribution` | product_type_id, weight_dag, partner_id, delivery_status, received_weight_dag?, confirmed_at?, proof_status | Leaves the facility |
| `residue_shipment` | weight_dag, partner_id (TPA/pengangkut), staff_name, vehicle?, delivery_status, proof_status | Leaves the facility |
| `loss_record` | weight_dag, reason (NOT NULL), batch_id? | Never auto-created |
| `stock_count` / `stock_count_line` | counted_at; lines: bucket, category_id? / product_type_id?, weight_dag, method | Physical stock (stok opname) |
| `issue` / `issue_event` | type, occurred_at, impact, severity, pic_user_id, status, resolution_action?, resolved_at? / from_status, to_status, note, actor, at | CHECK: `selesai` ⇒ action and resolved_at NOT NULL |
| `correction_request` | entity_type, entity_id, base_version, proposed (jsonb), reason, requested_by, status (`menunggu` \| `disetujui` \| `ditolak` \| `konflik`), decided_by?, decided_at?, decision_note? | |
| `attachment` | id (UUIDv7 from the device), facility_id, entity_type, entity_id, kind (`bukti_serah_terima` \| `bukti_residu` \| `foto_kendala`), **object_key** (unique), mime, size_bytes, sha256, uploaded_by, uploaded_at | Metadata only; the bytes live in the private RustFS bucket (§11.4). A row exists only once the object has been stored. |
| `audit_log` | bigserial id, facility_id, entity_type, entity_id, action, before (jsonb), after (jsonb), reason?, actor_user_id, op_id?, at | **Insert-only** (trigger plus grants) |
| `sync_op` | op_id (PK), user_id, device_id, payload_hash, result (jsonb), received_at | Idempotency ledger |
| `service_schedule` | facility_id, service_area_id, weekday, start_time, end_time, note | For `/jadwal` |
| `facility_closure` | facility_id, date, reason | Defines operating days |

**Indexes:** `(facility_id, occurred_at)` on every transactional table; `(facility_id, validation_status)`; `audit_log (entity_type, entity_id)`.

**Stock view:** a SQL view or function computes book stock per bucket from movements. The mass balance query (§7.4) is one SQL statement per period.

## 14. Routes and API

Routes are user-facing and in Indonesian; code identifiers are in English.

| Route | Who | Offline | Purpose |
|---|---|:-:|---|
| `/` | public | ✓ | Landing page: what SiPilah is, links to the guide, schedule and results, and staff login |
| `/panduan`, `/panduan/[kategori]` | public | ✓ | Sorting guide (MDX) |
| `/jadwal` | public | ✓ | Service schedule |
| `/hasil` | public | — | Monthly aggregated results (ISR, 1 h) |
| `/masuk` | anon | — | Login (username + password) |
| `/app` | auth | ✓ | Role-based redirect: petugas → `/app/catat`, PJ → `/app/ringkasan`, DLH → `/app/ringkasan` |
| `/app/catat` | petugas, PJ | ✓ | Home grid: Terima, Olah, Salurkan, Residu, Stok Opname, Kendala |
| `/app/catat/terima` | petugas, PJ | ✓ | FK02 form |
| `/app/catat/olah`, `/app/catat/olah/[id]/selesai` | petugas, PJ | ✓ | FK03 start and finish a batch |
| `/app/catat/salur` | petugas, PJ | ✓ | FK04 |
| `/app/catat/residu` | petugas, PJ | ✓ | FK05 |
| `/app/catat/stok-opname` | petugas, PJ | ✓ | Physical stock count |
| `/app/catat/kendala` | petugas, PJ | ✓ | FK07 report |
| `/app/antrean` | petugas, PJ | ✓ | FK10 queue |
| `/app/riwayat`, `/app/riwayat/[id]` | petugas, PJ | ✓ (own, 14 days) | Records plus "Ajukan koreksi" |
| `/app/ringkasan` | PJ, DLH | — | Dashboard (FK08) |
| `/app/validasi` (tabs: Transaksi · Koreksi · Konflik) | PJ | — | FK09 |
| `/app/neraca` | PJ, DLH | — | FK06 |
| `/app/kendala`, `/app/kendala/[id]` | PJ (DLH read) | — | FK07 board and detail |
| `/app/laporan` | PJ, DLH | — | Weekly and monthly recap plus CSV |
| `/app/audit` | PJ, DLH, admin | — | Audit viewer |
| `/app/master/*` | PJ | — | FK12 master data |
| `/app/admin/*` | admin | — | Users, memberships, facilities |
| `/app/pengaturan` | auth | ✓ | Device info, storage status, logout, app version |
| `/~offline` | — | ✓ | Fallback page |

| API | Method | Notes |
|---|---|---|
| `/api/auth/[...all]` | * | Better Auth handler |
| `/api/sync/push` | POST | §12.3; batches of up to 50 ops |
| `/api/sync/pull` | GET | §12.4 |
| `/api/lampiran` | POST | Multipart upload (≤ 1 MB). Checks permission, real file type and checksum, then `PutObject` to RustFS, then writes metadata, `proof_status` and an audit row (§11.4). Idempotent on `attachmentId`. |
| `/api/lampiran/[id]` | GET | Permission check, then streams the object from RustFS (`Cache-Control: private, no-store`) |
| `/api/laporan/ekspor` | GET | `?jenis=mingguan\|bulanan&mulai=…&fasilitas=…` → CSV |

Online-only mutations (validation, approvals, master data, admin) use **server actions**. Each calls the same permission guard and audit service as the sync path.

## 15. Design system: Neo Brutalism

### 15.1 Principles

1. **Structure is visible.** Every surface has a solid ink border (2–3 px). No soft greys hiding edges.
2. **Hard shadows, no blur.** Offset shadows (`4px 4px 0 0 ink`) give depth. No gradients, glass or blur.
3. **Flat, saturated blocks of colour that mean something.** Colour encodes waste category and status, but always comes **with a text label and/or icon** (WCAG 1.4.1).
4. **Chunky, confident type.** Big bold headings and huge numbers. A weight is the hero of the screen.
5. **Physical interactions.** Buttons press into the page on hover and active: they translate while the shadow collapses.
6. **Function first.** Petugas work outdoors in sunlight wearing gloves. High contrast and large targets are requirements, not style.

### 15.2 Colour tokens

Black text sits on every coloured fill. Contrast is computed against ink `#0B0B0B`; all pairs are ≥ 4.5:1.

| Token | Hex | Use |
|---|---|---|
| `ink` | `#0B0B0B` | Text, borders, shadows |
| `paper` | `#FFFBEB` | App background (warm off-white) |
| `card` | `#FFFFFF` | Cards and inputs |
| `primary` | `#22C55E` | Primary actions, "tersinkron", "tervalidasi" |
| `secondary` | `#FACC15` | Secondary actions, "tersimpan di perangkat", highlights |
| `accent` | `#60A5FA` | Info, links on fills, "menunggu validasi" |
| `destructive` | `#EF4444` | Destructive actions, "perlu diperiksa", "ditolak". Use as a **fill with ink text**; for red text on paper use `#B91C1C`. |
| `muted` | `#F4EFE1` | Subtle panels, disabled fills |
| `muted-foreground` | `#3F3F46` | Secondary text (≈10:1 on paper) |
| `ring` | `#2563EB` | Focus outline (≥ 3:1 against paper and white) |

**Waste category palette** (`color_token` in master data; ink text on every fill):

| Category group | Token | Hex | Icon (lucide) |
|---|---|---|---|
| Organik | `cat-organik` | `#4ADE80` | `Leaf` |
| Plastik | `cat-plastik` | `#60A5FA` | `Recycle` |
| Kertas/kardus | `cat-kertas` | `#FDE047` | `Newspaper` |
| Logam | `cat-logam` | `#CBD5E1` | `Wrench` |
| Kaca | `cat-kaca` | `#5EEAD4` | `GlassWater` |
| Residu | `cat-residu` | `#F87171` | `Trash2` |
| B3 | `cat-b3` | `#FB923C` | `TriangleAlert` |

**Issue status:**

- `dilaporkan`: `#F9A8D4`
- `diverifikasi`: `#60A5FA`
- `ditangani`: `#FACC15`
- `selesai`: `#22C55E`

### 15.3 Typography

| Role | Font (via `next/font/google`, self-hosted so it works offline) | Usage |
|---|---|---|
| Display and headings | **Space Grotesk** 700 | Page titles, card titles, buttons; tight tracking (`-0.02em`) |
| Body | **DM Sans** 400/500/700 | Text, labels, tables |
| Numbers and IDs | **Space Mono** 700 | Weights (`1.234,56 kg`), record IDs, timestamps; tabular |

Scale:

- Base text is 16 px. **Inputs are never below 16 px**, which prevents iOS zoom.
- Petugas forms use 18 px labels and a **40–48 px net-weight display**.
- Headings: `text-2xl`/`text-3xl` on mobile, `text-4xl` on desktop.

### 15.4 Shape, border, shadow, motion

| Token | Value |
|---|---|
| `--radius` | `0.375rem` (6 px) for cards, buttons and inputs; **0** for tables and badges |
| Border | `2px` on controls; `3px` on cards, dialogs and the app header |
| `shadow-brutal-sm` | `2px 2px 0 0 var(--ink)` |
| `shadow-brutal` | `4px 4px 0 0 var(--ink)` |
| `shadow-brutal-lg` | `8px 8px 0 0 var(--ink)` (dialogs, hero cards) |
| Press | hover: `translate(2px,2px)` + `shadow-brutal-sm`; active: `translate(4px,4px)` + no shadow; 100 ms |
| Focus | `outline: 3px solid var(--ring); outline-offset: 2px` on every focusable element |
| Reduced motion | Translations disabled under `prefers-reduced-motion` |
| Overlay | `ink / 40%`, no blur |
| Public pages | Optional paper background with a subtle 24 px ink grid at 6% opacity |

### 15.5 Tailwind v4 + shadcn theme (`src/app/globals.css`)

Starting point; adjust after the style-guide review.

```css
@import "tailwindcss";
@import "tw-animate-css";

:root {
  --radius: 0.375rem;
  --ink: #0b0b0b;
  --paper: #fffbeb;

  --background: var(--paper);
  --foreground: var(--ink);
  --card: #ffffff;
  --card-foreground: var(--ink);
  --popover: #ffffff;
  --popover-foreground: var(--ink);
  --primary: #22c55e;
  --primary-foreground: var(--ink);
  --secondary: #facc15;
  --secondary-foreground: var(--ink);
  --muted: #f4efe1;
  --muted-foreground: #3f3f46;
  --accent: #60a5fa;
  --accent-foreground: var(--ink);
  --destructive: #ef4444;
  --destructive-foreground: var(--ink);
  --border: var(--ink);
  --input: var(--ink);
  --ring: #2563eb;

  --chart-1: #22c55e;
  --chart-2: #60a5fa;
  --chart-3: #facc15;
  --chart-4: #f87171;
  --chart-5: #fb923c;

  --sidebar: #ffffff;
  --sidebar-foreground: var(--ink);
  --sidebar-primary: #22c55e;
  --sidebar-primary-foreground: var(--ink);
  --sidebar-accent: #facc15;
  --sidebar-accent-foreground: var(--ink);
  --sidebar-border: var(--ink);
  --sidebar-ring: #2563eb;
}

@theme inline {
  --color-ink: var(--ink);
  --color-paper: var(--paper);
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-card: var(--card);
  --color-card-foreground: var(--card-foreground);
  --color-popover: var(--popover);
  --color-popover-foreground: var(--popover-foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--accent);
  --color-accent-foreground: var(--accent-foreground);
  --color-destructive: var(--destructive);
  --color-destructive-foreground: var(--destructive-foreground);
  --color-border: var(--border);
  --color-input: var(--input);
  --color-ring: var(--ring);
  /* chart-* and sidebar-* follow the same pattern */

  --color-cat-organik: #4ade80;
  --color-cat-plastik: #60a5fa;
  --color-cat-kertas: #fde047;
  --color-cat-logam: #cbd5e1;
  --color-cat-kaca: #5eead4;
  --color-cat-residu: #f87171;
  --color-cat-b3: #fb923c;

  --radius-sm: calc(var(--radius) - 2px);
  --radius-md: var(--radius);
  --radius-lg: calc(var(--radius) + 2px);

  --shadow-brutal-sm: 2px 2px 0 0 var(--ink);
  --shadow-brutal: 4px 4px 0 0 var(--ink);
  --shadow-brutal-lg: 8px 8px 0 0 var(--ink);

  --font-sans: var(--font-dm-sans);
  --font-heading: var(--font-space-grotesk);
  --font-mono: var(--font-space-mono);
}

@layer base {
  * { @apply border-border; }
  body { @apply bg-background text-foreground font-sans antialiased; }
  h1, h2, h3, h4 { @apply font-heading font-bold tracking-tight; }
  :focus-visible { outline: 3px solid var(--ring); outline-offset: 2px; }
}
```

Dark mode is **out of scope for v1**. Do not add a `.dark` block until it is designed; brutal palettes need their own dark tokens.

### 15.6 Component rules (restyled shadcn)

Every `components/ui/*` file is edited in place after `shadcn add`. Example `Button` variants:

```ts
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md border-2 border-ink font-heading font-bold shadow-brutal transition-transform duration-100 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-brutal-sm active:translate-x-[4px] active:translate-y-[4px] active:shadow-none disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none motion-reduce:hover:translate-x-0 motion-reduce:hover:translate-y-0 [&_svg]:size-5",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        neutral: "bg-card text-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        ghost: "border-transparent shadow-none hover:translate-x-0 hover:translate-y-0 hover:bg-muted",
      },
      size: {
        default: "h-11 px-4 text-sm",
        sm: "h-9 px-3 text-xs",
        lg: "h-14 px-6 text-base", // petugas primary actions
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);
```

| Component | Brutal treatment |
|---|---|
| Card | `bg-card border-3 border-ink shadow-brutal rounded-md`; the header gets a colored band (`bg-secondary border-b-3`) when it labels a category or status |
| Input, Select, Textarea | `h-12 border-2 border-ink bg-white text-lg`; focus adds `shadow-brutal-sm` plus the ring; error state uses a `bg-destructive/15` fill, a red text message and an icon |
| Badge | Square corners, `border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase`, colour by status or category, always with text |
| Table | Header row `bg-ink text-paper font-heading`; 2 px row borders; numbers right-aligned in Space Mono |
| Dialog, Sheet, Drawer | `border-3 shadow-brutal-lg`; on mobile use a **Drawer** (bottom sheet) for forms and confirmations |
| Tabs | Active tab filled (`bg-secondary`) with a shadow; inactive tabs white; tabs sit on a 3 px baseline |
| Toast (Sonner) | Bordered card with a hard shadow, coloured left block per type |
| Chart | Flat fills from the category palette, **2 px ink stroke** on bars, no gradients, dashed gridlines at `ink/20`, Space Mono axis labels |
| Sidebar (desktop) | White with a 3 px right border; the active item is a filled block with a shadow |

### 15.7 Product-specific components

| Component | Spec |
|---|---|
| `SyncStatusPill` | Always in the app header. States: `● Online · ✓ 08.42` (green), `● Offline · 4 di perangkat` (yellow), `⚠ 2 perlu diperiksa` (red). Tapping it opens `/app/antrean`. |
| `WeightInput` | `inputMode="decimal"`, accepts `,` or `.`, ≤ 2 decimals, attached "kg" block, Space Mono 28 px. Used for gross and tare; the net weight is a 48 px read-only display. |
| `CategoryPicker` | A 2-column grid of colour tiles (≥ 64 px tall) with icon and name. The selected tile is pressed in (translated, no shadow, with a check). |
| `MethodToggle` | Segmented `Ditimbang \| Perkiraan`; the selected segment is filled. |
| `ActionTile` | Home-grid tile: big icon and label, coloured fill, `shadow-brutal-lg` |
| `MassBalanceCard` | Signed rows (`+`, `−`) in Space Mono; the selisih sits in a `bg-secondary` block, or a red block if \|selisih\| exceeds a threshold set by the PJ |
| `DataQualityBar` | Operating days · coverage · completeness · last sync per device · known pending |
| `StatusTimeline` | The issue status history as stacked bordered steps |
| `OfflineNotice` | A full-width yellow banner on online-only pages: "Halaman ini butuh koneksi internet." |

A **`/app/gaya` style-guide page** (development builds only) shows every token and component, and is the reference for design review.

**Reference:** neobrutalism.dev publishes shadcn-compatible Neo Brutalism components. Use it for inspiration only; our tokens in `globals.css` are the source of truth.

### 15.8 Copy guidelines (Bahasa Indonesia)

- Use short imperative verbs on buttons: **Simpan**, **Kirim ulang**, **Ajukan koreksi**, **Validasi**, **Selesaikan**.
- Numbers use `id-ID` formatting (`1.234,56 kg`). Times use WIB 24-hour format with a dot (`08.42`). Dates are short (`Sen, 30 Nov 2026`).
- Errors say what to do: "Tara lebih besar dari berat kotor. Periksa angka timbangan."
- Never say "real-time" in report headers. Say "Data per 08.42 WIB · 2 perangkat belum sinkron sejak kemarin".

## 16. Execution plan

### 16.1 Workstreams

Assign one owner per workstream at kickoff. Everyone reviews each other's PRs.

| Workstream | Owns |
|---|---|
| **WS-A: Capture and offline** | PWA (manifest, Serwist), Dexie, sync engine, petugas forms, Antrean, Riwayat |
| **WS-B: Server and data** | Drizzle schema and migrations, Better Auth, permission guard, sync API, ledger and mass balance SQL, audit, reports/CSV, backups |
| **WS-C: Experience and public** | Design system and style guide, dashboard UI and charts, warga pages and content, usability test, SOP and training material |

### 16.2 Timeline

Weeks assume kickoff on **Mon 30 Nov 2026**. Shift the dates once the course deadline is confirmed (§18 Q2).

| Phase | Weeks | Deliverables | Exit criteria |
|---|---|---|---|
| **0: Foundations** | W1 (30 Nov–6 Dec) | Repo, CI, scaffold (§19.2); tokens and restyled base components; `/app/gaya`; schema v1, migrations and seed; Better Auth with 3 roles plus admin; Vercel and Neon deploy; RustFS deployed (pinned 1.0.7, TLS, console not public), bucket with versioning, app and backup keys with least-privilege policies, **RustFS spike** (IAM policy denies list/delete; SSE behaviour) (§11.4); manifest, icons and Serwist offline shell; **PWA spike** (install on Android, reload offline) | HTTPS deploy is installable; login works for each role; offline shell loads; Serwist/Next 16 build confirmed or the fallback chosen |
| **1: Capture MVP** | W2–W3 (7–20 Dec) | Dexie outbox, push/pull API with idempotency; FK02 intake end to end; Antrean and status pill; FK05, FK04, FK03, stock count, loss; attachment queue uploading through `/api/lampiran` to RustFS; master data pulled to the device | **M01** demo on synthetic data; **M05** offline test passes on a real phone |
| **2: Control and insight** | W4–W5 (21 Dec–3 Jan) | Validation inbox (bulk); corrections and conflicts; audit log and trigger; FK07 issue board; FK06 neraca; FK08 dashboard, recap and CSV; DLH read-only; data-quality header | **M02, M03, M04** test suites green |
| **3: Public and hardening** | W6 (4–10 Jan) | FK11 pages and content; axe checks; k6 load on 10k transactions; backup job (DB dump + `rclone copy` of RustFS) and **restore drill** onto a fresh RustFS; 20-scenario security run; usability test with 5 users; SOP (shift checklist, emergency form) and a 15-minute training deck | **M06, M07** evidence; evidence pack (§16.5) complete |
| **4: Pilot** | After **M08** approval | Baseline of 14 operating days (existing or paper records, same fields; can start during Phases 2–3 once the site is confirmed), then a 14-operating-day pilot, then evaluation | S2–S6 reported for baseline vs. pilot with equal coverage; findings in the final report |

**If the course deadline comes before a full pilot,** run a short field trial of 3–5 operating days, or a simulation with synthetic data. State this explicitly as a limitation, and keep the 14 + 14-day plan as future work.

### 16.3 Definition of Done (per feature)

- Typed end to end with no `any` on domain data. Shared Zod schemas are used on both client and server.
- The server-side permission guard is in place and has a negative test.
- Every mutation writes audit rows in the same transaction.
- Petugas features work offline and show their sync status.
- Weights use the `dag` helpers and contain no floating-point arithmetic.
- UI follows §15: tokens only, no ad-hoc colours or shadows. Indonesian copy. Touch targets ≥ 48 px.
- No axe violations on the page.
- Tests pass in CI (`bun test`, Playwright for flows). The PR is reviewed by another member.

### 16.4 Test plan highlights

**NFK02: 30 calculation scenarios.** Table-driven fixtures in `tests/fixtures/mass-balance.ts`; the expected values are computed by hand.

| Group | Scenarios |
|---|---|
| Normal intakes | 3 |
| Tare edge cases (tare = gross, tare = 0) | 3 |
| Minimum-step values (0,01 kg) | 2 |
| Batch spanning periods | 4 |
| Partial distribution | 3 |
| Cancelled records excluded | 3 |
| Approved corrections | 3 |
| Recorded losses | 3 |
| Missing physical stock count (balance not computed) | 2 |
| Zero intake (ratio not computed) | 2 |
| Pending records excluded from recap | 2 |
| **Total** | **30** |

**NFK03: 20 unauthorized-access scenarios** (Playwright + API tests):

| # | Actor | Attempt | Expected |
|---|---|---|---|
| 1 | Anonymous | Open `/app` | Redirect to `/masuk` |
| 2 | Anonymous | `POST /api/sync/push` | 401 |
| 3 | Anonymous | `GET /api/laporan/ekspor` | 401 |
| 4 | Anonymous | `GET /api/lampiran/[id]` | 401 |
| 5 | Petugas | Validate a record | 403 |
| 6 | Petugas | Approve a correction | 403 |
| 7 | Petugas | Export CSV | 403 |
| 8 | Petugas | Edit master data | 403 |
| 9 | Petugas | Push an op for another facility | Rejected |
| 10 | Petugas | Open another facility's record by direct URL | 404 |
| 11 | Petugas | Cancel a validated record directly | 403 (must request) |
| 12 | Petugas | Upload a photo to another facility's record via `/api/lampiran` | 403 |
| 13 | PJ (facility A) | Validate a facility B record | 403 |
| 14 | PJ (facility A) | Read facility B's report | 403 |
| 15 | Anonymous | Call the RustFS S3 endpoint or console directly, from outside the server | Unreachable, or 403 AccessDenied |
| 16 | DLH | Push any op | 403 |
| 17 | DLH | Approve a correction | 403 |
| 18 | DLH | Open a non-granted facility | 403 |
| 19 | DLH | Download an attachment of a non-granted facility | 403 |
| 20 | Revoked user | Sync pending offline ops | Rejected, marked `perlu diperiksa` |

Two related checks have their own suites: closing an issue without an action or date (422) is tested under FK07, and modifying `audit_log` as the app DB role is tested under NFK07.

**NFK05 / M05: offline.**

- Playwright `context.setOffline(true)` → create 50 ops → reload the app while offline → reconnect → assert 50 server rows and 0 duplicates.
- Replay the same push twice.
- Run once on a real Android phone for 2 hours.
- Also cover a full-storage simulation and a session that expires while offline.

**NFK07: 30 audited changes** across create, validate, reject, correction approve/reject, cancel, delivery confirmation and issue transitions. Then attempt to modify the audit as the app DB role.

### 16.5 Gate evidence pack (M01–M08)

| Gate | Covers | Evidence to collect | Phase |
|---|---|---|---|
| **M01: Complete material flow** | FK02–FK05 | Demo video and test log: normal, partial and cancelled flows; stock leaves once | 1 |
| **M02: Mass balance and quality** | FK06, FK09; NFK02 | 30-scenario report (≤ 0,01 kg), validation and idempotency logs, stock reconciliation | 2 |
| **M03: Issues and evaluation** | FK07–FK08 | Issue status tests; report and CSV totals match the source; no draft/valid mixing | 2 |
| **M04: Access and audit** | FK01, FK09; NFK03, NFK07 | 20/20 rejection log; 30/30 audit log; proof of HTTPS and per-facility scoping | 2 |
| **M05: Offline and sync** | FK10; NFK05 | Offline test report (automated + real device), conflict, full storage, expired session | 1 |
| **M06: Recovery** | NFK06 | Backup job logs (DB dump + `rclone copy` to the off-site target); a restore drill to a clean DB and a fresh RustFS (setup script, then copy back), with the RTO timed and every `attachment` row matched to an object | 3 |
| **M07: Response and usability** | NFK01, NFK04 | k6 report; usability sessions (≥ 4/5 in ≤ 2 min) | 3 |
| **M08: Site and data readiness** | Constraints; Module 1.4 | Survey notes, PJ/DLH approval, device and scale inventory, data-use agreement, SOP | Before pilot |

**Real data is used only after M08.** Until then, everything runs on synthetic seed data.

## 17. Risks and mitigations

R1–R10 adapt the spreadsheet's risk table (3.1) to the PWA. R11–R14 are new.

| # | Risk | Mitigation in this product | Linked |
|---|---|---|---|
| R1 | Connection drops or sync is delayed | Outbox first; visible queue count and last sync; foreground triggers (§12.5); op is marked synced only after server acceptance | FK10, NFK05 |
| R2 | Phone lost or broken, battery dead, storage full, site data cleared **before** sync | Installed PWA + `storage.persist()`; queue check at shift change; logout blocked while pending; numbered emergency paper form; storage warning when quota < 10% | FK10, SOP |
| R3 | Wrong weight, tare, unit, category or method entered; scale not checked | Validation (§7.1), tare presets, live net display, method flag, PJ validation, approved corrections only | FK02–FK05, NFK02 |
| R4 | Re-sends duplicate a transaction, or a correction overwrites a newer version | UUIDv7 op id + `sync_op` ledger; payload hash; `base_version` conflicts go to the PJ | FK09–FK10, NFK07 |
| R5 | Mass balance wrong (open batch, internal transfer, physical vs. book stock, residue counted twice) | Bucket model (§7.3); outputs counted only when goods leave; unexplained selisih shown; no auto-filled losses | FK03–FK06, M02 |
| R6 | Unauthorized access, shared accounts, lost device, exposed proof | Individual accounts; server guards per facility; private RustFS bucket that browsers can't reach, so every photo read and write passes a permission check; screen lock in SOP; no passwords offline | FK01, NFK03 |
| R7 | Central service slow or down; backup can't be restored | Local queue keeps working; photos stay queued on the device if RustFS or the API is unreachable; nightly DB + RustFS backup to an off-site target; bucket versioning; restore drill; Singapore region | NFK01, NFK06, M06 |
| R8 | Proof missing or recipient never confirms | Separate delivery and proof statuses; late proof upload; no "recycled" claims from handover | FK04, FK05, FK08 |
| R9 | Staff, PIC, devices, budget or site not ready; issues never acted on | M08 gate before real data; issue flow requires PIC, action and date; training plus a 15-minute introduction | FK07, NFK04, M08 |
| R10 | Incomplete data read as "real-time", or the app credited with reducing TPA load | Data-quality header; validated-only recaps; no ratio when intake = 0; equal-coverage comparison; wording rules (§15.8) | FK08 |
| R11 | **iOS/Safari limits**: eviction of non-installed sites, no Background Sync | Android Chrome is the primary petugas device; iOS only if installed; no reliance on Background Sync | NFK09 |
| R12 | **Serwist + Next.js 16 build compatibility** (Turbopack is the default bundler) | Phase 0 spike. If the plugin needs webpack, build with `next build --webpack`. Fallback: a hand-written `public/sw.js` following the Next.js PWA guide. | §11.2 |
| R13 | **Course time box**: the 14 + 14-day pilot may not fit the semester | Start the baseline during Phases 2–3 once the site is confirmed; otherwise run a short trial or simulation and state it as a limitation | §16.2 |
| R14 | **Spreadsheet inconsistency**: 2.3, 2.4 and 3.1 still describe Alternative C | Update the documents per §4 before submission | §4 |
| R15 | **Self-hosted storage**: the RustFS server goes down or its disk fails (single node, no redundancy); misconfiguration (API or console exposed, default `rustfsadmin` credentials); leaked keys; the team becomes the ops team | Pinned version and backup before upgrades; TLS; console only via SSH tunnel; default credentials replaced; app key limited to Put/Get on `facility/*` with no List or Delete; keys server-only (`import "server-only"`); uptime and disk alerts; nightly off-site backup plus restore drill; the device queue absorbs outages; test #15 in §16.4 | §11.4, NFK03, NFK06 |

## 18. Open questions

| # | Question | Owner | Needed by |
|---|---|---|---|
| Q1 | Which TPS 3R is the pilot site? Is it active, with a scale, staff and willingness to participate (M08)? | Team + DLH/manager | Before Phase 4; ideally W3 so the baseline can start |
| Q2 | When is the course deadline, and does it require real pilot data or is a simulation acceptable? | Team (ask lecturer/assistant) | W1 |
| Q3 | What phones will staff use: Android, iOS, shared or personal? | Site PJ | W2 |
| Q4 | Where does RustFS run, and can the same server also host the app and Postgres (the simpler, safer option in §11.3)? If the app stays on Vercel + Neon, is that acceptable to campus or DLH? | Team + DLH | W1 |
| Q5 | What categories, products and processes does the site actually use (kompos, cacah plastik, maggot, …)? What containers and tare weights? | Site PJ | W2 (seed data) |
| Q6 | Must the PJ validate every record, or is daily bulk validation with spot checks acceptable? | Site PJ | W4 |
| Q7 | Who owns the warga content (guide text, schedule) and who approves it? | WS-C + site PJ | W5 |
| Q8 | Data ownership, sharing permission with DLH, and retention period | PJ + DLH | Before real data (M08) |
| Q9 | Should spreadsheet 2.3 be re-weighted, or should a written justification for choosing A be added? | Team | Before submission |
| Q10 | Who operates the RustFS server (updates, disk and uptime alerts, backups)? Where is the off-site backup target? | Team (WS-B) | W1 |

## 19. Appendix

### 19.1 Glossary

| Indonesian (UI) | Code name | Meaning |
|---|---|---|
| TPS 3R | `facility` | Neighbourhood waste facility for Reduce-Reuse-Recycle |
| TPA Jatibarang | `partner` (type `tpa`) | Semarang's final disposal site (landfill) |
| DLH | `pemantau_dlh` | Dinas Lingkungan Hidup (city environment agency) |
| Petugas | `petugas` | Facility staff who record and process |
| Penanggung jawab (PJ) | `penanggung_jawab` | Facility manager or coordinator |
| Penerimaan | `intake` | Waste received at the facility |
| Pengolahan / batch | `batch` | A processing run (composting, shredding, …) |
| Penyaluran | `distribution` | Product handed to pengepul or bank sampah |
| Pengepul / bank sampah | `partner` | Recyclable buyers / community waste banks |
| Residu | `residue_shipment` | Leftover waste sent to TPA |
| Susut / kehilangan | `loss_record` | Mass loss with a reason (for example moisture) |
| Stok opname | `stock_count` | Physical stock count |
| Neraca massa | mass balance | §7.4 |
| Selisih | discrepancy | The unexplained difference in the mass balance |
| Kendala | `issue` | An operational problem |
| Tara / berat kotor / berat bersih | `tare_dag` / `gross_dag` / `net_dag` | Container weight / gross / net |
| Ditimbang / perkiraan | `method` | Weighed / estimated |
| Antrean | outbox | Device sync queue |

### 19.2 Scaffold commands

```bash
# In D:\colleges\smart-city\sipilah (this folder). create-next-app accepts a folder that only contains docs/.
bun create next-app@latest . --ts --tailwind --app --src-dir --import-alias "@/*" --use-bun
bunx --bun shadcn@latest init
bunx --bun shadcn@latest add button card input label textarea select badge table tabs dialog drawer sheet sonner chart dropdown-menu separator skeleton checkbox radio-group toggle-group alert progress sidebar

bun add drizzle-orm postgres better-auth zod react-hook-form @hookform/resolvers dexie dexie-react-hooks uuid date-fns @date-fns/tz @serwist/next @aws-sdk/client-s3 server-only
bun add -d drizzle-kit serwist @biomejs/biome @playwright/test @axe-core/playwright
```

`package.json` scripts (target):

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "biome check .",
    "typecheck": "tsc --noEmit",
    "test": "bun test",
    "e2e": "playwright test",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate",
    "db:seed": "bun run scripts/seed.ts",
    "db:backup": "bun run scripts/backup.ts"
  }
}
```

### 19.3 Proposed repository layout

```
sipilah/
├─ docs/
│  ├─ PRD.md                      ← this document
│  └─ ops/rustfs.md               # RustFS deployment, users/policies, backup and restore steps
├─ src/
│  ├─ app/
│  │  ├─ (public)/                # /, /panduan, /jadwal, /hasil
│  │  ├─ (auth)/masuk/
│  │  ├─ app/                     # authenticated shell (/app/**)
│  │  │  ├─ catat/  antrean/  riwayat/  ringkasan/  validasi/
│  │  │  ├─ neraca/  kendala/  laporan/  audit/  master/  admin/  pengaturan/  gaya/
│  │  ├─ api/
│  │  │  ├─ auth/[...all]/route.ts
│  │  │  ├─ sync/push/route.ts   sync/pull/route.ts
│  │  │  ├─ lampiran/route.ts    lampiran/[id]/route.ts
│  │  │  └─ laporan/ekspor/route.ts
│  │  ├─ ~offline/page.tsx
│  │  ├─ manifest.ts
│  │  ├─ sw.ts                    # Serwist service worker source
│  │  ├─ layout.tsx  globals.css
│  ├─ components/
│  │  ├─ ui/                      # shadcn, restyled (§15.6)
│  │  └─ sipilah/                 # SyncStatusPill, WeightInput, CategoryPicker, …
│  ├─ lib/                        # weight.ts (dag), format.ts (id-ID), period.ts (WIB), schemas/ (zod)
│  ├─ offline/                    # db.ts (Dexie), outbox.ts, sync-engine.ts, hooks.ts
│  ├─ server/
│  │  ├─ db/ (schema.ts, index.ts)  auth.ts  guard.ts
│  │  ├─ storage/s3.ts            # S3 client for RustFS: PutObject, GetObject (server-only)
│  │  └─ services/ (sync.ts, ledger.ts, mass-balance.ts, reports.ts, audit.ts, attachments.ts)
│  ├─ content/panduan/*.mdx
│  └─ proxy.ts                    # redirects only (Next.js 16 middleware)
├─ drizzle/                       # SQL migrations (+ audit trigger)
├─ scripts/                       # seed.ts, storage-setup.ts, backup.ts, restore.md
├─ tests/                         # unit/ integration/ e2e/ fixtures/ load/ (k6)
└─ public/icons/                  # PWA icons (192, 512, maskable), made by the team
```

### 19.4 Working conventions

- **Git:** `main` is always deployable. Use feature branches (`feat/terima-form`, `fix/sync-retry`), Conventional Commits, and PRs with one reviewer. Vercel creates a preview deploy per PR.
- **Environment:** `.env.local` is never committed. `.env.example` lists `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `S3_ENDPOINT` (the RustFS URL), `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` and `S3_FORCE_PATH_STYLE=true` (§11.4). RustFS root credentials live only on the storage server, never in the app's env.
- **Seed data:** synthetic only, generated by `scripts/seed.ts`. Real site data waits for M08.
- **Docs:** update this PRD when a domain rule (§7) or scope changes, and log the change below.

### 19.5 Change log

| Version | Date | Change |
|---|---|---|
| 0.1 | 30 Nov 2026 | First draft: scope from proposal Bab 1–3 and spreadsheet FK/NFK/M/risks; stack Bun + Next.js + Tailwind + shadcn; Neo Brutalism design system; execution plan |
| 0.2 | 30 Nov 2026 | File uploads move to **Amazon S3**: private bucket, presigned POST upload and presigned GET reads (§11.4). Postgres keeps metadata only. Backups now include an S3 sync to a separate backup bucket. Updated API, data model, tests (#12, #15), risks (R6, R7, new R15), setup and env vars. |
| 0.3 | 30 Nov 2026 | Storage is now **self-deployed RustFS 1.0.7** (S3-compatible). Uploads and downloads are proxied through permission-checked route handlers, and RustFS is never exposed to browsers, because POST-policy enforcement isn't documented and CORS is server-wide. Added deployment hardening, least-privilege policy, setup-as-code and `rclone` off-site backup. Updated hosting, API, data model, tests, M06, R6, R7, R15 and Q4/Q10. |
