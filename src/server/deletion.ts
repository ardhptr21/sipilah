import { writeAudit } from "@/server/audit";
import type { Db, Tx } from "@/server/sync/types";

// Hard delete for master data, facilities and accounts (FK12). Only possible
// when nothing references the row: every foreign key from records is
// ON DELETE RESTRICT, so Postgres refuses and we answer "in use" instead of
// silently rewriting history. The delete and its "hapus" audit row (with the
// full deleted values) commit together. Free of "server-only" for tests.

export type DeleteResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "in_use" };

/** 23503 foreign_key_violation (NO ACTION), 23001 restrict_violation (RESTRICT). */
const IN_USE_CODES = new Set(["23503", "23001"]);

export function isForeignKeyViolation(error: unknown) {
  const e = error as { code?: string; cause?: { code?: string } };
  return (
    IN_USE_CODES.has(e?.code ?? "") || IN_USE_CODES.has(e?.cause?.code ?? "")
  );
}

export async function deleteAudited(
  db: Db,
  options: {
    entityType: string;
    entityId: string;
    actorUserId: string;
    /** Facility for the audit row; defaults to the deleted row's facilityId. */
    facilityId?: string | null;
    /** Delete the row and return it (`.returning()`), or undefined if absent. */
    remove: (tx: Tx) => Promise<Record<string, unknown> | undefined>;
  },
): Promise<DeleteResult> {
  try {
    return await db.transaction(async (tx) => {
      const row = await options.remove(tx);
      if (!row) return { ok: false, reason: "not_found" } as const;
      await writeAudit(tx, {
        facilityId:
          options.facilityId !== undefined
            ? options.facilityId
            : ((row.facilityId as string | undefined) ?? null),
        entityType: options.entityType,
        entityId: options.entityId,
        action: "hapus",
        before: row,
        actorUserId: options.actorUserId,
      });
      return { ok: true } as const;
    });
  } catch (error) {
    if (isForeignKeyViolation(error)) return { ok: false, reason: "in_use" };
    throw error;
  }
}

export const IN_USE_MESSAGE =
  "Tidak bisa dihapus: masih dipakai catatan atau data lain. Nonaktifkan saja agar riwayat tetap utuh.";
