import "server-only";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { cache } from "react";
import { type FacilityRole, homePathFor } from "@/lib/roles";
import { db } from "@/server/db";
import { facility, membership } from "@/server/db/schema";
import { auth } from "./index";

// Data Access Layer for authentication (PRD FK01). Every page, server action and
// route handler authorizes through these helpers. proxy.ts only does optimistic redirects.

export type Membership = {
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  role: FacilityRole;
};

export type CurrentUser = {
  id: string;
  name: string;
  username: string;
  isAdmin: boolean;
  memberships: Membership[];
};

async function loadUser(requestHeaders: Headers): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers: requestHeaders });
  if (!session || session.user.banned) return null;

  const rows = await db
    .select({
      facilityId: facility.id,
      facilityCode: facility.code,
      facilityName: facility.name,
      role: membership.role,
    })
    .from(membership)
    .innerJoin(facility, eq(membership.facilityId, facility.id))
    .where(
      and(
        eq(membership.userId, session.user.id),
        eq(membership.active, true),
        eq(facility.active, true),
      ),
    );

  return {
    id: session.user.id,
    name: session.user.name,
    username: session.user.username ?? session.user.email,
    isAdmin: session.user.role === "admin",
    memberships: rows,
  };
}

/** Current user for this request, or null. Deduplicated per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  return loadUser(await headers());
});

/** Require a signed-in user; otherwise redirect to the login page. */
export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(next ? `/masuk?next=${encodeURIComponent(next)}` : "/masuk");
  }
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!user.isAdmin) forbidden();
  return user;
}

export function hasFacilityRole(
  user: CurrentUser,
  roles: readonly FacilityRole[],
  facilityId?: string,
): boolean {
  return user.memberships.some(
    (m) =>
      roles.includes(m.role) &&
      (facilityId === undefined || m.facilityId === facilityId),
  );
}

/**
 * Require one of `roles`. With `facilityId`, the role must be held at that facility.
 * Pages call this in their render path; it renders the 403 page on failure.
 */
export async function requireRole(
  roles: readonly FacilityRole[],
  facilityId?: string,
): Promise<CurrentUser> {
  const user = await requireUser();
  if (!hasFacilityRole(user, roles, facilityId)) forbidden();
  return user;
}

export { homePathFor };

// ── Route handlers (API) ───────────────────────────────────────────────

export type ApiAuthResult =
  | { ok: true; user: CurrentUser }
  | { ok: false; response: Response };

const json = (status: number, message: string) =>
  Response.json({ error: message }, { status });

/**
 * Authorize an API request. Returns 401 without a valid session and 403 without
 * the required role/facility. Never trust facility IDs from the client without this.
 */
export async function authorizeRequest(
  request: Request,
  rule: {
    roles?: readonly FacilityRole[];
    facilityId?: string;
    admin?: boolean;
  } = {},
): Promise<ApiAuthResult> {
  const user = await loadUser(request.headers);
  if (!user) {
    return {
      ok: false,
      response: json(401, "Sesi berakhir. Silakan masuk lagi."),
    };
  }
  if (rule.admin && !user.isAdmin) {
    return { ok: false, response: json(403, "Akses ditolak.") };
  }
  if (rule.roles && !hasFacilityRole(user, rule.roles, rule.facilityId)) {
    return { ok: false, response: json(403, "Akses ditolak.") };
  }
  return { ok: true, user };
}
