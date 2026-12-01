// NFK01 load test (PRD §16.4, gate M07). k6, 10 virtual users.
//
//   k6 run -e BASE_URL=https://… -e K6_USERNAME=petugas.demo -e K6_PASSWORD=… \
//          -e K6_PJ_USERNAME=pj.demo -e K6_PJ_PASSWORD=… tests/load/nfk01.js
//
// Run against a deployed build whose database was filled with
// `bun run scripts/seed-load.ts --yes` (10.000 transactions). Never against the
// shared dev DB: every push creates a real record.
//
// Targets:
//   - metadata save (one sync push): ≥ 95 % accepted in ≤ 3 s
//   - monthly report (CSV for the month, dashboard page): ≤ 5 s
// Sign-in is rate limited (5/min), so setup() signs in once per role and every
// VU reuses those session cookies.

import { check, sleep } from "k6";
import http from "k6/http";
import { Rate } from "k6/metrics";

const BASE = __ENV.BASE_URL || "http://localhost:3123";
const accepted = new Rate("save_accepted_within_3s");

export const options = {
  scenarios: {
    capture: {
      executor: "constant-vus",
      vus: 10,
      duration: __ENV.DURATION || "2m",
      exec: "capture",
    },
    reports: {
      executor: "constant-vus",
      vus: 1,
      duration: __ENV.DURATION || "2m",
      exec: "reports",
      startTime: "10s",
    },
  },
  thresholds: {
    save_accepted_within_3s: ["rate>=0.95"],
    "http_req_duration{name:push}": ["p(95)<3000"],
    "http_req_duration{name:laporan_bulan}": ["p(95)<5000"],
    "http_req_duration{name:ringkasan_bulan}": ["p(95)<5000"],
    http_req_failed: ["rate<0.01"],
  },
};

function signIn(username, password) {
  const res = http.post(
    `${BASE}/api/auth/sign-in/username`,
    JSON.stringify({ username, password }),
    { headers: { "Content-Type": "application/json", Origin: BASE } },
  );
  check(res, { "signed in": (r) => r.status === 200 });
  // Forward every Set-Cookie as one Cookie header.
  const jar = http.cookieJar().cookiesForURL(BASE);
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v[0]}`)
    .join("; ");
}

export function setup() {
  const petugas = signIn(__ENV.K6_USERNAME, __ENV.K6_PASSWORD);
  const pj = signIn(__ENV.K6_PJ_USERNAME, __ENV.K6_PJ_PASSWORD);
  const pull = http.get(`${BASE}/api/sync/pull`, {
    headers: { Cookie: petugas },
  });
  const master = pull.json("master");
  return {
    petugas,
    pj,
    facilityId: master.facilities[0].id,
    areaIds: master.serviceAreas
      .filter((a) => a.facilityId === master.facilities[0].id)
      .map((a) => a.id),
    categoryIds: master.categories.map((c) => c.id),
  };
}

const pickFrom = (list) => list[Math.floor(Math.random() * list.length)];

export function capture(data) {
  const deviceId = `${String(__VU).padStart(8, "0")}-0000-4000-8000-000000000000`;
  const now = new Date().toISOString();
  const body = {
    deviceId,
    pending: 1,
    ops: [
      {
        opId: crypto.randomUUID(),
        entity: "intake",
        kind: "create",
        createdAt: now,
        payload: {
          id: crypto.randomUUID(),
          facilityId: data.facilityId,
          occurredAt: now,
          serviceAreaId: pickFrom(data.areaIds),
          categoryId: pickFrom(data.categoryIds),
          containerId: null,
          grossDag: 500 + Math.floor(Math.random() * 4500),
          tareDag: 0,
          method: "ditimbang",
          note: "k6",
        },
      },
    ],
  };
  const res = http.post(`${BASE}/api/sync/push`, JSON.stringify(body), {
    headers: { "Content-Type": "application/json", Cookie: data.petugas },
    tags: { name: "push" },
  });
  const ok =
    res.status === 200 &&
    res.json("results.0.status") === "accepted" &&
    res.timings.duration <= 3000;
  accepted.add(ok);
  // A petugas records a load every few seconds at most.
  sleep(1 + Math.random() * 2);
}

export function reports(data) {
  const today = new Date().toISOString().slice(0, 10);
  const params = (name) => ({
    headers: { Cookie: data.pj },
    tags: { name },
  });
  const csv = http.get(
    `${BASE}/api/laporan?tps=${data.facilityId}&periode=bulan&tanggal=${today}`,
    params("laporan_bulan"),
  );
  check(csv, { "csv 200": (r) => r.status === 200 });
  const page = http.get(
    `${BASE}/app/ringkasan?tps=${data.facilityId}&periode=bulan&tanggal=${today}`,
    params("ringkasan_bulan"),
  );
  check(page, { "dashboard 200": (r) => r.status === 200 });
  sleep(5);
}
