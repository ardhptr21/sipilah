import { pushRequestSchema } from "@/lib/sync-protocol";
import { authorizeRequest } from "@/server/auth/session";
import { db } from "@/server/db";
import { processPush } from "@/server/sync/push";

// PRD §12.3. Auth + membership are re-checked on every push (FK01).
export async function POST(request: Request) {
  const auth = await authorizeRequest(request);
  if (!auth.ok) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = pushRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Format sinkronisasi tidak valid." },
      { status: 400 },
    );
  }

  const results = await processPush({
    db,
    user: auth.user,
    request: parsed.data,
    userAgent: request.headers.get("user-agent"),
  });
  return Response.json(
    { results, serverTime: new Date().toISOString() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
