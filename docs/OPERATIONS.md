# SiPilah 3R: operations notes

Working notes for running SiPilah in production. Sections marked _TODO_ are
filled in once hosting is decided (PRD open question Q4) and RustFS has an
operator (Q10).

## Database roles

The app must not connect as the role that owns the schema. The owner can switch
off the `audit_log` trigger; the app role cannot.

| Role | Used by | Can |
|---|---|---|
| `sipilah_owner` | `bun run db:migrate` only | everything on the schema |
| `sipilah_app` | the running app (`DATABASE_URL`) | read/write data tables; **append-only** on `audit_log` |

Setup: run `scripts/sql/app-role.sql` once as a superuser, with real passwords.
Then:

```sh
# migrations: as the owner
DATABASE_URL=postgres://sipilah_owner:…@host/sipilah bun run db:migrate
# the app: as the app role (in the server's environment, never in git)
DATABASE_URL=postgres://sipilah_app:…@host/sipilah
```

Evidence for gate M04 (NFK07): `bun test src/server/audit.integration.test.ts`.
It makes 30 audited changes, then tries UPDATE, DELETE, TRUNCATE, DISABLE TRIGGER
and DROP as a non-owner app role. All of them must fail.

## Access-control evidence (NFK03)

The 20 scenarios in PRD §16.4 are split across two suites:

- `src/server/security.integration.test.ts` (PGlite, two facilities): #5–7, 9,
  11–14, 16–20.
- `tests/e2e/security.spec.ts` (running app): #1–5, 7–10, 14–19, including the
  check that RustFS refuses anonymous requests (#15).

Production adds HTTPS (TLS at the reverse proxy) and a RustFS port that is not
exposed publicly; re-run #15 against the production endpoint.

## Load test (NFK01, M07)

Run once the app is deployed, against a database used only for the test:

```sh
DATABASE_URL=<load-test db> bun run db:seed --demo
DATABASE_URL=<load-test db> bun run scripts/seed-load.ts --yes --transactions 10000
k6 run -e BASE_URL=https://<host> -e K6_USERNAME=petugas.demo -e K6_PASSWORD=… \
       -e K6_PJ_USERNAME=pj.demo -e K6_PJ_PASSWORD=… tests/load/nfk01.js
```

Pass: `save_accepted_within_3s` ≥ 95 %, monthly CSV and dashboard p95 < 5 s.
Keep the k6 summary as the M07 evidence.

## HTTPS and reverse proxy

_TODO._

## RustFS

_TODO: bucket policy, least-privilege access key for the app, versioning._

## Backups and restore drill (M06)

_TODO: nightly `pg_dump` + RustFS bucket copy, retention, quarterly restore drill._
