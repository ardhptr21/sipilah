import { homePathFor } from "@/lib/roles";
import { authorizeRequest } from "@/server/auth/session";

// Current user + memberships. The PWA caches this so the offline UI knows who is
// signed in and which facility to record for (PRD FK10). Never cached by the SW.
export async function GET(request: Request) {
  const result = await authorizeRequest(request);
  if (!result.ok) return result.response;
  const { user } = result;
  return Response.json(
    { user, home: homePathFor(user) },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
