"use client";

import { cn } from "cn";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  ClipboardCheck,
  ClipboardList,
  Database,
  FileText,
  History,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  Printer,
  Scale,
  Settings,
  Sigma,
  Truck,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { SyncStatusPill } from "@/components/sync/sync-status";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  activeHref,
  type NavIcon,
  type NavItem,
  type NavModel,
} from "@/lib/navigation";
import { NotificationBell } from "./notification-bell";
import { useSignOut } from "./use-sign-out";

const ICONS: Record<NavIcon, typeof Scale> = {
  catat: ClipboardList,
  terima: Scale,
  residu: Truck,
  konfirmasi: ClipboardCheck,
  antrean: Inbox,
  ringkasan: LayoutDashboard,
  neraca: Sigma,
  validasi: BadgeCheck,
  catatan: FileText,
  kendala: AlertTriangle,
  master: Database,
  pengguna: Users,
  fasilitas: Building2,
  audit: History,
  laporan: Printer,
  pengaturan: Settings,
};

type User = { id: string; name: string; username: string };

/**
 * App navigation (PRD §15.6 sidebar, §15.7):
 * - desktop (lg+): fixed sidebar with grouped links, primary action, sync status, account;
 * - mobile: top bar (page + sync status) and a bottom tab bar within thumb reach,
 *   with a "Menu" sheet holding everything else.
 */
export function AppNav({
  user,
  nav,
  showSync,
}: {
  user: User;
  nav: NavModel;
  showSync: boolean;
}) {
  const pathname = usePathname();
  const allItems = nav.groups.flatMap((g) => g.items);
  const active = activeHref(
    pathname,
    allItems.map((i) => i.href),
  );
  const current = allItems.find((i) => i.href === active);

  return (
    <>
      <Sidebar user={user} nav={nav} active={active} showSync={showSync} />
      <MobileTopBar
        title={current?.label ?? "SiPilah 3R"}
        userId={user.id}
        showSync={showSync}
      />
      <MobileTabBar user={user} nav={nav} active={active} />
    </>
  );
}

function Logo() {
  return (
    <Link
      href="/app"
      className="flex items-center gap-2"
      aria-label="SiPilah 3R, ke beranda"
    >
      <LogoMark size={38} />
      <span className="font-heading text-lg font-bold">SiPilah 3R</span>
    </Link>
  );
}

function NavLinks({
  nav,
  active,
  onNavigate,
}: {
  nav: NavModel;
  active?: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Navigasi utama" className="flex flex-col gap-5">
      {nav.groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-1">
          <p className="px-3 font-mono text-[11px] font-bold tracking-wider text-muted-foreground uppercase">
            {group.label}
          </p>
          {group.items.map((item) => {
            const Icon = ICONS[item.icon];
            const isActive = item.href === active;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-md border-2 px-3 py-2 font-heading font-bold transition-colors",
                  isActive
                    ? "border-ink bg-secondary shadow-brutal-sm"
                    : "border-transparent hover:border-ink hover:bg-muted",
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                <span className="truncate-reveal">{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function PrimaryAction({
  item,
  onNavigate,
}: {
  item: NavItem;
  onNavigate?: () => void;
}) {
  const Icon = ICONS[item.icon];
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="flex h-12 items-center justify-center gap-2 rounded-md border-2 border-ink bg-primary font-heading font-bold shadow-brutal transition-transform duration-100 hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-brutal-sm motion-reduce:transition-none"
    >
      <Icon aria-hidden className="size-5" />
      {item.label}
    </Link>
  );
}

function AccountBlock({ user, context }: { user: User; context: string }) {
  const { signOut, signingOut } = useSignOut(user.id);
  return (
    <div className="flex items-center gap-3 rounded-md border-2 border-ink bg-card p-3">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-md border-2 border-ink bg-accent font-heading text-lg font-bold"
      >
        {user.name.trim().charAt(0).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="clamp-2-reveal font-heading leading-tight font-bold break-words">
          {user.name}
        </p>
        <p className="truncate-reveal text-xs text-muted-foreground">
          {context}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void signOut()}
        disabled={signingOut}
        aria-label="Keluar"
        title="Keluar"
        className="grid size-10 shrink-0 place-items-center rounded-md border-2 border-ink bg-white hover:bg-destructive disabled:opacity-50"
      >
        <LogOut aria-hidden className="size-5" />
      </button>
    </div>
  );
}

function Sidebar({
  user,
  nav,
  active,
  showSync,
}: {
  user: User;
  nav: NavModel;
  active?: string;
  showSync: boolean;
}) {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r-3 border-ink bg-card lg:flex">
      <div className="flex shrink-0 flex-col gap-2 border-b-3 border-ink px-4 py-4">
        <div className="flex items-center justify-between gap-2">
          <Logo />
          <NotificationBell />
        </div>
        {nav.context && (
          <p className="truncate-reveal rounded-sm border-2 border-ink bg-muted px-2 py-1 text-xs font-bold">
            {nav.context}
          </p>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
        {nav.primary && <PrimaryAction item={nav.primary} />}
        <NavLinks nav={nav} active={active} />
      </div>
      <div className="flex shrink-0 flex-col gap-3 border-t-3 border-ink p-4">
        {showSync && <SyncStatusPill userId={user.id} block />}
        <AccountBlock user={user} context={`@${user.username}`} />
      </div>
    </aside>
  );
}

function MobileTopBar({
  title,
  userId,
  showSync,
}: {
  title: string;
  userId: string;
  showSync: boolean;
}) {
  return (
    <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between gap-3 border-b-3 border-ink bg-card px-4 lg:hidden">
      <div className="flex min-w-0 items-center gap-2">
        <Link href="/app" aria-label="Beranda" className="shrink-0">
          <LogoMark size={34} />
        </Link>
        <span className="truncate font-heading text-base font-bold">
          {title}
        </span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {showSync && <SyncStatusPill userId={userId} />}
        <NotificationBell className="size-9" />
      </div>
    </header>
  );
}

function MobileTabBar({
  user,
  nav,
  active,
}: {
  user: User;
  nav: NavModel;
  active?: string;
}) {
  const [open, setOpen] = useState(false);
  const activeInTabs = nav.tabs.some((t) => t.href === active);

  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-30 border-t-3 border-ink bg-card pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul
        className="grid"
        style={{ gridTemplateColumns: `repeat(${nav.tabs.length + 1}, 1fr)` }}
      >
        {nav.tabs.map((tab) => {
          const Icon = ICONS[tab.icon];
          const isActive = tab.href === active;
          const isPrimary = nav.primary?.href === tab.href;
          return (
            <li key={tab.href} className="flex justify-center">
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className="flex h-16 w-full flex-col items-center justify-center gap-1 font-heading text-[11px] font-bold"
              >
                <span
                  className={cn(
                    "grid place-items-center rounded-md border-2",
                    isPrimary
                      ? "size-10 border-ink bg-primary shadow-brutal-sm"
                      : "h-8 w-12",
                    !isPrimary && isActive && "border-ink bg-secondary",
                    !isPrimary && !isActive && "border-transparent",
                    isPrimary &&
                      isActive &&
                      "translate-x-[1px] translate-y-[1px] shadow-none",
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                </span>
                <span
                  className={
                    isActive ? "underline decoration-2 underline-offset-2" : ""
                  }
                >
                  {tab.short ?? tab.label}
                </span>
              </Link>
            </li>
          );
        })}
        <li className="flex justify-center">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                className="flex h-16 w-full flex-col items-center justify-center gap-1 font-heading text-[11px] font-bold"
              >
                <span
                  className={cn(
                    "grid h-8 w-12 place-items-center rounded-md border-2",
                    !activeInTabs && active
                      ? "border-ink bg-secondary"
                      : "border-transparent",
                  )}
                >
                  <Menu aria-hidden className="size-5" />
                </span>
                Menu
              </button>
            </SheetTrigger>
            <SheetContent
              side="bottom"
              className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-md border-t-3 border-ink bg-paper p-0"
            >
              <div className="border-b-3 border-ink bg-card px-4 py-3">
                <SheetTitle className="font-heading text-lg">Menu</SheetTitle>
                <SheetDescription className="text-xs">
                  {nav.context}
                </SheetDescription>
              </div>
              <div className="flex flex-col gap-5 p-4">
                {nav.primary && (
                  <PrimaryAction
                    item={nav.primary}
                    onNavigate={() => setOpen(false)}
                  />
                )}
                <NavLinks
                  nav={nav}
                  active={active}
                  onNavigate={() => setOpen(false)}
                />
                <AccountBlock user={user} context={`@${user.username}`} />
              </div>
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}

/** Placeholder while the session streams in (same footprint, no layout shift). */
export function AppNavSkeleton() {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 flex-col border-r-3 border-ink bg-card lg:flex">
        <div className="flex h-16 items-center border-b-3 border-ink px-4">
          <Logo />
        </div>
        <div className="flex flex-col gap-3 p-4">
          <span className="h-12 animate-pulse rounded-md bg-ink/10" />
          {Array.from({ length: 5 }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders
            <span key={i} className="h-11 animate-pulse rounded-md bg-ink/10" />
          ))}
        </div>
      </aside>
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center border-b-3 border-ink bg-card px-4 lg:hidden">
        <span className="h-8 w-40 animate-pulse rounded-md bg-ink/10" />
      </header>
      <div className="fixed inset-x-0 bottom-0 z-30 h-16 border-t-3 border-ink bg-card lg:hidden" />
    </>
  );
}
