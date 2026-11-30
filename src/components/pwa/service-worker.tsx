"use client";

import { useEffect } from "react";
import { toast } from "sonner";

// Registers /sw.js (production only) and offers a reload when a new version is
// waiting. Never reloads on its own, so a half-filled form isn't lost (PRD §12.7).
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    // Reload only after the user asked for the update. The first install also
    // fires `controllerchange` (clientsClaim takes over the page); reloading then
    // would wipe whatever the user is typing, e.g. the login form.
    let updateRequested = false;
    let reloading = false;
    const onControllerChange = () => {
      if (!updateRequested || reloading) return;
      reloading = true;
      window.location.reload();
    };

    const promptUpdate = (worker: ServiceWorker) => {
      toast("Versi baru tersedia", {
        description: "Simpan pekerjaan Anda, lalu muat ulang.",
        duration: Number.POSITIVE_INFINITY,
        action: {
          label: "Muat ulang",
          onClick: () => {
            updateRequested = true;
            worker.postMessage({ type: "SKIP_WAITING" });
          },
        },
      });
    };

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        if (registration.waiting && navigator.serviceWorker.controller) {
          promptUpdate(registration.waiting);
        }
        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          installing?.addEventListener("statechange", () => {
            if (
              installing.state === "installed" &&
              navigator.serviceWorker.controller
            ) {
              promptUpdate(installing);
            }
          });
        });
      })
      .catch(() => {
        // Registration failure only disables offline support; the app still works online.
      });

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      onControllerChange,
    );
    return () =>
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        onControllerChange,
      );
  }, []);

  return null;
}
