import { MONITOR_ROLES, RECORDER_ROLES } from "./roles";

// Pure access predicates (PRD FK01, NFK03), shared by route handlers and tests.
// Every check is per facility: a role at facility A grants nothing at facility B.

export type AccessUser = {
  isAdmin?: boolean;
  memberships: { facilityId: string; role: string }[];
};

const holds = (
  user: AccessUser,
  facilityId: string,
  roles?: readonly string[],
) =>
  user.memberships.some(
    (m) => m.facilityId === facilityId && (!roles || roles.includes(m.role)),
  );

/** Any role at the facility (e.g. viewing a proof photo). */
export function canViewFacility(user: AccessUser, facilityId: string) {
  return Boolean(user.isAdmin) || holds(user, facilityId);
}

/** Dashboards, mass balance and CSV export: PJ or DLH at the facility. */
export function canReadReports(user: AccessUser, facilityId: string) {
  return Boolean(user.isAdmin) || holds(user, facilityId, MONITOR_ROLES);
}

/** Recording and delivery confirmation: petugas or PJ at the facility. */
export function canRecord(user: AccessUser, facilityId: string) {
  return Boolean(user.isAdmin) || holds(user, facilityId, RECORDER_ROLES);
}
