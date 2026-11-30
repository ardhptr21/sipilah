/// <reference lib="esnext" />
/// <reference lib="webworker" />
import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { ExpirationPlugin, NetworkFirst, NetworkOnly, Serwist } from "serwist";

// Service worker (PRD §12.7). Built by `serwist build` after `next build`
// (configurator mode, Turbopack-compatible) into public/sw.js.

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Must match the name cleared on logout (src/components/nav/use-sign-out.ts).
// No `export` here: a classic service worker script cannot contain ES exports.
const APP_PAGES_CACHE = "sipilah-app-pages";

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false, // the app shows "Versi baru tersedia" and reloads on request
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    // Business data and auth are never served from a cache.
    {
      matcher: ({ sameOrigin, url }) =>
        sameOrigin && url.pathname.startsWith("/api/"),
      handler: new NetworkOnly(),
    },
    // Signed-in pages: network first, fall back to the last copy when offline.
    {
      matcher: ({ request, sameOrigin, url }) =>
        sameOrigin &&
        request.mode === "navigate" &&
        url.pathname.startsWith("/app"),
      handler: new NetworkFirst({
        cacheName: APP_PAGES_CACHE,
        networkTimeoutSeconds: 3,
        plugins: [
          new ExpirationPlugin({
            maxEntries: 32,
            maxAgeSeconds: 60 * 60 * 24 * 14,
          }),
        ],
      }),
    },
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/~offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

// Lets the page activate a waiting worker after the user taps "Muat ulang".
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

serwist.addEventListeners();
