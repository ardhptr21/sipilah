// Pure role helpers, shared by server code and tests (no server-only imports).

export const FACILITY_ROLES = [
  "petugas",
  "penanggung_jawab",
  "pemantau_dlh",
] as const;

export type FacilityRole = (typeof FACILITY_ROLES)[number];

export const ROLE_LABEL: Record<FacilityRole, string> = {
  petugas: "Petugas",
  penanggung_jawab: "Penanggung jawab",
  pemantau_dlh: "Pemantau DLH",
};

/** Roles allowed to record transactions (PRD §5.2). */
export const RECORDER_ROLES = ["petugas", "penanggung_jawab"] as const;
/** Roles allowed to view dashboards and reports. */
export const MONITOR_ROLES = ["penanggung_jawab", "pemantau_dlh"] as const;

/** Where a user lands after login (PRD §14, `/app`). */
export function homePathFor(user: {
  isAdmin: boolean;
  memberships: { role: FacilityRole }[];
}): string {
  const roles = new Set(user.memberships.map((m) => m.role));
  if (roles.has("petugas")) return "/app/catat";
  if (roles.has("penanggung_jawab") || roles.has("pemantau_dlh")) {
    return "/app/ringkasan";
  }
  if (user.isAdmin) return "/app/admin/pengguna";
  return "/app/tanpa-akses";
}

/** Only allow same-site relative paths as post-login redirects (no open redirect). */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\")
  ) {
    return null;
  }
  return next;
}
