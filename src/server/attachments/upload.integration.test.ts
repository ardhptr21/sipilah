import { beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { v7 as uuidv7 } from "uuid";
import { MAX_UPLOAD_BYTES } from "@/lib/attachments";
import * as schema from "@/server/db/schema";
import { processUpload, type UploadUser } from "./upload";

// Proof upload (PRD §11.4, NFK03 scenarios 12/19) against PGlite + an in-memory store.

const db = drizzle(new PGlite(), { schema, casing: "snake_case" });
const stored = new Map<string, Uint8Array>();
const put = async (key: string, bytes: Uint8Array) => {
  stored.set(key, bytes);
};

let residueId: string;
let cancelledId: string;
let petugas: UploadUser;
let outsider: UploadUser;
let dlh: UploadUser;

const jpeg = (fill = 1, size = 2000) => {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return bytes;
};
const webp = () => {
  const bytes = new Uint8Array(64);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  bytes.set(new TextEncoder().encode("WEBP"), 8);
  return bytes;
};
const sha = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

function upload(
  user: UploadUser,
  bytes: Uint8Array,
  over: Partial<{
    attachmentId: string;
    entityId: string;
    sha256: string;
  }> = {},
) {
  return processUpload({
    db,
    user,
    bytes,
    put,
    meta: {
      attachmentId: over.attachmentId ?? uuidv7(),
      entityType: "residue_shipment",
      entityId: over.entityId ?? residueId,
      sha256: over.sha256 ?? sha(bytes),
    },
  });
}

beforeAll(async () => {
  await migrate(db, { migrationsFolder: "./drizzle" });
  const [f1, f2] = await db
    .insert(schema.facility)
    .values([
      { code: "F1", name: "Satu" },
      { code: "F2", name: "Dua" },
    ])
    .returning();
  const [tpa] = await db
    .insert(schema.partner)
    .values({ facilityId: f1.id, name: "TPA", type: "tpa" })
    .returning();
  await db
    .insert(schema.user)
    .values({ id: "u-p", name: "P", email: "p@x.local", username: "p" });
  const base = {
    facilityId: f1.id,
    occurredAt: new Date(),
    weightDag: 1000,
    method: "perkiraan" as const,
    partnerId: tpa.id,
    staffName: "Sopir",
    recordedBy: "u-p",
    sourceOpId: uuidv7(),
  };
  residueId = uuidv7();
  cancelledId = uuidv7();
  await db.insert(schema.residueShipment).values([
    { ...base, id: residueId },
    { ...base, id: cancelledId, validationStatus: "dibatalkan" },
  ]);
  petugas = {
    id: "u-p",
    memberships: [{ facilityId: f1.id, role: "petugas" }],
  };
  outsider = {
    id: "u-p",
    memberships: [{ facilityId: f2.id, role: "petugas" }],
  };
  dlh = {
    id: "u-p",
    memberships: [{ facilityId: f1.id, role: "pemantau_dlh" }],
  };
});

describe("proof upload", () => {
  test("stores a JPEG and marks the record's proof complete", async () => {
    const bytes = jpeg();
    const result = await upload(petugas, bytes);
    expect(result.status).toBe(200);
    const [row] = await db
      .select()
      .from(schema.residueShipment)
      .where(eq(schema.residueShipment.id, residueId));
    expect(row.proofStatus).toBe("lengkap");
    const [meta] = await db
      .select()
      .from(schema.attachment)
      .where(eq(schema.attachment.id, result.body.attachmentId ?? ""));
    expect(meta.kind).toBe("bukti_residu");
    expect(meta.objectKey).toBe(
      `facility/${meta.facilityId}/residue_shipment/${residueId}/${meta.id}.jpg`,
    );
    expect(stored.get(meta.objectKey)).toEqual(bytes);
  });

  test("accepts WebP by its magic bytes", async () => {
    expect((await upload(petugas, webp())).status).toBe(200);
  });

  test("retry with the same id and bytes is OK without a second upload", async () => {
    const bytes = jpeg(7);
    const attachmentId = uuidv7();
    expect((await upload(petugas, bytes, { attachmentId })).status).toBe(200);
    const before = stored.size;
    const again = await upload(petugas, bytes, { attachmentId });
    expect(again.status).toBe(200);
    expect(stored.size).toBe(before);
  });

  test("same id with different bytes is a conflict", async () => {
    const attachmentId = uuidv7();
    await upload(petugas, jpeg(3), { attachmentId });
    expect((await upload(petugas, jpeg(4), { attachmentId })).status).toBe(409);
  });

  test("rejects non-image bytes even if declared as an image", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
    expect((await upload(petugas, png)).status).toBe(415);
  });

  test("rejects a checksum mismatch", async () => {
    const result = await upload(petugas, jpeg(), { sha256: "0".repeat(64) });
    expect(result.status).toBe(400);
  });

  test("rejects files over 1 MB", async () => {
    const big = jpeg(1, MAX_UPLOAD_BYTES + 1);
    expect((await upload(petugas, big)).status).toBe(413);
  });

  test("another facility's petugas is refused (403)", async () => {
    expect((await upload(outsider, jpeg())).status).toBe(403);
  });

  test("DLH cannot upload (read-only role)", async () => {
    expect((await upload(dlh, jpeg())).status).toBe(403);
  });

  test("unknown record is 404 (device retries later)", async () => {
    expect((await upload(petugas, jpeg(), { entityId: uuidv7() })).status).toBe(
      404,
    );
  });

  test("cancelled record is refused", async () => {
    expect(
      (await upload(petugas, jpeg(), { entityId: cancelledId })).status,
    ).toBe(409);
  });
});
