"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { applySourceOverrideAction, previewSourceAction } from "@/app/admin/actions";
import { formatAdminDate } from "@/lib/admin/london";
import { previewSourceLabel } from "@/lib/admin/labels";
import { FixReasonDialog } from "@/components/admin/FixReasonDialog";

export type PasteStop = {
  city: string;
  venueName: string;
  startDate: string;
  endDate: string;
};

type PreviewState = {
  url: string;
  source: string | null;
  curtains: Array<{ date: string; time: string }>;
};

export function PasteSource({
  scope,
  venueRunId = null,
  productionId = null,
  venueId = null,
  stop,
  collapsed = false,
  initialPreview = null,
}: {
  scope: "venue_run" | "venue" | "production";
  venueRunId?: string | null;
  productionId?: string | null;
  venueId?: string | null;
  stop: PasteStop;
  collapsed?: boolean;
  initialPreview?: PreviewState | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(!collapsed || Boolean(initialPreview));
  const [url, setUrl] = useState(initialPreview?.url ?? "");
  const [askingReason, setAskingReason] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(initialPreview);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  function check() {
    setError(null);
    setSaved(false);
    startTransition(async () => {
      const result = await previewSourceAction({ url, stop });
      if (!result.ok) {
        setPreview(null);
        setError(result.error);
        return;
      }
      setPreview({ url: url.trim(), source: result.source, curtains: result.curtains });
    });
  }

  function useThis(reason: string, notes: string) {
    if (!preview) return;
    setError(null);
    setAskingReason(false);
    startTransition(async () => {
      const result = await applySourceOverrideAction({
        url: preview.url,
        note: notes,
        scope,
        venueRunId,
        productionId,
        venueId,
        reason,
        notes,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSaved(true);
      router.refresh();
    });
  }

  const shown = preview?.curtains.slice(0, 12) ?? [];
  const extra = preview ? preview.curtains.length - shown.length : 0;
  // "Use this" is on only when the last Check worked for the address now in the box.
  const previewMatches = preview != null && preview.url === url.trim();
  // Say why "Use this" is off, so a grey button is not a puzzle.
  const useThisHint =
    !url.trim() || previewMatches || pending
      ? null
      : error
        ? "Use this stays off until Check works for this address."
        : "Press Check first. Use this switches on once the page has been read.";

  if (!open) {
    return (
      <button type="button" className="admin-tiny" onClick={() => setOpen(true)}>
        Paste source
      </button>
    );
  }

  return (
    <div className="admin-paste">
      <p className="admin-paste-label">Paste correct source</p>
      <input
        type="url"
        className="admin-inline-input"
        value={url}
        placeholder="https://"
        aria-label="Paste correct source"
        onChange={(event) => {
          setUrl(event.target.value);
          setSaved(false);
        }}
      />
      <div className="admin-inline-actions">
        <button type="button" className="admin-tiny" onClick={check} disabled={pending || !url.trim()}>
          {pending && !previewMatches ? "Checking…" : "Check"}
        </button>
        <button
          type="button"
          className="admin-compact"
          onClick={() => setAskingReason(true)}
          disabled={pending || !previewMatches}
        >
          {pending && previewMatches ? "Saving…" : "Use this"}
        </button>
        {collapsed ? (
          <button type="button" className="admin-cancel" onClick={() => setOpen(false)}>
            Cancel
          </button>
        ) : null}
      </div>
      {askingReason ? (
        <FixReasonDialog
          title="Use this source"
          confirmLabel="Use this"
          pending={pending}
          onCancel={() => setAskingReason(false)}
          onConfirm={useThis}
        />
      ) : null}
      {error ? <p className="admin-field-error">{error}</p> : null}
      {useThisHint ? <p className="admin-source-label">{useThisHint}</p> : null}
      {saved ? (
        <p className="admin-recheck">
          {scope === "venue"
            ? "Saved. This theatre is confirmed."
            : "Saved. The tour will be checked again."}
        </p>
      ) : null}
      {previewMatches ? (
        <div className="admin-preview">
          {preview.curtains.length === 0 ? (
            <p>That page listed no curtains for this stop. Nothing was saved.</p>
          ) : (
            <>
              <p>
                Found by {previewSourceLabel(preview.source)}. Nothing is saved until you press Use
                this.
              </p>
              <ul>
                {shown.map((curtain) => (
                  <li key={`${curtain.date}-${curtain.time}`}>
                    {formatAdminDate(curtain.date)} {curtain.time}
                  </li>
                ))}
              </ul>
              {extra > 0 ? <p>and {extra} more</p> : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
