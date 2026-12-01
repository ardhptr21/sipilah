import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  date,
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
    /** Who validated / rejected / cancelled it, when, and why (FK09). */
    validatedBy: text().references(() => user.id, { onDelete: "restrict" }),
    validatedAt: timestamp({ withTimezone: true }),
    statusReason: text(),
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
    confirmedBy: text().references(() => user.id, { onDelete: "restrict" }),
    /** Why the destination refused, or remarks on the confirmation. */
    deliveryNote: text(),
    proofStatus: proofStatus().notNull().default("belum_lengkap"),
    dupFlag: boolean().notNull().default(false),
    recordedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    deviceId: uuid(),
    validationStatus: validationStatus().notNull().default("menunggu_validasi"),
    /** Who validated / rejected / cancelled it, when, and why (FK09). */
    validatedBy: text().references(() => user.id, { onDelete: "restrict" }),
    validatedAt: timestamp({ withTimezone: true }),
    statusReason: text(),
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

/**
 * Columns shared by every record created on a device and synced (PRD §7.5, §12):
 * client-generated ID, facility, event time vs server time, author, validation.
 */
const recordColumns = () => ({
  id: uuid().primaryKey(),
  facilityId: uuid()
    .notNull()
    .references(() => facility.id, { onDelete: "restrict" }),
  occurredAt: timestamp({ withTimezone: true }).notNull(),
  receivedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  dupFlag: boolean().notNull().default(false),
  recordedBy: text()
    .notNull()
    .references(() => user.id, { onDelete: "restrict" }),
  deviceId: uuid(),
  validationStatus: validationStatus().notNull().default("menunggu_validasi"),
  /** Who validated / rejected / cancelled it, when, and why (FK09). */
  validatedBy: text().references(() => user.id, { onDelete: "restrict" }),
  validatedAt: timestamp({ withTimezone: true }),
  statusReason: text(),
  version: integer().notNull().default(1),
  sourceOpId: uuid().notNull(),
  ...timestamps,
});

/** Penyaluran produk (PRD FK04). Leaves the facility once, at creation. */
export const distribution = pgTable(
  "distribution",
  {
    ...recordColumns(),
    productTypeId: uuid()
      .notNull()
      .references(() => productType.id, { onDelete: "restrict" }),
    weightDag: integer().notNull(),
    method: measureMethod().notNull(),
    /** Recipient: a partner of type `pengepul` or `bank_sampah`. */
    partnerId: uuid()
      .notNull()
      .references(() => partner.id, { onDelete: "restrict" }),
    note: text(),
    deliveryStatus: deliveryStatus().notNull().default("menunggu_konfirmasi"),
    receivedWeightDag: integer(),
    confirmedAt: timestamp({ withTimezone: true }),
    confirmedBy: text().references(() => user.id, { onDelete: "restrict" }),
    deliveryNote: text(),
    proofStatus: proofStatus().notNull().default("belum_lengkap"),
  },
  (t) => [
    check("distribution_weight_ck", sql`${t.weightDag} > 0`),
    check(
      "distribution_received_ck",
      sql`${t.receivedWeightDag} IS NULL OR ${t.receivedWeightDag} >= 0`,
    ),
    index("distribution_facility_occurred_idx").on(t.facilityId, t.occurredAt),
    index("distribution_facility_status_idx").on(
      t.facilityId,
      t.validationStatus,
    ),
    index("distribution_recorded_by_idx").on(t.recordedBy, t.occurredAt),
  ],
);

export const batchStatus = pgEnum("batch_status", [
  "berjalan",
  "selesai",
  "dibatalkan",
]);

/**
 * Batch pengolahan (PRD FK03). `occurredAt` is the start; mass sits in the
 * `proses` bucket until the batch is finished (outputs + loss recorded).
 */
export const batch = pgTable(
  "batch",
  {
    ...recordColumns(),
    processTypeId: uuid()
      .notNull()
      .references(() => processType.id, { onDelete: "restrict" }),
    status: batchStatus().notNull().default("berjalan"),
    note: text(),
    endedAt: timestamp({ withTimezone: true }),
    finishedBy: text().references(() => user.id, { onDelete: "restrict" }),
    finishNote: text(),
    finishOpId: uuid(),
  },
  (t) => [
    check(
      "batch_ended_ck",
      sql`${t.endedAt} IS NULL OR ${t.endedAt} >= ${t.occurredAt}`,
    ),
    index("batch_facility_status_idx").on(t.facilityId, t.status),
    index("batch_facility_occurred_idx").on(t.facilityId, t.occurredAt),
    index("batch_recorded_by_idx").on(t.recordedBy, t.occurredAt),
  ],
);

/** Material taken from the `bahan` bucket into a batch (internal movement). */
export const batchInput = pgTable(
  "batch_input",
  {
    id: uuid().primaryKey().defaultRandom(),
    batchId: uuid()
      .notNull()
      .references(() => batch.id, { onDelete: "restrict" }),
    categoryId: uuid()
      .notNull()
      .references(() => wasteCategory.id, { onDelete: "restrict" }),
    weightDag: integer().notNull(),
    method: measureMethod().notNull(),
  },
  (t) => [
    check("batch_input_weight_ck", sql`${t.weightDag} > 0`),
    index("batch_input_batch_idx").on(t.batchId),
  ],
);

export const outputKind = pgEnum("output_kind", ["produk", "residu"]);

/** What a finished batch produced (internal movement, never counted as output). */
export const batchOutput = pgTable(
  "batch_output",
  {
    id: uuid().primaryKey().defaultRandom(),
    batchId: uuid()
      .notNull()
      .references(() => batch.id, { onDelete: "restrict" }),
    kind: outputKind().notNull(),
    productTypeId: uuid().references(() => productType.id, {
      onDelete: "restrict",
    }),
    weightDag: integer().notNull(),
    method: measureMethod().notNull(),
  },
  (t) => [
    check("batch_output_weight_ck", sql`${t.weightDag} > 0`),
    check(
      "batch_output_product_ck",
      sql`(${t.kind} = 'produk') = (${t.productTypeId} IS NOT NULL)`,
    ),
    index("batch_output_batch_idx").on(t.batchId),
  ],
);

/** Susut / kehilangan (PRD §7.3). Always explicit, with a reason; never auto-filled. */
export const lossRecord = pgTable(
  "loss_record",
  {
    ...recordColumns(),
    weightDag: integer().notNull(),
    method: measureMethod().notNull(),
    reason: text().notNull(),
    batchId: uuid().references(() => batch.id, { onDelete: "restrict" }),
  },
  (t) => [
    check("loss_weight_ck", sql`${t.weightDag} > 0`),
    check("loss_reason_ck", sql`length(trim(${t.reason})) > 0`),
    index("loss_facility_occurred_idx").on(t.facilityId, t.occurredAt),
    index("loss_recorded_by_idx").on(t.recordedBy, t.occurredAt),
  ],
);

export const stockBucket = pgEnum("stock_bucket", [
  "bahan",
  "proses",
  "produk",
  "residu",
]);

/** Stok opname: a physical count of every bucket at one moment (`occurredAt`). */
export const stockCount = pgTable(
  "stock_count",
  {
    ...recordColumns(),
    note: text(),
  },
  (t) => [
    index("stock_count_facility_occurred_idx").on(t.facilityId, t.occurredAt),
    index("stock_count_recorded_by_idx").on(t.recordedBy, t.occurredAt),
  ],
);

export const stockCountLine = pgTable(
  "stock_count_line",
  {
    id: uuid().primaryKey().defaultRandom(),
    stockCountId: uuid()
      .notNull()
      .references(() => stockCount.id, { onDelete: "restrict" }),
    bucket: stockBucket().notNull(),
    categoryId: uuid().references(() => wasteCategory.id, {
      onDelete: "restrict",
    }),
    productTypeId: uuid().references(() => productType.id, {
      onDelete: "restrict",
    }),
    batchId: uuid().references(() => batch.id, { onDelete: "restrict" }),
    weightDag: integer().notNull(),
    method: measureMethod().notNull(),
  },
  (t) => [
    check("stock_count_line_weight_ck", sql`${t.weightDag} >= 0`),
    index("stock_count_line_count_idx").on(t.stockCountId),
  ],
);

export const attachmentKind = pgEnum("attachment_kind", [
  "bukti_serah_terima",
  "bukti_residu",
  "foto_kendala",
]);

/**
 * Proof photo metadata (PRD §11.4). The bytes live in the private RustFS bucket;
 * a row exists only once the object has been stored. `id` comes from the device.
 */
export const attachment = pgTable(
  "attachment",
  {
    id: uuid().primaryKey(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    entityType: text().notNull(),
    entityId: uuid().notNull(),
    kind: attachmentKind().notNull(),
    objectKey: text().notNull().unique(),
    mime: text().notNull(),
    sizeBytes: integer().notNull(),
    sha256: text().notNull(),
    uploadedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    uploadedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("attachment_entity_idx").on(t.entityType, t.entityId)],
);

// ── Operational issues / kendala (PRD FK07) ────────────────────────────

export const issueType = pgEnum("issue_type", [
  "mesin_rusak",
  "timbangan_bermasalah",
  "petugas_kurang",
  "sampah_tidak_terpilah",
  "listrik_padam",
  "armada_terlambat",
  "lainnya",
]);

export const issueSeverity = pgEnum("issue_severity", [
  "rendah",
  "sedang",
  "tinggi",
]);

export const issueStatus = pgEnum("issue_status", [
  "dilaporkan",
  "diverifikasi",
  "ditangani",
  "selesai",
]);

/** A reported problem. Reaching `selesai` needs an action and a date (CHECK + server). */
export const issue = pgTable(
  "issue",
  {
    ...recordColumns(),
    type: issueType().notNull(),
    severity: issueSeverity().notNull(),
    impact: text().notNull(),
    status: issueStatus().notNull().default("dilaporkan"),
    picUserId: text().references(() => user.id, { onDelete: "restrict" }),
    resolutionAction: text(),
    resolvedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    check(
      "issue_resolved_ck",
      sql`${t.status} <> 'selesai' OR (${t.resolutionAction} IS NOT NULL AND length(trim(${t.resolutionAction})) > 0 AND ${t.resolvedAt} IS NOT NULL)`,
    ),
    index("issue_facility_status_idx").on(t.facilityId, t.status),
    index("issue_facility_occurred_idx").on(t.facilityId, t.occurredAt),
  ],
);

/** Every status change of an issue, with who, when and why (history is never edited). */
export const issueEvent = pgTable(
  "issue_event",
  {
    id: uuid().primaryKey().defaultRandom(),
    issueId: uuid()
      .notNull()
      .references(() => issue.id, { onDelete: "restrict" }),
    fromStatus: issueStatus(),
    toStatus: issueStatus().notNull(),
    note: text(),
    actorUserId: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("issue_event_issue_idx").on(t.issueId, t.at)],
);

/** Service schedule per area, shown publicly on /jadwal (PRD FK11). */
export const serviceSchedule = pgTable(
  "service_schedule",
  {
    id: uuid().primaryKey().defaultRandom(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    serviceAreaId: uuid()
      .notNull()
      .references(() => serviceArea.id, { onDelete: "restrict" }),
    /** 1 = Senin … 7 = Minggu (ISO). */
    weekday: integer().notNull(),
    startTime: text().notNull(), // "07:00"
    endTime: text().notNull(),
    note: text(),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    check("schedule_weekday_ck", sql`${t.weekday} BETWEEN 1 AND 7`),
    check("schedule_time_ck", sql`${t.startTime} < ${t.endTime}`),
    index("schedule_facility_idx").on(t.facilityId, t.weekday),
  ],
);

/**
 * Days the facility is closed (PRD §7.2, FK12). Operating days = calendar days
 * in the period minus active closures. `date` is the WIB calendar date.
 */
export const facilityClosure = pgTable(
  "facility_closure",
  {
    id: uuid().primaryKey().defaultRandom(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    date: date({ mode: "string" }).notNull(),
    reason: text().notNull(),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("closure_facility_date_uq").on(t.facilityId, t.date),
    check("closure_reason_ck", sql`length(trim(${t.reason})) > 0`),
  ],
);

// ── Validation, corrections, audit (PRD FK09) ──────────────────────────

export const correctionStatus = pgEnum("correction_status", [
  "menunggu",
  "disetujui",
  "ditolak",
  "konflik",
]);

/**
 * A request to change a synced record. Records are never edited in place by the
 * requester: the PJ approves, which writes a new version (`version + 1`).
 */
export const correctionRequest = pgTable(
  "correction_request",
  {
    id: uuid().primaryKey().defaultRandom(),
    facilityId: uuid()
      .notNull()
      .references(() => facility.id, { onDelete: "restrict" }),
    entityType: text().notNull(),
    entityId: uuid().notNull(),
    baseVersion: integer().notNull(),
    proposed: jsonb().notNull(),
    reason: text().notNull(),
    requestedBy: text()
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    status: correctionStatus().notNull().default("menunggu"),
    decidedBy: text().references(() => user.id, { onDelete: "restrict" }),
    decidedAt: timestamp({ withTimezone: true }),
    decisionNote: text(),
    ...timestamps,
  },
  (t) => [
    index("correction_facility_status_idx").on(t.facilityId, t.status),
    index("correction_entity_idx").on(t.entityType, t.entityId),
  ],
);

/**
 * Insert-only audit trail (PRD §13, NFK07). A trigger rejects UPDATE/DELETE;
 * see migration `audit_insert_only`.
 */
export const auditLog = pgTable(
  "audit_log",
  {
    id: bigserial({ mode: "number" }).primaryKey(),
    // No foreign keys on purpose: the audit outlives what it describes. A
    // facility or account may be deleted (when nothing else uses it); its
    // audit rows, including the "hapus" row with the deleted values, stay.
    facilityId: uuid(),
    entityType: text().notNull(),
    entityId: text().notNull(),
    action: text().notNull(),
    before: jsonb(),
    after: jsonb(),
    reason: text(),
    actorUserId: text().notNull(),
    opId: uuid(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("audit_entity_idx").on(t.entityType, t.entityId),
    index("audit_facility_at_idx").on(t.facilityId, t.at),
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
