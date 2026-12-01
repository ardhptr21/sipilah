import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { notificationsFor } from "@/server/notifications";

// GET /api/notifikasi: counts for the bell in the app header. Never cached.
export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const items = await notificationsFor(db, auth.user);
  return Response.json(
    { items, total: items.reduce((s, i) => s + i.count, 0) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
