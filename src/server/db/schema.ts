import {
  boolean,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// Starter schema (PRD §13). Weights are integer dekagrams (*_dag, 1 dag = 0,01 kg).
// Better Auth tables are generated later with its CLI and added here.

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const facility = pgTable("facility", {
  id: uuid().primaryKey().defaultRandom(),
  code: text().notNull().unique(),
  name: text().notNull(),
  address: text(),
  kelurahan: text(),
  active: boolean().notNull().default(true),
  ...timestamps,
});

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
