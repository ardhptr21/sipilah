import { cn } from "cn";
import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageTitle } from "@/components/auth/page-title";
import {
  IssueStatusBadge,
  SeverityBadge,
} from "@/components/issues/issue-parts";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { formatDateTime } from "@/lib/format";
import {
  ISSUE_STATUS_LABEL,
  ISSUE_TYPE_LABEL,
  type IssueStatus,
} from "@/lib/issues";
import { RECORDER_ROLES } from "@/lib/roles";
import { listIssues, requireIssueViewer } from "@/server/issue-queries";

export const metadata: Metadata = { title: "Kendala" };

export default function KendalaPage({
  searchParams,
}: PageProps<"/app/kendala">) {
  return (
    <>
      <PageTitle
        title="Kendala"
        description="Masalah operasional dan tindak lanjutnya. Alur: dilaporkan → diverifikasi → ditangani → selesai (wajib tindakan dan tanggal)."
      />
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const OPEN_COLUMNS: IssueStatus[] = ["dilaporkan", "diverifikasi", "ditangani"];

async function Board({
  searchParams,
}: {
  searchParams: PageProps<"/app/kendala">["searchParams"];
}) {
  const { user, facilities } = await requireIssueViewer("/app/kendala");
  const params = await searchParams;
  const showClosed = params.tampil === "selesai";
  const issues = await listIssues(
    facilities.map((f) => f.id),
    !showClosed,
  );
  const canReport = user.memberships.some((m) =>
    (RECORDER_ROLES as readonly string[]).includes(m.role),
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Tampilan"
          className="inline-flex overflow-hidden rounded-md border-2 border-ink"
        >
          {[
            ["terbuka", "Terbuka"],
            ["selesai", "Selesai"],
          ].map(([key, label], i) => {
            const active = (key === "selesai") === showClosed;
            return (
              <Link
                key={key}
                href={`/app/kendala?tampil=${key}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "px-4 py-2 font-heading text-sm font-bold",
                  i > 0 && "border-l-2 border-ink",
                  active ? "bg-secondary" : "bg-white hover:bg-muted",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>
        {canReport && (
          <Link
            href="/app/catat/kendala"
            className="inline-flex h-11 items-center gap-2 rounded-md border-2 border-ink bg-primary px-4 font-heading font-bold shadow-brutal-sm"
          >
            <Plus aria-hidden className="size-5" /> Lapor kendala
          </Link>
        )}
      </div>

      {issues.length === 0 ? (
        <p className="rounded-md border-2 border-dashed border-ink/40 p-6 text-center text-muted-foreground">
          {showClosed
            ? "Belum ada kendala yang selesai."
            : "Tidak ada kendala terbuka."}
        </p>
      ) : showClosed ? (
        <ul className="flex flex-col gap-2">
          {issues.map((i) => (
            <IssueCard key={i.id} issue={i} />
          ))}
        </ul>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          {OPEN_COLUMNS.map((status) => {
            const column = issues.filter((i) => i.status === status);
            return (
              <section
                key={status}
                aria-label={ISSUE_STATUS_LABEL[status]}
                className="flex flex-col gap-2 rounded-md border-2 border-ink/20 bg-ink/[0.03] p-3"
              >
                <h2 className="flex items-center justify-between text-base">
                  {ISSUE_STATUS_LABEL[status]}
                  <span className="rounded-sm border-2 border-ink bg-white px-1.5 font-mono text-xs">
                    {column.length}
                  </span>
                </h2>
                <ul className="flex flex-col gap-2">
                  {column.map((i) => (
                    <IssueCard key={i.id} issue={i} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

function IssueCard({
  issue,
}: {
  issue: Awaited<ReturnType<typeof listIssues>>[number];
}) {
  return (
    <li data-testid="issue-card">
      <Link
        href={`/app/kendala/${issue.id}`}
        className="reveal-group flex flex-col gap-2 rounded-md border-2 border-ink bg-white p-3 transition-transform duration-100 hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none motion-reduce:transition-none shadow-brutal-sm"
      >
        <div className="flex flex-wrap items-center gap-2">
          <IssueStatusBadge status={issue.status} />
          <SeverityBadge severity={issue.severity} />
        </div>
        <p className="font-heading font-bold">{ISSUE_TYPE_LABEL[issue.type]}</p>
        <p className="clamp-2-reveal text-sm">{issue.impact}</p>
        <p className="font-mono text-xs text-muted-foreground">
          {formatDateTime(issue.occurredAt)} · {issue.reporterName}
          {issue.picName && ` · PIC ${issue.picName}`}
        </p>
      </Link>
    </li>
  );
}
