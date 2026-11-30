import { and, between, eq, ne } from "drizzle-orm";
import { intakePayloadSchema } from "@/lib/intake";
import * as schema from "@/server/db/schema";
import { aroundWindow, defineEntity } from "../types";

/** Penerimaan (PRD FK02). */
export const intakeHandler = defineEntity({
  schema: intakePayloadSchema,

  async checkReferences(db, payload) {
    const [area] = await db
      .select({ facilityId: schema.serviceArea.facilityId })
      .from(schema.serviceArea)
      .where(eq(schema.serviceArea.id, payload.serviceAreaId))
      .limit(1);
    if (!area || area.facilityId !== payload.facilityId) {
      return "Wilayah asal tidak terdaftar di TPS 3R ini.";
    }

    const [category] = await db
      .select({ id: schema.wasteCategory.id })
      .from(schema.wasteCategory)
      .where(eq(schema.wasteCategory.id, payload.categoryId))
      .limit(1);
    if (!category) return "Kategori sampah tidak dikenal.";

    if (payload.containerId) {
      const [container] = await db
        .select({ id: schema.container.id })
        .from(schema.container)
        .where(eq(schema.container.id, payload.containerId))
        .limit(1);
      if (!container) return "Wadah tidak dikenal.";
    }
    // Inactive master data is accepted on purpose: an offline device may hold a
    // record made before the item was deactivated.
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const [from, to] = aroundWindow(payload.occurredAt);
    const [match] = await tx
      .select({ id: schema.intake.id })
      .from(schema.intake)
      .where(
        and(
          eq(schema.intake.recordedBy, user.id),
          eq(schema.intake.categoryId, payload.categoryId),
          eq(schema.intake.serviceAreaId, payload.serviceAreaId),
          eq(schema.intake.netDag, payload.grossDag - payload.tareDag),
          ne(schema.intake.validationStatus, "dibatalkan"),
          between(schema.intake.occurredAt, from, to),
        ),
      )
      .limit(1);

    const [row] = await tx
      .insert(schema.intake)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        serviceAreaId: payload.serviceAreaId,
        categoryId: payload.categoryId,
        containerId: payload.containerId,
        grossDag: payload.grossDag,
        tareDag: payload.tareDag,
        method: payload.method,
        note: payload.note || null,
        dupFlag: Boolean(match),
        recordedBy: user.id,
        deviceId,
        sourceOpId: opId,
      })
      .returning({
        id: schema.intake.id,
        validationStatus: schema.intake.validationStatus,
        dupFlag: schema.intake.dupFlag,
        version: schema.intake.version,
      });
    return row;
  },
});
