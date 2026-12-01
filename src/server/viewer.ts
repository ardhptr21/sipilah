import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { forbidden } from "next/navigation";
import { MONITOR_ROLES } from "@/lib/roles";
import { requireUser } from "@/server/auth/session";
import { db } from "@/server/db";
import { facility } from "@/server/db/schema";

/**
 * Facilities the signed-in user may monitor (PJ, DLH; admins see all). Pages for
 * dashboards, the mass balance and reports call this; nobody else gets in.
 */
export async function requireViewer(next: string) {
  const user = await requireUser(next);
  const ids = user.memberships
    .filter((m) => (MONITOR_ROLES as readonly string[]).includes(m.role))
    .map((m) => m.facilityId);
  if (!user.isAdmin && ids.length === 0) forbidden();
  const facilities = await db
    .select({ id: facility.id, name: facility.name, code: facility.code })
    .from(facility)
    // Deactivated facilities are not offered (members lose access to them too).
    .where(user.isAdmin ? eq(facility.active, true) : inArray(facility.id, ids))
    .orderBy(asc(facility.name));
  if (facilities.length === 0) forbidden();
  return { user, facilities };
}
