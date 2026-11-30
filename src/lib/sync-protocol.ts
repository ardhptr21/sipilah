import { z } from "zod";

// Wire format between the device outbox and /api/sync/* (PRD §12.3–12.4).

export const MAX_OPS_PER_PUSH = 50;

export const SYNC_ENTITIES = ["intake"] as const;
export type SyncEntity = (typeof SYNC_ENTITIES)[number];

export const syncOpSchema = z.object({
  opId: z.uuid(),
  entity: z.enum(SYNC_ENTITIES),
  kind: z.literal("create"),
  payload: z.unknown(),
  createdAt: z.iso.datetime({ offset: true }),
});
export type SyncOp = z.infer<typeof syncOpSchema>;

export const pushRequestSchema = z.object({
  deviceId: z.uuid(),
  /** Ops still waiting on the device (for the "known pending" report header). */
  pending: z.int().min(0).max(100_000),
  ops: z.array(syncOpSchema).max(MAX_OPS_PER_PUSH),
});
export type PushRequest = z.infer<typeof pushRequestSchema>;

export type OpStatus = "accepted" | "rejected" | "conflict";

export type OpResult = {
  opId: string;
  status: OpStatus;
  /** Present when accepted. */
  record?: {
    id: string;
    validationStatus: string;
    dupFlag: boolean;
    version: number;
  };
  /** Human-readable reasons (Indonesian) when rejected / conflict. */
  errors?: string[];
};

export type PushResponse = { results: OpResult[]; serverTime: string };

export type MasterData = {
  facilities: { id: string; code: string; name: string }[];
  categories: {
    id: string;
    code: string;
    name: string;
    group: string;
    colorToken: string;
  }[];
  containers: { id: string; name: string; tareDag: number }[];
  serviceAreas: { id: string; facilityId: string; name: string }[];
};

export type RecordStatus = {
  id: string;
  entity: SyncEntity;
  validationStatus: string;
  dupFlag: boolean;
  version: number;
};

export type PullResponse = {
  master: MasterData;
  /** Server-side status of this user's recent records (last 14 days). */
  records: RecordStatus[];
  serverTime: string;
};
