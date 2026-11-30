import { MAX_UPLOAD_BYTES, uploadMetaSchema } from "@/lib/attachments";
import { processUpload } from "@/server/attachments/upload";
import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { putObject } from "@/server/storage/s3";

// POST /api/lampiran (PRD §11.4): multipart { file, attachmentId, entityType,
// entityId, sha256 }. The browser never talks to RustFS; this handler does.

/** Room for the multipart envelope around a ≤ 1 MB file. */
const MAX_BODY_BYTES = MAX_UPLOAD_BYTES + 16_384;

const noStore = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;

  // Reject oversized bodies before reading them.
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > MAX_BODY_BYTES) {
    return Response.json(
      { ok: false, message: "Foto terlalu besar (maks. 1 MB)." },
      { status: 413, headers: noStore },
    );
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const meta = uploadMetaSchema.safeParse({
    attachmentId: form?.get("attachmentId"),
    entityType: form?.get("entityType"),
    entityId: form?.get("entityId"),
    sha256: form?.get("sha256"),
  });
  if (!form || !(file instanceof Blob) || !meta.success) {
    return Response.json(
      { ok: false, message: "Format unggahan tidak valid." },
      { status: 400, headers: noStore },
    );
  }

  const result = await processUpload({
    db,
    user: auth.user,
    meta: meta.data,
    bytes: new Uint8Array(await file.arrayBuffer()),
    put: putObject,
  });
  return Response.json(result.body, {
    status: result.status,
    headers: noStore,
  });
}
