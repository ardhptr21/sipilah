"use client";

import { useState } from "react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { clearLocalUserData, countUnsent } from "@/offline/sync-engine";

/** Sign-out with the offline guard (PRD FK10) and full local cleanup. */
export function useSignOut(userId: string) {
  const [signingOut, setSigningOut] = useState(false);

  async function signOut() {
    // Never log out while this user still has unsent records on the device,
    // or they'd be stranded behind a login that may not work offline.
    const unsent = await countUnsent(userId);
    if (unsent > 0) {
      toast.error(`Masih ada ${unsent} catatan belum terkirim.`, {
        description: "Buka Antrean dan sinkronkan dulu sebelum keluar.",
      });
      return;
    }
    setSigningOut(true);
    const { error } = await authClient.signOut();
    if (error) {
      setSigningOut(false);
      toast.error("Gagal keluar. Periksa koneksi, lalu coba lagi.");
      return;
    }
    // Remove this user's cached master data, history and signed-in pages.
    await clearLocalUserData(userId).catch(() => undefined);
    if ("caches" in window) {
      await caches.delete("sipilah-app-pages").catch(() => undefined);
    }
    // Full page load: drops every route Next kept alive in memory.
    window.location.replace("/masuk");
  }

  return { signOut, signingOut };
}
