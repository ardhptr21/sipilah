import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { RecordType } from "@/lib/records";
import { RECORDER_ROLES } from "@/lib/roles";
import type {
  OpResult,
  PushRequest,
  SyncEntity,
  SyncOp,
} from "@/lib/sync-protocol";
import { writeAudit } from "@/server/audit";
import * as schema from "@/server/db/schema";
import { ENTITY_HANDLERS } from "./entities";
import { type Db, OpRejected, type SyncUser } from "./types";

// Sync push (PRD §12.3). Free of "server-only" so it can be tested against PGlite;
// the route handler authenticates and passes the user in. Type-specific rules
// live in ./entities; this file only does the shared protocol.

export type { SyncUser } from "./types";

/** Audit trail entry per sync op: which record it touched and how (FK09). */
const AUDIT_ACTION: Record<SyncEntity, [RecordType | "issue", string]> = {
  intake: ["intake", "buat"],
  residue_shipment: ["residue_shipment", "buat"],
  distribution: ["distribution", "buat"],
  batch_start: ["batch", "mulai"],
  batch_finish: ["batch", "selesai"],
  loss: ["loss", "buat"],
  stock_count: ["stock_count", "buat"],
  issue: ["issue", "lapor"],
};

/** Stable JSON (sorted keys) so the same payload always hashes the same. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function hashPayload(entity: string, payload: unknown): string {
  return createHash("sha256")
    .update(`${entity}:${canonicalJson(payload)}`)
    .digest("hex");
}

function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } };
  return e?.code === "23505" || e?.cause?.code === "23505";
}

const rejected = (opId: string, errors: string[]): OpResult => ({
  opId,
  status: "rejected",
  errors,
});

const conflict = (opId: string, message: string): OpResult => ({
  opId,
  status: "conflict",
  errors: [message],
});

export async function processPush(options: {
  db: Db;
  user: SyncUser;
  request: PushRequest;
  userAgent?: string | null;
}): Promise<OpResult[]> {
  const { db, user, request } = options;
  const now = new Date();

  await db
    .insert(schema.device)
    .values({
      id: request.deviceId,
      userId: user.id,
      userAgent: options.userAgent ?? null,
      lastSeenAt: now,
      reportedPending: request.pending,
    })
    .onConflictDoUpdate({
      target: schema.device.id,
      set: {
        userId: user.id,
        userAgent: options.userAgent ?? null,
        lastSeenAt: now,
        reportedPending: request.pending,
      },
    });

  const results: OpResult[] = [];
  for (const op of request.ops) {
    results.push(await processOp(db, user, request.deviceId, op));
  }

  if (results.some((r) => r.status === "accepted")) {
    await db
      .update(schema.device)
      .set({ lastSyncAt: now })
      .where(eq(schema.device.id, request.deviceId));
  }
  return results;
}

async function processOp(
  db: Db,
  user: SyncUser,
  deviceId: string,
  op: SyncOp,
): Promise<OpResult> {
  const payloadHash = hashPayload(op.entity, op.payload);

  // 1. Replay: same opId already processed → same result, or conflict if the payload changed.
  const replay = await readLedger(db, op.opId, payloadHash);
  if (replay) return replay;

  // 2. Validate with the entity's schema (same rules as on the device).
  const validated = ENTITY_HANDLERS[op.entity].validate(op.payload);
  if (!validated.ok) return rejected(op.opId, validated.errors);
  const record = validated.op;

  // 3. Authorize against the *current* membership (revoked users are rejected).
  const canRecord = user.memberships.some(
    (m) =>
      m.facilityId === record.facilityId &&
      (RECORDER_ROLES as readonly string[]).includes(m.role),
  );
  if (!canRecord) {
    return rejected(op.opId, [
      "Anda tidak lagi punya izin mencatat di TPS 3R ini.",
    ]);
  }

  const refError = await record.checkReferences(db);
  if (refError) return rejected(op.opId, [refError]);

  // 4. Apply + record in the ledger, in one transaction.
  try {
    return await db.transaction(async (tx) => {
      const row = await record.apply(tx, { user, deviceId, opId: op.opId });
      const [entityType, action] = AUDIT_ACTION[op.entity];
      await writeAudit(tx, {
        facilityId: record.facilityId,
        entityType,
        entityId: row.id,
        action,
        after: op.payload,
        actorUserId: user.id,
        opId: op.opId,
      });
      const result: OpResult = {
        opId: op.opId,
        status: "accepted",
        record: row,
      };
      await tx.insert(schema.syncOp).values({
        opId: op.opId,
        userId: user.id,
        deviceId,
        entity: op.entity,
        payloadHash,
        result,
      });
      return result;
    });
  } catch (error) {
    if (error instanceof OpRejected) return rejected(op.opId, [error.message]);
    if (!isUniqueViolation(error)) throw error;
    // Lost a race with a concurrent push of the same op, or the record ID is reused.
    const replayAfterRace = await readLedger(db, op.opId, payloadHash);
    if (replayAfterRace) return replayAfterRace;
    return conflict(
      op.opId,
      "ID catatan sudah dipakai oleh catatan lain. Periksa di Antrean.",
    );
  }
}

async function readLedger(
  db: Db,
  opId: string,
  payloadHash: string,
): Promise<OpResult | null> {
  const [existing] = await db
    .select({
      payloadHash: schema.syncOp.payloadHash,
      result: schema.syncOp.result,
    })
    .from(schema.syncOp)
    .where(eq(schema.syncOp.opId, opId))
    .limit(1);
  if (!existing) return null;
  if (existing.payloadHash === payloadHash) return existing.result as OpResult;
  return conflict(
    opId,
    "Catatan ini sudah terkirim dengan isi berbeda. Ajukan koreksi bila perlu.",
  );
}
