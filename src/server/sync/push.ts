import { createHash } from "node:crypto";
import { and, between, eq, ne } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { type IntakePayload, intakePayloadSchema } from "@/lib/intake";
import { RECORDER_ROLES } from "@/lib/roles";
import type { OpResult, PushRequest, SyncOp } from "@/lib/sync-protocol";
import * as schema from "@/server/db/schema";

// Sync push (PRD §12.3). Free of "server-only" so it can be tested against PGlite;
// the route handler authenticates and passes the user in.

// biome-ignore lint/suspicious/noExplicitAny: any drizzle pg driver (postgres-js / PGlite)
type Db = PgDatabase<PgQueryResultHKT, typeof schema, any>;

export type SyncUser = {
  id: string;
  memberships: { facilityId: string; role: string }[];
};

const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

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

  // 2. Validate.
  const parsed = intakePayloadSchema.safeParse(op.payload);
  if (!parsed.success) {
    return rejected(
      op.opId,
      parsed.error.issues.map((i) => i.message),
    );
  }
  const payload = parsed.data;

  // 3. Authorize against the *current* membership (revoked users are rejected).
  const canRecord = user.memberships.some(
    (m) =>
      m.facilityId === payload.facilityId &&
      (RECORDER_ROLES as readonly string[]).includes(m.role),
  );
  if (!canRecord) {
    return rejected(op.opId, [
      "Anda tidak lagi punya izin mencatat di TPS 3R ini.",
    ]);
  }

  const refError = await checkReferences(db, payload);
  if (refError) return rejected(op.opId, [refError]);

  // 4. Apply + record in one transaction.
  try {
    return await db.transaction(async (tx) => {
      const dupFlag = await looksDuplicate(tx, user.id, payload);
      const [row] = await tx
        .insert(schema.intake)
        .values({
          id: payload.id,
          facilityId: payload.facilityId,
          occurredAt: new Date(payload.occurredAt),
          serviceAreaId: payload.serviceAreaId,
          categoryId: payload.categoryId,
          containerId: payload.containerId,
          grossDag: payload.grossDag,
          tareDag: payload.tareDag,
          method: payload.method,
          note: payload.note || null,
          dupFlag,
          recordedBy: user.id,
          deviceId,
          sourceOpId: op.opId,
        })
        .returning({
          id: schema.intake.id,
          validationStatus: schema.intake.validationStatus,
          dupFlag: schema.intake.dupFlag,
          version: schema.intake.version,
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

async function checkReferences(
  db: Db,
  payload: IntakePayload,
): Promise<string | null> {
  const [area] = await db
    .select({
      facilityId: schema.serviceArea.facilityId,
      active: schema.serviceArea.active,
    })
    .from(schema.serviceArea)
    .where(eq(schema.serviceArea.id, payload.serviceAreaId))
    .limit(1);
  if (!area || area.facilityId !== payload.facilityId) {
    return "Wilayah asal tidak terdaftar di TPS 3R ini.";
  }

  const [category] = await db
    .select({ id: schema.wasteCategory.id })
    .from(schema.wasteCategory)
    .where(eq(schema.wasteCategory.id, payload.categoryId))
    .limit(1);
  if (!category) return "Kategori sampah tidak dikenal.";

  if (payload.containerId) {
    const [container] = await db
      .select({ id: schema.container.id })
      .from(schema.container)
      .where(eq(schema.container.id, payload.containerId))
      .limit(1);
    if (!container) return "Wadah tidak dikenal.";
  }
  // Inactive master data is accepted on purpose: an offline device may hold a
  // record made before the item was deactivated.
  return null;
}

async function looksDuplicate(
  db: Pick<Db, "select">,
  userId: string,
  payload: IntakePayload,
): Promise<boolean> {
  const at = new Date(payload.occurredAt).getTime();
  const [match] = await db
    .select({ id: schema.intake.id })
    .from(schema.intake)
    .where(
      and(
        eq(schema.intake.recordedBy, userId),
        eq(schema.intake.categoryId, payload.categoryId),
        eq(schema.intake.serviceAreaId, payload.serviceAreaId),
        eq(schema.intake.netDag, payload.grossDag - payload.tareDag),
        ne(schema.intake.validationStatus, "dibatalkan"),
        between(
          schema.intake.occurredAt,
          new Date(at - DUPLICATE_WINDOW_MS),
          new Date(at + DUPLICATE_WINDOW_MS),
        ),
      ),
    )
    .limit(1);
  return Boolean(match);
}
