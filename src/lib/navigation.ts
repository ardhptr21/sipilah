import {
  type FacilityRole,
  MONITOR_ROLES,
  RECORDER_ROLES,
  ROLE_LABEL,
} from "./roles";

// Navigation model for the signed-in app. Built on the server from the user's
// roles (so nobody sees links they can't open) and rendered by <AppNav>.

export type NavIcon =
  | "catat"
  | "terima"
  | "residu"
  | "konfirmasi"
  | "antrean"
  | "ringkasan"
  | "neraca"
  | "validasi"
  | "catatan"
  | "kendala"
  | "master"
  | "pengguna"
  | "fasilitas"
  | "audit"
  | "laporan"
  | "pengaturan";

export type NavItem = {
  href: string;
  label: string;
  /** Shorter label for the mobile tab bar. */
  short?: string;
  icon: NavIcon;
};

export type NavGroup = { label: string; items: NavItem[] };

export type NavModel = {
  groups: NavGroup[];
  /** Big call-to-action (recorders: "Terima sampah"). */
  primary: NavItem | null;
  /** Mobile bottom tabs (max 4); "Menu" is always added as the last tab. */
  tabs: NavItem[];
  /** e.g. "Petugas · TPS 3R Pilot" */
  context: string;
};

const ITEMS = {
  ringkasan: {
    href: "/app/ringkasan",
    label: "Ringkasan",
    icon: "ringkasan",
  },
  neraca: {
    href: "/app/neraca",
    label: "Neraca massa",
    short: "Neraca",
    icon: "neraca",
  },
  validasi: {
    href: "/app/validasi",
    label: "Validasi",
    icon: "validasi",
  },
  kendala: {
    href: "/app/kendala",
    label: "Kendala",
    icon: "kendala",
  },
  catatan: {
    href: "/app/catatan",
    label: "Catatan saya",
    short: "Catatan",
    icon: "catatan",
  },
  catat: {
    href: "/app/catat",
    label: "Beranda catat",
    short: "Catat",
    icon: "catat",
  },
  terima: {
    href: "/app/catat/terima",
    label: "Terima sampah",
    short: "Terima",
    icon: "terima",
  },
  residu: {
    href: "/app/catat/residu",
    label: "Residu ke TPA",
    short: "Residu",
    icon: "residu",
  },
  konfirmasi: {
    href: "/app/konfirmasi",
    label: "Konfirmasi penerima",
    short: "Konfirmasi",
    icon: "konfirmasi",
  },
  antrean: {
    href: "/app/antrean",
    label: "Antrean sinkron",
    short: "Antrean",
    icon: "antrean",
  },
  master: {
    href: "/app/master",
    label: "Data master",
    short: "Master",
    icon: "master",
  },
  pengguna: {
    href: "/app/admin/pengguna",
    label: "Kelola pengguna",
    short: "Pengguna",
    icon: "pengguna",
  },
  fasilitas: {
    href: "/app/admin/fasilitas",
    label: "Kelola TPS 3R",
    short: "TPS 3R",
    icon: "fasilitas",
  },
  laporan: {
    href: "/app/laporan",
    label: "Laporan",
    icon: "laporan",
  },
  audit: {
    href: "/app/audit",
    label: "Jejak audit",
    short: "Audit",
    icon: "audit",
  },
  pengaturan: {
    href: "/app/pengaturan",
    label: "Pengaturan akun",
    short: "Akun",
    icon: "pengaturan",
  },
} satisfies Record<string, NavItem>;

export function buildNav(user: {
  isAdmin: boolean;
  memberships: { role: FacilityRole; facilityName: string }[];
}): NavModel {
  const roles = new Set(user.memberships.map((m) => m.role));
  const has = (list: readonly FacilityRole[]) => list.some((r) => roles.has(r));
  const canRecord = has(RECORDER_ROLES);
  const canMonitor = has(MONITOR_ROLES);
  const canManage = user.isAdmin || roles.has("penanggung_jawab");

  const groups: NavGroup[] = [];
  // Admins see every facility's monitoring pages too.
  const canView = canMonitor || user.isAdmin;
  if (canView) {
    groups.push({
      label: "Pemantauan",
      items: [
        ITEMS.ringkasan,
        ITEMS.neraca,
        ITEMS.laporan,
        ITEMS.kendala,
        ITEMS.audit,
      ],
    });
  }
  if (canRecord) {
    groups.push({
      label: "Pencatatan",
      items: [
        ITEMS.catat,
        ITEMS.terima,
        ITEMS.antrean,
        ITEMS.konfirmasi,
        ITEMS.catatan,
        // Viewers find Kendala under Pemantauan; petugas need it here.
        ...(canView ? [] : [ITEMS.kendala]),
      ],
    });
  }
  if (canManage) {
    groups.push({
      label: "Kelola",
      items: [
        ITEMS.validasi,
        ITEMS.master,
        ...(user.isAdmin ? [ITEMS.pengguna, ITEMS.fasilitas] : []),
      ],
    });
  }
  groups.push({ label: "Akun", items: [ITEMS.pengaturan] });

  // Mobile tabs: the most-used pages for this role, in thumb order.
  const candidates: NavItem[] = [
    ...(canView ? [ITEMS.ringkasan] : []),
    ...(canManage ? [ITEMS.validasi] : []),
    ...(canRecord ? [ITEMS.catat, ITEMS.terima, ITEMS.antrean] : []),
    ...(canView ? [ITEMS.neraca] : []),
    ...(user.isAdmin ? [ITEMS.pengguna] : []),
    ...(canManage ? [ITEMS.master] : []),
    ITEMS.pengaturan,
  ];
  const tabs = candidates.slice(0, 4);

  const roleLabels = [...roles].map((r) => ROLE_LABEL[r]);
  if (user.isAdmin) roleLabels.push("Admin");
  const facilities = [...new Set(user.memberships.map((m) => m.facilityName))];
  const context = [roleLabels.join(", "), facilities.join(", ")]
    .filter(Boolean)
    .join(" · ");

  return {
    groups,
    primary: canRecord ? ITEMS.terima : null,
    tabs,
    context,
  };
}

/** The nav item for a path: the longest href that matches on a segment boundary. */
export function activeHref(
  pathname: string,
  hrefs: string[],
): string | undefined {
  return hrefs
    .filter((h) => pathname === h || pathname.startsWith(`${h}/`))
    .sort((a, b) => b.length - a.length)[0];
}
