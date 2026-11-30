import { defineConfig } from "@playwright/test";

// E2E against a running production build (service worker only registers in production):
//   bun run build && BETTER_AUTH_URL=http://localhost:3123 bun run start -p 3123
//   bun run e2e
// Needs the dev database seeded with `bun run db:seed --demo`.
// Signs in once per run (sign-in is rate-limited to 5/min) and reuses the session.
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3123",
    // Use an installed browser (e.g. msedge/chrome) instead of downloading one.
    channel: process.env.PW_CHANNEL ?? "msedge",
    serviceWorkers: "allow",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "e2e",
      testMatch: /.*\.spec\.ts/,
      dependencies: ["setup"],
      use: { storageState: "tests/e2e/.auth/petugas.json" },
    },
  ],
});
