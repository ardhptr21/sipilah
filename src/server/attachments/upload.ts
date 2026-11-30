import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  detectImageType,
  MAX_UPLOAD_BYTES,
  PROOF_KIND,
  type ProofEntity,
  type UploadMeta,
} from "@/lib/attachments";
import { RECORDER_ROLES } from "@/lib/roles";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import type { Db } from "@/server/sync/types";

// Proof upload (PRD §11.4). Free of "server-only" so it can be tested on PGlite;
// the route handler authenticates and passes the RustFS `put` function in.

export type UploadUser = {
  id: string;
  isAdmin?: boolean;
  memberships: { facilityId: string; role: string }[];
};

export type UploadResult = {
  status: 200 | 400 | 403 | 404 | 409 | 413 | 415;
  body: { ok: boolean; message: string; attachmentId?: string };
};

const PARENT = {
  distribution: schema.distribution,
  residue_shipment: schema.residueShipment,
  issue: schema.issue,
} satisfies Record<ProofEntity, unknown>;

export function objectKey(input: {
  facilityId: string;
  entityType: string;
  entityId: string;
  attachmentId: string;
  ext: string;
}) {
  // IDs only: no names, plates or other personal data (PRD §11.4).
  return `facility/${input.facilityId}/${input.entityType}/${input.entityId}/${input.attachmentId}.${input.ext}`;
}

const fail = (
  status: UploadResult["status"],
  message: string,
): UploadResult => ({
  status,
  body: { ok: false, message },
});

export async function processUpload(options: {
  db: Db;
  user: UploadUser;
  meta: UploadMeta;
  bytes: Uint8Array;
  put: (key: string, bytes: Uint8Array, contentType: string) => Promise<void>;
}): Promise<UploadResult> {
  const { db, user, meta, bytes } = options;
  const parent = PARENT[meta.entityType];

  // 1. Entity exists, user may write to its facility, not cancelled.
  const [record] = await db
    .select({
      facilityId: parent.facilityId,
      validationStatus: parent.validationStatus,
    })
    .from(parent)
    .where(eq(parent.id, meta.entityId))
    .limit(1);
  if (!record) return fail(404, "Catatan belum ada di server.");
  const canWrite = user.memberships.some(
    (m) =>
      m.facilityId === record.facilityId &&
      (RECORDER_ROLES as readonly string[]).includes(m.role),
  );
  if (!canWrite && !user.isAdmin) return fail(403, "Akses ditolak.");
  if (record.validationStatus === "dibatalkan") {
    return fail(409, "Catatan sudah dibatalkan.");
  }

  // 2. Size, real type, checksum.
  if (bytes.length === 0) return fail(400, "Berkas kosong.");
  if (bytes.length > MAX_UPLOAD_BYTES)
    return fail(413, "Foto terlalu besar (maks. 1 MB).");
  const type = detectImageType(bytes);
  if (!type) return fail(415, "Hanya foto JPEG atau WebP.");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (sha256 !== meta.sha256)
    return fail(400, "Checksum tidak cocok. Coba lagi.");

  // 3. Idempotent on attachmentId.
  const [existing] = await db
    .select({
      sha256: schema.attachment.sha256,
      entityId: schema.attachment.entityId,
    })
    .from(schema.attachment)
    .where(eq(schema.attachment.id, meta.attachmentId))
    .limit(1);
  if (existing) {
    if (existing.sha256 === sha256 && existing.entityId === meta.entityId) {
      return {
        status: 200,
        body: {
          ok: true,
          message: "Sudah terunggah.",
          attachmentId: meta.attachmentId,
        },
      };
    }
    return fail(409, "ID foto sudah dipakai untuk berkas lain.");
  }

  // 4. Store the object first; a retry after a failed DB step rewrites the same key.
  const key = objectKey({
    facilityId: record.facilityId,
    entityType: meta.entityType,
    entityId: meta.entityId,
    attachmentId: meta.attachmentId,
    ext: type.ext,
  });
  await options.put(key, bytes, type.mime);

  await db.transaction(async (tx) => {
    await tx
      .insert(schema.attachment)
      .values({
        id: meta.attachmentId,
        facilityId: record.facilityId,
        entityType: meta.entityType,
        entityId: meta.entityId,
        kind: PROOF_KIND[meta.entityType],
        objectKey: key,
        mime: type.mime,
        sizeBytes: bytes.length,
        sha256,
        uploadedBy: user.id,
      })
      .onConflictDoNothing();
    // Issue photos are evidence only; deliveries track proof completeness.
    if (meta.entityType === "distribution") {
      await tx
        .update(schema.distribution)
        .set({ proofStatus: "lengkap" })
        .where(eq(schema.distribution.id, meta.entityId));
    } else if (meta.entityType === "residue_shipment") {
      await tx
        .update(schema.residueShipment)
        .set({ proofStatus: "lengkap" })
        .where(eq(schema.residueShipment.id, meta.entityId));
    }
    await writeAudit(tx, {
      facilityId: record.facilityId,
      entityType: meta.entityType,
      entityId: meta.entityId,
      action: "unggah_bukti",
      after: {
        attachmentId: meta.attachmentId,
        sha256,
        sizeBytes: bytes.length,
      },
      actorUserId: user.id,
    });
  });

  return {
    status: 200,
    body: {
      ok: true,
      message: "Foto terunggah.",
      attachmentId: meta.attachmentId,
    },
  };
}

/** Facility of an attachment, for read permission checks. */
export async function findAttachment(db: Db, id: string) {
  const [row] = await db
    .select({
      facilityId: schema.attachment.facilityId,
      objectKey: schema.attachment.objectKey,
      mime: schema.attachment.mime,
    })
    .from(schema.attachment)
    .where(eq(schema.attachment.id, id))
    .limit(1);
  return row ?? null;
}
