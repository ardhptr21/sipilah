import { Suspense } from "react";
import { AppNav, AppNavSkeleton } from "@/components/nav/app-nav";
import { SyncEngine } from "@/components/sync/sync-status";
import { buildNav } from "@/lib/navigation";
import { RECORDER_ROLES } from "@/lib/roles";
import { getCurrentUser } from "@/server/auth/session";

// Signed-in shell: sidebar on desktop, top bar + bottom tabs on mobile.
// Content is offset by the fixed navigation (lg:pl-72; mobile pt-14 / pb-16).
export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      {/* The session is read at request time, so navigation streams in behind Suspense. */}
      {/* Navigation never prints (reports print as a clean page). */}
      <div className="print:hidden">
        <Suspense fallback={<AppNavSkeleton />}>
          <Navigation />
        </Suspense>
      </div>
      <div className="flex flex-1 flex-col pt-14 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pt-0 lg:pb-0 lg:pl-72 print:p-0">
        <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 lg:px-8 lg:py-10 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}

async function Navigation() {
  const user = await getCurrentUser();
  if (!user) return null;
  const canRecord = user.memberships.some((m) =>
    (RECORDER_ROLES as readonly string[]).includes(m.role),
  );
  return (
    <>
      {/* Started once here; the pills in the nav only display status. */}
      {canRecord && <SyncEngine userId={user.id} />}
      <AppNav
        user={{ id: user.id, name: user.name, username: user.username }}
        nav={buildNav(user)}
        showSync={canRecord}
      />
    </>
  );
}
