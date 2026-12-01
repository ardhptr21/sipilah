import { cn } from "cn";
import { AlertTriangle, ArrowRight, Clock } from "lucide-react";
import Link from "next/link";
import { formatDateTime } from "@/lib/format";
import {
  RECORD_LABEL,
  type RecordType,
  VALIDATION_LABEL,
  type ValidationStatus,
} from "@/lib/records";

/** Serializable record row passed from server pages to client lists. */
export type RecordItemData = {
  type: RecordType;
  id: string;
  facilityId: string;
  occurredAt: string;
  recordedByName: string;
  summary: string;
  detail: string;
  dupFlag: boolean;
  clockSkew: boolean;
  validationStatus: ValidationStatus;
  statusReason: string | null;
  version: number;
  values: Record<string, unknown>;
};

const STATUS_CLASS: Record<ValidationStatus, string> = {
  menunggu_validasi: "bg-secondary",
  tervalidasi: "bg-primary",
  ditolak: "bg-destructive",
  dibatalkan: "bg-muted line-through",
};

export function StatusBadge({ status }: { status: ValidationStatus }) {
  return (
    <span
      data-testid="validation-status"
      className={cn(
        "inline-flex shrink-0 items-center border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase",
        STATUS_CLASS[status],
      )}
    >
      {VALIDATION_LABEL[status]}
    </span>
  );
}

/** Text block for one record: type, summary, detail, who/when, flags, reason. */
export function RecordText({ item }: { item: RecordItemData }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="font-heading leading-tight font-bold">
        <span className="font-mono text-xs font-bold text-muted-foreground uppercase">
          {RECORD_LABEL[item.type]}
          {item.version > 1 && ` · v${item.version}`}
        </span>
        <span className="block">{item.summary}</span>
      </p>
      <p className="text-sm">{item.detail}</p>
      <p className="font-mono text-xs text-muted-foreground">
        {formatDateTime(item.occurredAt)} · {item.recordedByName}
      </p>
      {item.dupFlag && (
        <p className="mt-1 inline-flex items-center gap-1 border-2 border-ink bg-secondary px-1.5 text-xs font-bold">
          <AlertTriangle aria-hidden className="size-3.5" /> Kemungkinan ganda
        </p>
      )}
      {item.clockSkew && (
        <p
          data-testid="clock-skew"
          className="mt-1 inline-flex items-center gap-1 border-2 border-ink bg-secondary px-1.5 text-xs font-bold"
          title="Waktu catatan lebih dari 5 menit setelah server menerimanya. Periksa jam di perangkat petugas."
        >
          <Clock aria-hidden className="size-3.5" /> Jam perangkat maju
        </p>
      )}
      {item.statusReason && (
        <p className="mt-1 text-sm text-muted-foreground">
          Alasan: {item.statusReason}
        </p>
      )}
      <Link
        href={`/app/catatan/${item.type}/${item.id}`}
        className="mt-1 inline-flex items-center gap-1 text-sm font-bold underline decoration-2 underline-offset-4"
      >
        Rincian <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </div>
  );
}
