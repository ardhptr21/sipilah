import { Trash2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/auth/user-menu";
import { HeaderUserSkeleton } from "@/components/skeletons";
import { getCurrentUser } from "@/server/auth/session";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b-3 border-ink bg-card">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/app" className="flex items-center gap-2">
            <span className="grid size-9 place-items-center rounded-md border-2 border-ink bg-primary">
              <Trash2 aria-hidden className="size-5" />
            </span>
            <span className="font-heading text-lg font-bold">SiPilah 3R</span>
          </Link>
          {/* The session is read at request time, so it streams in behind Suspense. */}
          <Suspense fallback={<HeaderUserSkeleton />}>
            <HeaderUser />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-8">
        {children}
      </main>
    </div>
  );
}

async function HeaderUser() {
  const user = await getCurrentUser();
  if (!user) return null;
  return (
    <UserMenu
      name={user.name}
      username={user.username}
      isAdmin={user.isAdmin}
      roles={[...new Set(user.memberships.map((m) => m.role))]}
    />
  );
}
