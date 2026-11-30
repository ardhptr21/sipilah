import type { Metadata } from "next";
import { PageTitle } from "@/components/auth/page-title";

export const metadata: Metadata = { title: "Belum ada akses" };

// Signed-in users without an active facility role land here (see homePathFor).
export default function NoAccessPage() {
  return (
    <div className="max-w-xl rounded-md border-3 border-ink bg-secondary p-6 shadow-brutal">
      <PageTitle
        title="Belum ada akses"
        description="Akun Anda aktif, tetapi belum terdaftar di TPS 3R mana pun. Minta admin menambahkan peran Anda: petugas, penanggung jawab, atau pemantau DLH."
      />
    </div>
  );
}
