import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { buildPull } from "@/server/sync/pull";

// PRD §12.4: master data + status of the user's recent records.
export async function GET(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;
  const data = await buildPull(db, auth.user);
  return Response.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
