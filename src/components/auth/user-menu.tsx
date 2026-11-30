"use client";

import {
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Settings,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { type FacilityRole, ROLE_LABEL } from "@/lib/roles";

export function UserMenu({
  name,
  username,
  isAdmin,
  roles,
}: {
  name: string;
  username: string;
  isAdmin: boolean;
  roles: FacilityRole[];
}) {
  const [signingOut, setSigningOut] = useState(false);
  const canRecord =
    roles.includes("petugas") || roles.includes("penanggung_jawab");
  const canMonitor =
    roles.includes("penanggung_jawab") || roles.includes("pemantau_dlh");

  async function signOut() {
    // TODO(FK10): block sign-out while this user still has pending ops in the offline outbox.
    setSigningOut(true);
    const { error } = await authClient.signOut();
    if (error) {
      setSigningOut(false);
      toast.error("Gagal keluar. Periksa koneksi, lalu coba lagi.");
      return;
    }
    // Full page load: drops every route Next kept alive in memory (including
    // signed-in pages and their state), so nothing from this session survives logout.
    window.location.replace("/masuk");
  }

  const roleText = [
    ...roles.map((r) => ROLE_LABEL[r]),
    ...(isAdmin ? ["Admin"] : []),
  ].join(" · ");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="neutral" size="sm" className="max-w-56">
          <span className="truncate">{name}</span>
          <ChevronDown aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-64 rounded-md border-2 border-ink p-1 shadow-brutal"
      >
        <DropdownMenuLabel className="flex flex-col gap-0.5">
          <span className="font-heading font-bold">{name}</span>
          <span className="font-mono text-xs text-muted-foreground">
            @{username}
          </span>
          {roleText && <span className="text-xs">{roleText}</span>}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {canRecord && (
          <DropdownMenuItem asChild>
            <Link href="/app/catat">
              <ClipboardList aria-hidden /> Catat
            </Link>
          </DropdownMenuItem>
        )}
        {canMonitor && (
          <DropdownMenuItem asChild>
            <Link href="/app/ringkasan">
              <LayoutDashboard aria-hidden /> Ringkasan
            </Link>
          </DropdownMenuItem>
        )}
        {isAdmin && (
          <DropdownMenuItem asChild>
            <Link href="/app/admin/pengguna">
              <Users aria-hidden /> Kelola pengguna
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem asChild>
          <Link href="/app/pengaturan">
            <Settings aria-hidden /> Pengaturan akun
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={signingOut}
          onSelect={(event) => {
            event.preventDefault();
            void signOut();
          }}
        >
          <LogOut aria-hidden /> {signingOut ? "Keluar…" : "Keluar"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
