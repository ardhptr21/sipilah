import { and, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { MONITOR_ROLES } from "@/lib/roles";
import * as schema from "@/server/db/schema";
import { pendingCounts } from "@/server/records/list";
import type { Db } from "@/server/sync/types";

// In-app notifications (bell): counts of things waiting for this user, per
// role and per facility. Computed on request; nothing is stored. Free of
// "server-only" so it can be tested on PGlite.

export type Notice = {
  key: string;
  label: string;
  count: number;
  href: string;
  tone: "warn" | "danger" | "info";
};

export type NoticeUser = {
  id: string;
  isAdmin: boolean;
  memberships: { facilityId: string; role: string }[];
};

const RECENT_MS = 7 * 24 * 60 * 60 * 1000;

const count = sql<number>`count(*)::int`;

export async function notificationsFor(
  db: Db,
  user: NoticeUser,
  now = new Date(),
): Promise<Notice[]> {
  const ids = (roles: readonly string[]) =>
    user.memberships
      .filter((m) => roles.includes(m.role))
      .map((m) => m.facilityId);
  const pjIds = ids(["penanggung_jawab"]);
  const viewerIds = ids(MONITOR_ROLES);
  const since = new Date(now.getTime() - RECENT_MS);
  const out: Notice[] = [];

  if (pjIds.length > 0) {
    const pending = Object.values(await pendingCounts(db, pjIds)).reduce(
      (a, b) => a + b,
      0,
    );
    if (pending > 0) {
      out.push({
        key: "validasi",
        label: `${pending} catatan menunggu validasi`,
        count: pending,
        href: "/app/validasi",
        tone: "warn",
      });
    }
    const [corr] = await db
      .select({ n: count })
      .from(schema.correctionRequest)
      .where(
        and(
          inArray(schema.correctionRequest.facilityId, pjIds),
          eq(schema.correctionRequest.status, "menunggu"),
        ),
      );
    if (corr.n > 0) {
      out.push({
        key: "koreksi",
        label: `${corr.n} pengajuan koreksi`,
        count: corr.n,
        href: "/app/validasi",
        tone: "warn",
      });
    }
    const [unverified] = await db
      .select({ n: count })
      .from(schema.issue)
      .where(
        and(
          inArray(schema.issue.facilityId, pjIds),
          eq(schema.issue.status, "dilaporkan"),
        ),
      );
    if (unverified.n > 0) {
      out.push({
        key: "kendala-baru",
        label: `${unverified.n} kendala belum diverifikasi`,
        count: unverified.n,
        href: "/app/kendala",
        tone: "info",
      });
    }
  }

  if (viewerIds.length > 0) {
    const [high] = await db
      .select({ n: count })
      .from(schema.issue)
      .where(
        and(
          inArray(schema.issue.facilityId, viewerIds),
          eq(schema.issue.severity, "tinggi"),
          ne(schema.issue.status, "selesai"),
        ),
      );
    if (high.n > 0) {
      out.push({
        key: "kendala-tinggi",
        label: `${high.n} kendala tingkat tinggi terbuka`,
        count: high.n,
        href: "/app/kendala",
        tone: "danger",
      });
    }
  }

  // Everyone who records: what happened to their own work this week.
  const rejected = await Promise.all(
    [
      schema.intake,
      schema.distribution,
      schema.residueShipment,
      schema.lossRecord,
      schema.stockCount,
      schema.batch,
    ].map(async (t) => {
      const [r] = await db
        .select({ n: count })
        .from(t)
        .where(
          and(
            eq(t.recordedBy, user.id),
            eq(t.validationStatus, "ditolak"),
            gte(t.validatedAt, since),
          ),
        );
      return r.n;
    }),
  );
  const rejectedTotal = rejected.reduce((a, b) => a + b, 0);
  if (rejectedTotal > 0) {
    out.push({
      key: "ditolak",
      label: `${rejectedTotal} catatan Anda ditolak minggu ini`,
      count: rejectedTotal,
      href: "/app/catatan",
      tone: "danger",
    });
  }
  const [decided] = await db
    .select({ n: count })
    .from(schema.correctionRequest)
    .where(
      and(
        eq(schema.correctionRequest.requestedBy, user.id),
        ne(schema.correctionRequest.status, "menunggu"),
        gte(schema.correctionRequest.decidedAt, since),
      ),
    );
  if (decided.n > 0) {
    out.push({
      key: "koreksi-diputuskan",
      label: `${decided.n} koreksi Anda sudah diputuskan`,
      count: decided.n,
      href: "/app/catatan",
      tone: "info",
    });
  }
  const [mine] = await db
    .select({ n: count })
    .from(schema.issue)
    .where(
      and(
        eq(schema.issue.picUserId, user.id),
        ne(schema.issue.status, "selesai"),
      ),
    );
  if (mine.n > 0) {
    out.push({
      key: "kendala-pic",
      label: `${mine.n} kendala menjadi tanggung jawab Anda`,
      count: mine.n,
      href: "/app/kendala",
      tone: "warn",
    });
  }
  return out;
}
