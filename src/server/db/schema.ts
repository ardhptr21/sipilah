import {
  boolean,
  index,
  integer,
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
