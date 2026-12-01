import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { ProofViewer } from "@/components/delivery/photo-dialog";
import { IssueActions } from "@/components/issues/issue-actions";
import {
  IssueStatusBadge,
  SeverityBadge,
  StatusTimeline,
} from "@/components/issues/issue-parts";
import { FacilityCardsSkeleton } from "@/components/skeletons";
import { formatDateTime } from "@/lib/format";
import { ISSUE_TYPE_LABEL } from "@/lib/issues";
import { getIssue, requireIssueViewer } from "@/server/issue-queries";

export const metadata: Metadata = { title: "Detail kendala" };

export default function IssueDetailPage({
  params,
}: PageProps<"/app/kendala/[id]">) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <Link
        href="/app/kendala"
        className="inline-flex items-center gap-1 self-start font-bold underline decoration-2 underline-offset-4"
      >
        <ArrowLeft aria-hidden className="size-4" /> Semua kendala
      </Link>
      <Suspense fallback={<FacilityCardsSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </div>
  );
}

async function Detail({
  params,
}: {
  params: PageProps<"/app/kendala/[id]">["params"];
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const { facilities, canManage } = await requireIssueViewer(
    `/app/kendala/${id}`,
  );
  const found = await getIssue(id);
  if (!found) notFound();
  const { issue, events, photoIds, members } = found;
  // Another facility's issue looks the same as a missing one (PRD NFK03 #10).
  if (!facilities.some((f) => f.id === issue.facilityId)) notFound();

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
      <article className="flex flex-col gap-4 rounded-md border-3 border-ink bg-card p-5 shadow-brutal">
        <div className="flex flex-wrap items-center gap-2">
          <IssueStatusBadge status={issue.status} />
          <SeverityBadge severity={issue.severity} />
        </div>
        <h1 className="text-3xl">{ISSUE_TYPE_LABEL[issue.type]}</h1>
        <p className="text-lg">{issue.impact}</p>
        <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="font-bold">TPS 3R</dt>
          <dd>{issue.facilityName}</dd>
          <dt className="font-bold">Kejadian</dt>
          <dd>{formatDateTime(issue.occurredAt)} WIB</dd>
          <dt className="font-bold">Pelapor</dt>
          <dd>{issue.reporterName}</dd>
          <dt className="font-bold">PIC</dt>
          <dd>{issue.picName ?? "belum ditentukan"}</dd>
          {issue.resolvedAt && (
            <>
              <dt className="font-bold">Selesai</dt>
              <dd>{formatDateTime(issue.resolvedAt)} WIB</dd>
              <dt className="font-bold">Tindakan</dt>
              <dd>{issue.resolutionAction}</dd>
            </>
          )}
        </dl>
        {photoIds.length > 0 && (
          <div>
            <ProofViewer
              attachmentIds={photoIds}
              title={ISSUE_TYPE_LABEL[issue.type]}
            />
          </div>
        )}
        <section>
          <h2 className="mb-3 text-lg">Riwayat status</h2>
          <StatusTimeline events={events} current={issue.status} />
        </section>
      </article>
      <aside>
        {canManage(issue.facilityId) ? (
          <IssueActions
            issueId={issue.id}
            status={issue.status}
            members={members}
            currentPic={issue.picUserId}
          />
        ) : (
          <p className="rounded-md border-2 border-dashed border-ink/50 p-4 text-sm text-muted-foreground">
            Tindak lanjut dilakukan oleh penanggung jawab TPS 3R.
          </p>
        )}
      </aside>
    </div>
  );
}
