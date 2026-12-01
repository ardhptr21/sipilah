import Dexie, { type EntityTable } from "dexie";
import type { ProofEntity } from "@/lib/attachments";
import type {
  MasterData,
  OpResult,
  SyncEntity,
  SyncOp,
} from "@/lib/sync-protocol";

// On-device storage (PRD §12.2). Everything is scoped by userId so a shared phone
// never mixes two people's queues. Passwords are never stored here (NFK10).

export type OutboxStatus =
  | "pending" // saved on device, not yet accepted by the server
  | "syncing"
  | "synced" // accepted by the server
  | "needs_review"; // rejected or conflict: see `errors`

export type OutboxItem = {
  opId: string;
  userId: string;
  entity: SyncEntity;
  kind: SyncOp["kind"];
  entityId: string;
  payload: unknown;
  createdAt: string;
  status: OutboxStatus;
  attempts: number;
  lastAttemptAt?: string;
  errors?: string[];
  result?: OpResult;
  /** Short human summary for the Antrean list, e.g. "Organik · 50,00 kg". */
  summary: string;
  /** Not sent before this time (ISO): the "Batalkan" window after saving. */
  holdUntil?: string;
};

/** Server-side status of a record, refreshed on every pull. */
export type RecordStatusRow = {
  id: string;
  userId: string;
  validationStatus: string;
  dupFlag: boolean;
  version: number;
};

export type AttachmentStatus =
  | "menunggu_unggah" // waiting for the parent record to sync, or for signal
  | "terunggah" // server stored it; blob removed from the device
  | "gagal"; // rejected (see `error`); user may retry or remove

/** Proof photo queue (PRD §12.2 `attachments`). Blob kept until the server confirms. */
export type AttachmentItem = {
  id: string;
  userId: string;
  entity: ProofEntity;
  entityId: string;
  blob?: Blob;
  mime: string;
  size: number;
  sha256: string;
  status: AttachmentStatus;
  attempts: number;
  error?: string;
  createdAt: string;
};

export type RefRow = { userId: string; master: MasterData; pulledAt: string };

export type MetaRow = { key: string; value: unknown };

export class SipilahDb extends Dexie {
  outbox!: EntityTable<OutboxItem, "opId">;
  records!: EntityTable<RecordStatusRow, "id">;
  ref!: EntityTable<RefRow, "userId">;
  meta!: EntityTable<MetaRow, "key">;
  attachments!: EntityTable<AttachmentItem, "id">;

  constructor() {
    super("sipilah");
    this.version(1).stores({
      outbox: "opId, userId, [userId+status], createdAt",
      records: "id, userId",
      ref: "userId",
      meta: "key",
    });
    this.version(2).stores({
      attachments: "id, userId, [userId+status], entityId",
    });
  }
}

export const localDb = new SipilahDb();

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await localDb.meta.get(key))?.value as T | undefined;
}

export async function setMeta(key: string, value: unknown) {
  await localDb.meta.put({ key, value });
}

/** Stable per-browser device ID (PRD §12.2 `meta.deviceId`). */
export async function getDeviceId(): Promise<string> {
  const existing = await getMeta<string>("deviceId");
  if (existing) return existing;
  const id = crypto.randomUUID();
  await setMeta("deviceId", id);
  return id;
}
