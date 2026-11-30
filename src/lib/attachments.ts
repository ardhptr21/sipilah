import { z } from "zod";

// Proof photos (PRD §11.4). Shared by the device queue and /api/lampiran.

/** Hard server limit; the device compresses to ~300 KB so this is generous. */
export const MAX_UPLOAD_BYTES = 1_000_000;
/** Device-side compression targets. */
export const MAX_EDGE_PX = 1280;
export const TARGET_BYTES = 300_000;

/** Which record types take proof photos, and the photo kind for each. */
export const PROOF_KIND = {
  distribution: "bukti_serah_terima",
  residue_shipment: "bukti_residu",
  issue: "foto_kendala",
} as const;
export type ProofEntity = keyof typeof PROOF_KIND;
export const PROOF_ENTITIES = Object.keys(PROOF_KIND) as ProofEntity[];

export const uploadMetaSchema = z.object({
  attachmentId: z.uuid(),
  entityType: z.enum(PROOF_ENTITIES as [ProofEntity, ...ProofEntity[]]),
  entityId: z.uuid(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/, "Checksum tidak valid."),
});
export type UploadMeta = z.infer<typeof uploadMetaSchema>;

export type ImageType = {
  mime: "image/jpeg" | "image/webp";
  ext: "jpg" | "webp";
};

/** Real file type from magic bytes; the declared MIME type is never trusted. */
export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  const ascii = (from: number, to: number) =>
    String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

export const PROOF_STATUS_LABEL: Record<string, string> = {
  lengkap: "Bukti lengkap",
  belum_lengkap: "Bukti belum lengkap",
};
