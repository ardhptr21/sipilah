import type { SyncEntity } from "@/lib/sync-protocol";
import type { EntityHandler } from "../types";
import { intakeHandler } from "./intake";
import { residueShipmentHandler } from "./residue-shipment";

/** One handler per offline record type. TypeScript forces every entity to have one. */
export const ENTITY_HANDLERS: Record<SyncEntity, EntityHandler> = {
  intake: intakeHandler,
  residue_shipment: residueShipmentHandler,
};
