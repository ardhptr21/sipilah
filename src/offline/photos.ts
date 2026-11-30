"use client";

import { v7 as uuidv7 } from "uuid";
import {
  MAX_EDGE_PX,
  MAX_UPLOAD_BYTES,
  type ProofEntity,
  TARGET_BYTES,
} from "@/lib/attachments";
import { type AttachmentItem, localDb } from "./db";

// Proof photo capture (PRD §11.4): compress on the device, keep the blob in
// IndexedDB, upload later from the sync engine once the parent record is accepted.

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Long edge ≤ 1280 px, ≤ ~300 KB, WebP (JPEG where WebP encoding is missing). */
export async function compressPhoto(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    MAX_EDGE_PX / Math.max(bitmap.width, bitmap.height),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas tidak tersedia.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  // Safari < 17 silently returns PNG for WebP: check the type and fall back.
  const probe = await canvasToBlob(canvas, "image/webp", 0.8);
  const type = probe?.type === "image/webp" ? "image/webp" : "image/jpeg";
  let best: Blob | null = type === "image/webp" ? probe : null;
  for (const quality of [0.8, 0.7, 0.6, 0.5, 0.4]) {
    const blob = await canvasToBlob(canvas, type, quality);
    if (!blob) continue;
    best = blob;
    if (blob.size <= TARGET_BYTES) break;
  }
  if (!best) throw new Error("Gagal memproses foto.");
  if (best.size > MAX_UPLOAD_BYTES) throw new Error("Foto terlalu besar.");
  return best;
}

export async function sha256Hex(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    await blob.arrayBuffer(),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** Compress and queue a proof photo for a record (works offline). */
export async function queueProofPhoto(
  userId: string,
  entity: ProofEntity,
  entityId: string,
  file: Blob,
): Promise<AttachmentItem> {
  const blob = await compressPhoto(file);
  const item: AttachmentItem = {
    id: uuidv7(),
    userId,
    entity,
    entityId,
    blob,
    mime: blob.type,
    size: blob.size,
    sha256: await sha256Hex(blob),
    status: "menunggu_unggah",
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
  await localDb.attachments.add(item);
  return item;
}
