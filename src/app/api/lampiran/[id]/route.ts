import { z } from "zod";
import { findAttachment } from "@/server/attachments/upload";
import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { getObject } from "@/server/storage/s3";

// GET /api/lampiran/[id] (PRD §11.4): permission check, then stream from RustFS.
// Any role at the attachment's facility may view; the service worker never caches it.

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/lampiran/[id]">,
) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "Tidak ditemukan." }, { status: 404 });
  }
  const found = await findAttachment(db, id);
  if (!found) {
    return Response.json({ error: "Tidak ditemukan." }, { status: 404 });
  }
  const allowed =
    auth.user.isAdmin ||
    auth.user.memberships.some((m) => m.facilityId === found.facilityId);
  if (!allowed) {
    return Response.json({ error: "Akses ditolak." }, { status: 403 });
  }

  const object = await getObject(found.objectKey);
  return new Response(object.stream, {
    headers: {
      "Content-Type": found.mime,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      ...(object.contentLength
        ? { "Content-Length": String(object.contentLength) }
        : {}),
    },
  });
}
