// @ts-check
// Serwist configurator mode: `serwist build serwist.config.mjs` builds src/sw.ts → public/sw.js after `next build`.
// Works with Turbopack (the @serwist/next webpack plugin does not).
import { spawnSync } from "node:child_process";
import { serwist } from "@serwist/next/config";

const revision =
  spawnSync("git", ["rev-parse", "HEAD"], {
    encoding: "utf-8",
  }).stdout?.trim() || crypto.randomUUID();

export default serwist({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  // Don't auto-precache prerendered routes: the /app/* shells redirect (307) to
  // /masuk without a session, and one failed precache aborts the whole install.
  // Signed-in pages are cached at runtime instead (NetworkFirst, see src/sw.ts).
  precachePrerendered: false,
  // Public pages + the offline fallback are always available.
  additionalPrecacheEntries: [
    { url: "/~offline", revision },
    { url: "/", revision },
    { url: "/masuk", revision },
  ],
});
