import { Skeleton } from "@/components/ui/skeleton";

// Page-shaped loading placeholders used as Suspense fallbacks. Each mirrors the
// layout of the content it replaces so nothing jumps when data streams in.

/** Wrapper that announces loading to screen readers once, while blocks stay hidden. */
function Loading({
  label = "Memuat…",
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    // <output> has the implicit "status" role: announced once, politely.
    <output aria-live="polite" className={`block ${className ?? ""}`}>
      <span className="sr-only">{label}</span>
      {children}
    </output>
  );
}

/** Bordered card shell matching the Neo Brutalism cards, with muted border. */
function CardShell({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`rounded-md border-3 border-ink/15 bg-card p-5 ${className}`}
    >
      {children}
    </div>
  );
}

export function TitleSkeleton({ withDescription = true }) {
  return (
    <div className="mb-8 flex flex-col gap-3">
      <Skeleton className="h-9 w-64 max-w-full md:h-10" />
      {withDescription && <Skeleton className="h-5 w-96 max-w-full" />}
    </div>
  );
}

/** /app/catat: greeting + 2×3 action tiles. */
export function TileGridSkeleton() {
  return (
    <Loading>
      <TitleSkeleton />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            key={i}
            className="flex min-h-32 flex-col justify-between rounded-md border-3 border-ink/15 p-4"
          >
            <Skeleton className="size-8" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** /app/ringkasan: facility cards. */
export function FacilityCardsSkeleton() {
  return (
    <Loading>
      <TitleSkeleton />
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 2 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <CardShell key={i}>
            <Skeleton className="h-3 w-24" />
            <Skeleton className="mt-3 h-7 w-48" />
            <Skeleton className="mt-3 h-6 w-28" />
          </CardShell>
        ))}
      </div>
    </Loading>
  );
}

/** /app/pengaturan: account details card. */
export function AccountCardSkeleton() {
  return (
    <Loading>
      <CardShell className="p-6">
        <Skeleton className="h-7 w-24" />
        <div className="mt-5 grid grid-cols-[5rem_1fr] gap-x-6 gap-y-4">
          {Array.from({ length: 3 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            <div key={i} className="contents">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      </CardShell>
    </Loading>
  );
}

function FieldSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-12 w-full" />
    </div>
  );
}

/** /masuk: username, password, submit. */
export function LoginFormSkeleton() {
  return (
    <Loading className="mt-6 flex flex-col gap-5">
      <FieldSkeleton />
      <FieldSkeleton />
      <Skeleton className="h-14 w-full" />
      <Skeleton className="h-4 w-56" />
    </Loading>
  );
}

/** /app/admin/pengguna: create form + user cards. */
export function UsersPageSkeleton() {
  return (
    <Loading
      label="Memuat daftar pengguna…"
      className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr]"
    >
      <CardShell className="h-fit p-6">
        <Skeleton className="h-7 w-32" />
        <div className="mt-5 flex flex-col gap-4">
          {Array.from({ length: 5 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            <FieldSkeleton key={i} />
          ))}
          <Skeleton className="h-11 w-full" />
        </div>
      </CardShell>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-7 w-36" />
        {Array.from({ length: 3 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <CardShell key={i}>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-6 w-44" />
                <Skeleton className="h-4 w-28" />
              </div>
              <Skeleton className="h-6 w-16" />
            </div>
            <div className="mt-4 flex items-end gap-3">
              <div className="flex flex-1 flex-col gap-1">
                <Skeleton className="h-3 w-32" />
                <Skeleton className="h-12 w-full" />
              </div>
              <Skeleton className="h-11 w-28" />
            </div>
            <div className="mt-4 flex gap-3 border-t-2 border-ink/15 pt-4">
              <Skeleton className="h-11 flex-1" />
              <Skeleton className="h-11 w-32" />
            </div>
          </CardShell>
        ))}
      </div>
    </Loading>
  );
}

/** /app/master: tab strip + form card + list card. */
export function MasterPageSkeleton() {
  return (
    <Loading label="Memuat data master…" className="flex flex-col gap-6">
      <Skeleton className="h-12 w-full sm:hidden" />
      <div className="hidden gap-2 border-b-3 border-ink/15 pb-0 sm:flex">
        {Array.from({ length: 6 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
          <Skeleton key={i} className="h-12 w-28 rounded-b-none" />
        ))}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <CardShell className="p-6">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="mt-2 h-4 w-full" />
          <div className="mt-5 flex flex-col gap-4">
            <FieldSkeleton />
            <FieldSkeleton />
            <Skeleton className="h-11 w-full" />
          </div>
        </CardShell>
        <CardShell>
          <Skeleton className="h-7 w-44" />
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        </CardShell>
      </div>
    </Loading>
  );
}
