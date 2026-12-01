"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { transitionIssueAction } from "@/app/app/kendala/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
import {
  ISSUE_STATUS_LABEL,
  type IssueStatus,
  NEXT_STATUS,
} from "@/lib/issues";

const fieldClass =
  "rounded-md border-2 border-ink bg-white px-3 py-2 text-base outline-none focus-visible:shadow-brutal-sm";

/** Local "YYYY-MM-DDTHH:mm" for a datetime-local input. */
function localNow() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

/**
 * The PJ's next step for an issue (PRD FK07): verify (assign PIC), handle, or
 * close with a resolution action and date. The server enforces every rule.
 */
export function IssueActions({
  issueId,
  status,
  members,
  currentPic,
}: {
  issueId: string;
  status: IssueStatus;
  members: { id: string; name: string }[];
  currentPic: string | null;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const next = NEXT_STATUS[status];
  const [pic, setPic] = useState(currentPic ?? "");
  const [note, setNote] = useState("");
  const [action, setAction] = useState("");
  const [resolvedAt, setResolvedAt] = useState(localNow);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  if (!next) {
    return (
      <p className="rounded-md border-2 border-ink bg-primary p-3 font-bold">
        Kendala selesai. Riwayat tersimpan.
      </p>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !next) return;
    setBusy(true);
    setError(undefined);
    const result = await transitionIssueAction({
      issueId,
      to: next,
      note: note || undefined,
      picUserId: next === "diverifikasi" ? pic || undefined : undefined,
      resolutionAction: next === "selesai" ? action : undefined,
      resolvedAt:
        next === "selesai" && resolvedAt
          ? new Date(resolvedAt).toISOString()
          : undefined,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    toast.success(result.message);
    setNote("");
    startTransition(() => router.refresh());
  }

  return (
    <form
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-md border-3 border-ink bg-card p-4 shadow-brutal"
    >
      <h2 className="flex items-center gap-2 text-lg">
        Langkah berikutnya <ArrowRight aria-hidden className="size-5" />
        {ISSUE_STATUS_LABEL[next]}
      </h2>
      {next === "diverifikasi" && (
        <div className="flex flex-col gap-1">
          <Label htmlFor="issue-pic">PIC tindak lanjut</Label>
          <NativeSelect
            id="issue-pic"
            value={pic}
            onChange={(e) => setPic(e.target.value)}
          >
            <NativeSelectOption value="">— pilih —</NativeSelectOption>
            {members.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
      )}
      {next === "selesai" && (
        <>
          <div className="flex flex-col gap-1">
            <Label htmlFor="issue-action">Tindakan penyelesaian (wajib)</Label>
            <textarea
              id="issue-action"
              value={action}
              onChange={(e) => setAction(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="mis. Timbangan dikalibrasi ulang oleh teknisi"
              className={fieldClass}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="issue-resolved">Tanggal selesai (wajib)</Label>
            <Input
              id="issue-resolved"
              type="datetime-local"
              value={resolvedAt}
              max={localNow()}
              onChange={(e) => setResolvedAt(e.target.value)}
            />
          </div>
        </>
      )}
      <div className="flex flex-col gap-1">
        <Label htmlFor="issue-note">Catatan (opsional)</Label>
        <Input
          id="issue-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
        />
      </div>
      {error && (
        <p
          role="alert"
          data-testid="issue-error"
          className="text-sm font-medium text-destructive-text"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy}>
        {busy
          ? "Menyimpan…"
          : `Tandai ${ISSUE_STATUS_LABEL[next].toLowerCase()}`}
      </Button>
    </form>
  );
}
