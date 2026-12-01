"use client";

import { v7 as uuidv7 } from "uuid";
import {
  MAX_OPS_PER_PUSH,
  type PullResponse,
  type PushResponse,
  type SyncEntity,
  type SyncOp,
} from "@/lib/sync-protocol";
import { getDeviceId, localDb, type OutboxItem, setMeta } from "./db";

// Foreground sync engine (PRD §12.3–12.5). Triggers: start, `online`, tab visible,
// 10 s after a new op (its undo window), every 30 s while ops are pending, and
// the manual button.
// Background Sync is deliberately not relied on (Safari/Firefox lack it).

export type SyncState =
  | "idle"
  | "syncing"
  | "offline"
  | "needs_login" // 401: ops are kept; user must sign in again
  | "error";

export const syncStateKey = (userId: string) => `syncState:${userId}`;
export const lastSyncKey = (userId: string) => `lastSyncAt:${userId}`;
export const lastErrorKey = (userId: string) => `lastSyncError:${userId}`;

const REQUEST_EVENT = "sipilah:sync-request";
const INTERVAL_MS = 30_000;
/** How long a new record waits before sending, so "Batalkan" can take it back. */
export const UNDO_WINDOW_MS = 10_000;
const TIMEOUT_MS = 20_000;

let running: Promise<void> | null = null;
let again = false;

/** Ask the engine to sync soon (coalesced; safe to call often). */
export function requestSync() {
  window.dispatchEvent(new Event(REQUEST_EVENT));
}

async function fetchJson<T>(
  url: string,
  init?: RequestInit,
): Promise<{ status: number; data: T | null }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => null)) as T | null;
    return { status: res.status, data };
  } finally {
    clearTimeout(timer);
  }
}

async function pushPending(userId: string): Promise<"ok" | "needs_login"> {
  const deviceId = await getDeviceId();
  for (;;) {
    const batch = await localDb.outbox
      .where("[userId+status]")
      .anyOf([
        [userId, "pending"],
        [userId, "syncing"], // interrupted mid-push: safe to resend (idempotent)
      ])
      .sortBy("createdAt");
    // Skip records still inside their undo window (see enqueueRecord).
    const nowMs = Date.now();
    const ready = batch.filter(
      (item) =>
        item.status === "syncing" ||
        !item.holdUntil ||
        new Date(item.holdUntil).getTime() <= nowMs,
    );
    if (ready.length === 0) return "ok";
    const chunk = ready.slice(0, MAX_OPS_PER_PUSH);
    const now = new Date().toISOString();

    await localDb.outbox.bulkUpdate(
      chunk.map((item) => ({
        key: item.opId,
        changes: {
          status: "syncing" as const,
          attempts: item.attempts + 1,
          lastAttemptAt: now,
        },
      })),
    );

    const ops: SyncOp[] = chunk.map((item) => ({
      opId: item.opId,
      entity: item.entity,
      kind: item.kind,
      payload: item.payload,
      createdAt: item.createdAt,
    }));
    const pending = await localDb.outbox
      .where("[userId+status]")
      .anyOf([
        [userId, "pending"],
        [userId, "syncing"],
      ])
      .count();

    let response: { status: number; data: PushResponse | null };
    try {
      response = await fetchJson<PushResponse>("/api/sync/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId, pending, ops }),
      });
    } catch (error) {
      await revertToPending(chunk);
      throw error;
    }

    if (response.status === 401) {
      await revertToPending(chunk);
      return "needs_login";
    }
    if (response.status !== 200 || !response.data) {
      await revertToPending(chunk);
      throw new Error(`Server menolak sinkronisasi (${response.status}).`);
    }

    // Never mark an op synced unless the server explicitly accepted it.
    await localDb.transaction(
      "rw",
      localDb.outbox,
      localDb.records,
      async () => {
        for (const result of response.data?.results ?? []) {
          if (result.status === "accepted" && result.record) {
            await localDb.outbox.update(result.opId, {
              status: "synced",
              result,
              errors: undefined,
            });
            await localDb.records.put({ ...result.record, userId });
          } else {
            await localDb.outbox.update(result.opId, {
              status: "needs_review",
              result,
              errors: result.errors ?? ["Ditolak server."],
            });
          }
        }
      },
    );
    if (chunk.length < MAX_OPS_PER_PUSH) return "ok";
  }
}

async function revertToPending(chunk: OutboxItem[]) {
  await localDb.outbox.bulkUpdate(
    chunk.map((item) => ({
      key: item.opId,
      changes: { status: "pending" as const },
    })),
  );
}

async function pull(userId: string): Promise<"ok" | "needs_login"> {
  const { status, data } = await fetchJson<PullResponse>("/api/sync/pull");
  if (status === 401) return "needs_login";
  if (status !== 200 || !data)
    throw new Error(`Gagal memuat data (${status}).`);
  await localDb.transaction("rw", localDb.ref, localDb.records, async () => {
    await localDb.ref.put({
      userId,
      master: data.master,
      pulledAt: data.serverTime,
    });
    await localDb.records.bulkPut(
      data.records.map((r) => ({
        id: r.id,
        userId,
        validationStatus: r.validationStatus,
        dupFlag: r.dupFlag,
        version: r.version,
      })),
    );
  });
  return "ok";
}

/**
 * Upload queued proof photos (PRD §11.4) whose parent record is no longer
 * waiting in this device's outbox. The blob is dropped only after a 200.
 */
async function uploadPhotos(userId: string): Promise<"ok" | "needs_login"> {
  const queued = await localDb.attachments
    .where("[userId+status]")
    .equals([userId, "menunggu_unggah"])
    .sortBy("createdAt");
  for (const item of queued) {
    const parent = await localDb.outbox
      .where("userId")
      .equals(userId)
      .filter((o) => o.entityId === item.entityId && o.status !== "synced")
      .first();
    if (parent || !item.blob) continue; // parent not accepted yet

    const form = new FormData();
    form.set(
      "file",
      item.blob,
      `${item.id}.${item.mime === "image/webp" ? "webp" : "jpg"}`,
    );
    form.set("attachmentId", item.id);
    form.set("entityType", item.entity);
    form.set("entityId", item.entityId);
    form.set("sha256", item.sha256);

    const { status, data } = await fetchJson<{ message?: string }>(
      "/api/lampiran",
      { method: "POST", body: form },
    );
    if (status === 401) return "needs_login";
    if (status === 200) {
      await localDb.attachments.update(item.id, {
        status: "terunggah",
        blob: undefined,
        error: undefined,
        attempts: item.attempts + 1,
      });
    } else if (status === 404 || status >= 500) {
      // Parent not on the server yet, or a server hiccup: retry next run.
      await localDb.attachments.update(item.id, {
        attempts: item.attempts + 1,
        error: data?.message,
      });
    } else {
      await localDb.attachments.update(item.id, {
        status: "gagal",
        attempts: item.attempts + 1,
        error: data?.message ?? `Ditolak server (${status}).`,
      });
    }
  }
  return "ok";
}

/** Put a failed photo back in the queue. */
export async function retryPhoto(userId: string, id: string) {
  await localDb.attachments.update(id, {
    status: "menunggu_unggah",
    error: undefined,
  });
  await syncNow(userId);
}

/** Remove a photo the user decided not to send. */
export async function discardPhoto(id: string) {
  const item = await localDb.attachments.get(id);
  if (item && item.status !== "terunggah") {
    await localDb.attachments.delete(id);
  }
}

async function runOnce(userId: string) {
  if (!navigator.onLine) {
    await setMeta(syncStateKey(userId), "offline");
    return;
  }
  await setMeta(syncStateKey(userId), "syncing");
  try {
    const pushed = await pushPending(userId);
    const pulled = pushed === "ok" ? await pull(userId) : pushed;
    const uploaded = pulled === "ok" ? await uploadPhotos(userId) : pulled;
    if (uploaded === "needs_login") {
      await setMeta(syncStateKey(userId), "needs_login");
      return;
    }
    await setMeta(lastSyncKey(userId), new Date().toISOString());
    await setMeta(lastErrorKey(userId), null);
    await setMeta(syncStateKey(userId), "idle");
  } catch (error) {
    const offline = !navigator.onLine;
    await setMeta(syncStateKey(userId), offline ? "offline" : "error");
    await setMeta(
      lastErrorKey(userId),
      offline
        ? null
        : error instanceof Error
          ? error.message
          : "Gagal sinkron.",
    );
  }
}

/** Run a sync now; concurrent calls are coalesced into at most one extra run. */
export function syncNow(userId: string): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await runOnce(userId);
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Start triggers for the signed-in user. Returns a cleanup function. */
export function startSyncEngine(userId: string): () => void {
  const trigger = () => void syncNow(userId);
  const onVisible = () => {
    if (document.visibilityState === "visible") trigger();
  };
  const onOffline = () => void setMeta(syncStateKey(userId), "offline");

  window.addEventListener(REQUEST_EVENT, trigger);
  window.addEventListener("online", trigger);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);
  const timer = window.setInterval(async () => {
    const pending = await countUnsent(userId);
    if (pending > 0) trigger();
  }, INTERVAL_MS);

  // Ask the browser not to evict our data (PRD §12.6). Best effort.
  void navigator.storage?.persist?.().catch(() => undefined);
  trigger();

  return () => {
    window.removeEventListener(REQUEST_EVENT, trigger);
    window.removeEventListener("online", trigger);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(timer);
  };
}

/** Records and photos not yet safely on the server (blocks logout). */
export async function countUnsent(userId: string) {
  const [records, photos] = await Promise.all([
    localDb.outbox
      .where("[userId+status]")
      .anyOf([
        [userId, "pending"],
        [userId, "syncing"],
        [userId, "needs_review"],
      ])
      .count(),
    localDb.attachments
      .where("[userId+status]")
      .anyOf([
        [userId, "menunggu_unggah"],
        [userId, "gagal"],
      ])
      .count(),
  ]);
  return records + photos;
}

/**
 * Save a new record on the device first (PRD FK10), then nudge the engine.
 * Works for every offline record type; the payload's `id` is the record ID.
 */
export async function enqueueRecord(
  userId: string,
  entity: SyncEntity,
  payload: { id: string },
  summary: string,
) {
  const item: OutboxItem = {
    opId: uuidv7(),
    userId,
    entity,
    kind: "create",
    entityId: payload.id,
    payload,
    createdAt: new Date().toISOString(),
    status: "pending",
    attempts: 0,
    summary,
    holdUntil: new Date(Date.now() + UNDO_WINDOW_MS).toISOString(),
  };
  await localDb.outbox.add(item);
  // Sync once the undo window closes (other triggers skip held records).
  window.setTimeout(requestSync, UNDO_WINDOW_MS + 250);
  return item;
}

/**
 * "Batalkan" right after saving: removes the record (and any photo queued for
 * it) while it is still only on this device. Returns false once it is being
 * sent or already sent; then a correction request is the way.
 */
export async function undoRecord(opId: string): Promise<boolean> {
  return localDb.transaction(
    "rw",
    localDb.outbox,
    localDb.attachments,
    async () => {
      const item = await localDb.outbox.get(opId);
      if (!item || item.status !== "pending") return false;
      await localDb.outbox.delete(opId);
      await localDb.attachments
        .where("entityId")
        .equals(item.entityId)
        .filter((a) => a.status === "menunggu_unggah")
        .delete();
      return true;
    },
  );
}

/** Manual "Sinkronkan": send held records now instead of waiting. */
export async function releaseHolds(userId: string) {
  await localDb.outbox
    .where("[userId+status]")
    .equals([userId, "pending"])
    .modify((item) => {
      item.holdUntil = undefined;
    });
}

/** Retry an op that needs review (e.g. after access was restored). */
export async function retryOp(userId: string, opId: string) {
  await localDb.outbox.update(opId, { status: "pending", errors: undefined });
  await syncNow(userId);
}

/** Drop an op the user decided not to send (only allowed for needs_review). */
export async function discardOp(opId: string) {
  const item = await localDb.outbox.get(opId);
  if (item?.status === "needs_review") await localDb.outbox.delete(opId);
}

/** On logout: remove this user's cached master data and synced history. */
export async function clearLocalUserData(userId: string) {
  await localDb.transaction(
    "rw",
    localDb.outbox,
    localDb.records,
    localDb.ref,
    localDb.attachments,
    async () => {
      await localDb.outbox
        .where("[userId+status]")
        .equals([userId, "synced"])
        .delete();
      await localDb.attachments
        .where("[userId+status]")
        .equals([userId, "terunggah"])
        .delete();
      await localDb.records.where("userId").equals(userId).delete();
      await localDb.ref.delete(userId);
    },
  );
}
