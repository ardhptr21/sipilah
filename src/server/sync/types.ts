import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import type { z } from "zod";
import type { AcceptedRecord } from "@/lib/sync-protocol";
import type * as schema from "@/server/db/schema";

// Shared types for sync handlers. Free of "server-only" so tests can use PGlite.

// biome-ignore lint/suspicious/noExplicitAny: any drizzle pg driver (postgres-js / PGlite)
export type Db = PgDatabase<PgQueryResultHKT, typeof schema, any>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type SyncUser = {
  id: string;
  memberships: { facilityId: string; role: string }[];
};

export type ApplyContext = { user: SyncUser; deviceId: string; opId: string };

/** Every offline-created record carries its own ID and facility. */
type BasePayload = { id: string; facilityId: string };

/** A payload that passed validation, with its type-specific steps bound to it. */
export type ValidatedOp = {
  facilityId: string;
  /** Reason (Indonesian) when a referenced row is missing or out of scope. */
  checkReferences: (db: Db) => Promise<string | null>;
  /** Insert inside the push transaction; returns the server state. */
  apply: (tx: Tx, ctx: ApplyContext) => Promise<AcceptedRecord>;
};

export type EntityHandler = {
  validate: (
    payload: unknown,
  ) => { ok: true; op: ValidatedOp } | { ok: false; errors: string[] };
};

/**
 * Declare how one record type is validated, checked and stored. The payload type
 * flows from the zod schema into `checkReferences` and `apply`.
 */
export function defineEntity<P extends BasePayload>(def: {
  schema: z.ZodType<P>;
  checkReferences: (db: Db, payload: P) => Promise<string | null>;
  apply: (tx: Tx, ctx: ApplyContext, payload: P) => Promise<AcceptedRecord>;
}): EntityHandler {
  return {
    validate(raw) {
      const parsed = def.schema.safeParse(raw);
      if (!parsed.success) {
        return { ok: false, errors: parsed.error.issues.map((i) => i.message) };
      }
      const payload = parsed.data;
      return {
        ok: true,
        op: {
          facilityId: payload.facilityId,
          checkReferences: (db) => def.checkReferences(db, payload),
          apply: (tx, ctx) => def.apply(tx, ctx, payload),
        },
      };
    },
  };
}

/** Soft duplicate window (same person, same load) shared by all record types. */
export const DUPLICATE_WINDOW_MS = 10 * 60 * 1000;

export function aroundWindow(occurredAt: string): [Date, Date] {
  const at = new Date(occurredAt).getTime();
  return [
    new Date(at - DUPLICATE_WINDOW_MS),
    new Date(at + DUPLICATE_WINDOW_MS),
  ];
}

/**
 * Thrown from `apply` when a state check fails inside the transaction (e.g. a
 * batch was finished by someone else meanwhile). The op is rejected, not retried.
 */
export class OpRejected extends Error {}
