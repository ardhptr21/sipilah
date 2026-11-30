import { cn } from "cn";
import { formatDateTime } from "@/lib/format";
import {
  ISSUE_STATUS_LABEL,
  ISSUE_STATUSES,
  type IssueStatus,
  SEVERITY_LABEL,
  type Severity,
} from "@/lib/issues";

// Presentational pieces for issues (PRD §15 StatusTimeline).

export const STATUS_CLASS: Record<IssueStatus, string> = {
  dilaporkan: "bg-destructive",
  diverifikasi: "bg-secondary",
  ditangani: "bg-accent",
  selesai: "bg-primary",
};

const SEVERITY_CLASS: Record<Severity, string> = {
  rendah: "bg-white",
  sedang: "bg-secondary",
  tinggi: "bg-destructive",
};

export function IssueStatusBadge({ status }: { status: IssueStatus }) {
  return (
    <span
      data-testid="issue-status"
      className={cn(
        "inline-flex shrink-0 border-2 border-ink px-2 py-0.5 text-xs font-bold uppercase",
        STATUS_CLASS[status],
      )}
    >
      {ISSUE_STATUS_LABEL[status]}
    </span>
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 border-2 border-ink px-2 py-0.5 text-xs font-bold",
        SEVERITY_CLASS[severity],
      )}
    >
      Dampak {SEVERITY_LABEL[severity].toLowerCase()}
    </span>
  );
}

export type TimelineEvent = {
  id: string;
  toStatus: IssueStatus;
  note: string | null;
  actorName: string;
  at: Date;
};

/** Status history as stacked bordered steps; future steps shown muted. */
export function StatusTimeline({
  events,
  current,
}: {
  events: TimelineEvent[];
  current: IssueStatus;
}) {
  const reached = ISSUE_STATUSES.indexOf(current);
  return (
    <ol className="flex flex-col" data-testid="issue-timeline">
      {ISSUE_STATUSES.map((status, i) => {
        const event = [...events].reverse().find((e) => e.toStatus === status);
        const done = i <= reached;
        return (
          <li key={status} className="flex gap-3">
            <div className="flex flex-col items-center">
              <span
                className={cn(
                  "grid size-8 place-items-center rounded-md border-2 font-mono text-sm font-bold",
                  done
                    ? cn("border-ink", STATUS_CLASS[status])
                    : "border-ink/30 text-ink/40",
                )}
              >
                {i + 1}
              </span>
              {i < ISSUE_STATUSES.length - 1 && (
                <span
                  aria-hidden
                  className={cn(
                    "w-[3px] flex-1",
                    i < reached ? "bg-ink" : "bg-ink/15",
                  )}
                />
              )}
            </div>
            <div className={cn("pb-5", !done && "text-ink/40")}>
              <p className="font-heading font-bold">
                {ISSUE_STATUS_LABEL[status]}
              </p>
              {event && (
                <>
                  <p className="font-mono text-xs text-muted-foreground">
                    {formatDateTime(event.at)} · {event.actorName}
                  </p>
                  {event.note && <p className="text-sm">{event.note}</p>}
                </>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
