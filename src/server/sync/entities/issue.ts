import { issuePayloadSchema } from "@/lib/issues";
import * as schema from "@/server/db/schema";
import { defineEntity } from "../types";

/** Lapor kendala (PRD FK07). Starts `dilaporkan` with its first history event. */
export const issueHandler = defineEntity({
  schema: issuePayloadSchema,

  async checkReferences() {
    return null;
  },

  async apply(tx, { user, deviceId, opId }, payload) {
    const t = schema.issue;
    const [row] = await tx
      .insert(t)
      .values({
        id: payload.id,
        facilityId: payload.facilityId,
        occurredAt: new Date(payload.occurredAt),
        type: payload.type,
        severity: payload.severity,
        impact: payload.impact,
        recordedBy: user.id,
        deviceId,
        sourceOpId: opId,
      })
      .returning({
        id: t.id,
        validationStatus: t.validationStatus,
        dupFlag: t.dupFlag,
        version: t.version,
      });
    await tx.insert(schema.issueEvent).values({
      issueId: payload.id,
      fromStatus: null,
      toStatus: "dilaporkan",
      actorUserId: user.id,
    });
    return row;
  },
});
