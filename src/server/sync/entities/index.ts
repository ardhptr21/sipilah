import type { SyncEntity } from "@/lib/sync-protocol";
import type { EntityHandler } from "../types";
import { batchFinishHandler, batchStartHandler } from "./batch";
import { distributionHandler } from "./distribution";
import { intakeHandler } from "./intake";
import { issueHandler } from "./issue";
import { residueShipmentHandler } from "./residue-shipment";
import { lossHandler, stockCountHandler } from "./stock";

/** One handler per offline record type. TypeScript forces every entity to have one. */
export const ENTITY_HANDLERS: Record<SyncEntity, EntityHandler> = {
  intake: intakeHandler,
  residue_shipment: residueShipmentHandler,
  distribution: distributionHandler,
  batch_start: batchStartHandler,
  batch_finish: batchFinishHandler,
  loss: lossHandler,
  stock_count: stockCountHandler,
  issue: issueHandler,
};
