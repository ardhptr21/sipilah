import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Optimistic check only (PRD FK01): no session cookie → send to /masuk.
// Real authorization happens in the Data Access Layer (src/server/auth/session.ts).
export function proxy(request: NextRequest) {
  const hasSession = Boolean(getSessionCookie(request));
  const { pathname, search } = request.nextUrl;

  if (!hasSession && pathname.startsWith("/app")) {
    const url = new URL("/masuk", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*"],
};
