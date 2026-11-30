import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { LoginFormSkeleton } from "@/components/skeletons";
import { homePathFor } from "@/lib/roles";
import { getCurrentUser } from "@/server/auth/session";

export const metadata: Metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <main className="bg-brutal-grid flex flex-1 items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-6 inline-block font-heading text-xl font-bold"
        >
          ← SiPilah 3R
        </Link>
        <section className="rounded-md border-3 border-ink bg-card p-6 shadow-brutal-lg md:p-8">
          <h1 className="text-3xl">Masuk</h1>
          <p className="mt-2 text-muted-foreground">
            Untuk petugas, penanggung jawab TPS 3R, dan pemantau DLH. Akun
            dibuat oleh admin.
          </p>
          <Suspense>
            <RedirectIfSignedIn />
          </Suspense>
          <Suspense fallback={<LoginFormSkeleton />}>
            <LoginForm />
          </Suspense>
        </section>
      </div>
    </main>
  );
}

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user));
  return null;
}
