import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Schema (PRD §13). Weights are integer dekagrams (*_dag, 1 dag = 0,01 kg).
// Column names are snake_case in Postgres (drizzle `casing`), camelCase in TS.

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

// ── Auth (Better Auth core + username + admin plugins) ─────────────────
// Property names must match Better Auth's field names; do not rename.

export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  // Required by Better Auth; staff without email get "<username>@pengguna.sipilah.local".
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  username: text().unique(),
  displayUsername: text(),
  // Global role from the admin plugin: "admin" (tim teknis) or "user".
  // Facility roles live in `membership`.
  role: text().notNull().default("user"),
  banned: boolean().notNull().default(false),
  banReason: text(),
  banExpires: timestamp({ withTimezone: true }),
  ...timestamps,
});

export const session = pgTable(
  "session",
  {
    id: text().primaryKey(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    token: text().notNull().unique(),
    ipAddress: text(),
    userAgent: text(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    impersonatedBy: text(),
    ...timestamps,
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text().primaryKey(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    password: text(),
    ...timestamps,
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text().primaryKey(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ...timestamps,
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

// ── Facilities and per-facility roles (PRD §5) ─────────────────────────

export const facility = pgTable("facility", {
  id: uuid().primaryKey().defaultRandom(),
  code: text().notNull().unique(),
  name: text().notNull(),
  address: text(),
  kelurahan: text(),
  active: boolean().notNull().default(true),
  ...timestamps,
});

export const facilityRole = pgEnum("facility_role", [
  "petugas",
  "penanggung_jawab",
  "pemantau_dlh",
]);

export const membership = pgTable(
  "membership",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    role: facilityRole().notNull(),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("membership_user_facility_uq").on(t.userId, t.facilityId),
    index("membership_facility_idx").on(t.facilityId),
  ],
);

// ── Master data ────────────────────────────────────────────────────────

export const wasteGroup = pgEnum("waste_group", [
  "organik",
  "anorganik",
  "residu",
  "b3",
]);

export const wasteCategory = pgTable("waste_category", {
  id: uuid().primaryKey().defaultRandom(),
  code: text().notNull().unique(),
  name: text().notNull(),
  group: wasteGroup().notNull(),
  colorToken: text().notNull(), // e.g. "cat-organik" → bg-cat-organik
  sort: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  ...timestamps,
});

export const container = pgTable("container", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  tareDag: integer().notNull(),
  active: boolean().notNull().default(true),
  ...timestamps,
});

export const serviceArea = pgTable(
  "service_area",
  {
    id: uuid().primaryKey().defaultRandom(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    // RT/RW or kelurahan level only — never household data (PRD NFK10).
    name: text().notNull(),
    sort: integer().notNull().default(0),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("service_area_facility_name_uq").on(t.facilityId, t.name),
  ],
);

/** Products leaving the facility (kompos, cacahan PET, …). Global, like categories. */
export const productType = pgTable("product_type", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  sort: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  ...timestamps,
});

/** Processing methods for batches (pengomposan, pencacahan, …). */
export const processType = pgTable("process_type", {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull().unique(),
  sort: integer().notNull().default(0),
  active: boolean().notNull().default(true),
  ...timestamps,
});

export const partnerType = pgEnum("partner_type", [
  "pengepul",
  "bank_sampah",
  "pengangkut",
  "tpa",
]);

/** Recipients of products (FK04) and residue (FK05), per facility. */
export const partner = pgTable(
  "partner",
  {
    id: uuid().primaryKey().defaultRandom(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    name: text().notNull(),
    type: partnerType().notNull(),
    contact: text(),
    sort: integer().notNull().default(0),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [uniqueIndex("partner_facility_name_uq").on(t.facilityId, t.name)],
);

// ── Transactions ───────────────────────────────────────────────────────

export const measureMethod = pgEnum("measure_method", [
  "ditimbang",
  "perkiraan",
]);

export const validationStatus = pgEnum("validation_status", [
  "menunggu_validasi",
  "tervalidasi",
  "ditolak",
  "dibatalkan",
]);

/** Penerimaan (PRD FK02). `id` is the UUIDv7 generated on the device. */
export const intake = pgTable(
  "intake",
  {
    id: uuid().primaryKey(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    occurredAt: timestamp({ withTimezone: true }).notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    serviceAreaId: uuid()
      .notNull()
      .references(() => serviceArea.id, { onDelete: "restrict" }),
    categoryId: uuid()
      .notNull()
      .references(() => wasteCategory.id, { onDelete: "restrict" }),
    containerId: uuid().references(() => container.id, {
      onDelete: "restrict",
    }),
    grossDag: integer().notNull(),
    tareDag: integer().notNull(),
    netDag: integer().notNull().generatedAlwaysAs(sql`gross_dag - tare_dag`),
    method: measureMethod().notNull(),
    note: text(),
    /** Soft duplicate warning (same user/category/area/net within 10 min). */
    dupFlag: boolean().notNull().default(false),
    recordedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    deviceId: uuid(),
    validationStatus: validationStatus().notNull().default("menunggu_validasi"),
    version: integer().notNull().default(1),
    sourceOpId: uuid().notNull(),
    ...timestamps,
  },
  (t) => [
    check(
      "intake_weights_ck",
      sql`${t.tareDag} >= 0 AND ${t.tareDag} <= ${t.grossDag}`,
    ),
    index("intake_facility_occurred_idx").on(t.facilityId, t.occurredAt),
    index("intake_facility_status_idx").on(t.facilityId, t.validationStatus),
    index("intake_recorded_by_idx").on(t.recordedBy, t.occurredAt),
  ],
);

export const deliveryStatus = pgEnum("delivery_status", [
  "menunggu_konfirmasi",
  "diterima",
  "ditolak_penerima",
]);

export const proofStatus = pgEnum("proof_status", ["belum_lengkap", "lengkap"]);

/** Residu ke TPA (PRD FK05). Leaves the facility; counted once, at creation. */
export const residueShipment = pgTable(
  "residue_shipment",
  {
    id: uuid().primaryKey(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    occurredAt: timestamp({ withTimezone: true }).notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    weightDag: integer().notNull(),
    method: measureMethod().notNull(),
    /** Destination: a partner of type `tpa` or `pengangkut`. */
    partnerId: uuid()
      .notNull()
      .references(() => partner.id, { onDelete: "restrict" }),
    /** Who hauled it (driver / crew), free text: not necessarily an app user. */
    staffName: text().notNull(),
    vehicle: text(),
    note: text(),
    deliveryStatus: deliveryStatus().notNull().default("menunggu_konfirmasi"),
    receivedWeightDag: integer(),
    confirmedAt: timestamp({ withTimezone: true }),
    proofStatus: proofStatus().notNull().default("belum_lengkap"),
    dupFlag: boolean().notNull().default(false),
    recordedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    deviceId: uuid(),
    validationStatus: validationStatus().notNull().default("menunggu_validasi"),
    version: integer().notNull().default(1),
    sourceOpId: uuid().notNull(),
    ...timestamps,
  },
  (t) => [
    check("residue_shipment_weight_ck", sql`${t.weightDag} > 0`),
    index("residue_facility_occurred_idx").on(t.facilityId, t.occurredAt),
    index("residue_facility_status_idx").on(t.facilityId, t.validationStatus),
    index("residue_recorded_by_idx").on(t.recordedBy, t.occurredAt),
  ],
);

// ── Sync (PRD §12) ─────────────────────────────────────────────────────

/** Idempotency ledger: one row per processed op. Same opId → same result. */
export const syncOp = pgTable("sync_op", {
  opId: uuid().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  deviceId: uuid().notNull(),
  entity: text().notNull(),
  payloadHash: text().notNull(),
  result: jsonb().notNull(),
  receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

/** Devices seen by the sync API; feeds "last sync" + "known pending" (FK08). */
export const device = pgTable("device", {
  id: uuid().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  userAgent: text(),
  lastSeenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  lastSyncAt: timestamp({ withTimezone: true }),
  reportedPending: integer().notNull().default(0),
  ...timestamps,
});
