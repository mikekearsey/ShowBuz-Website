"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  discardScheduleDraftAction,
  saveScheduleDraftAction,
} from "@/app/admin/actions";
import { AdminChoiceCard } from "@/components/admin/AdminChoiceCard";
import {
  formatDraftCurtainLine,
  formatQuietRemoveBlock,
  type ScheduleDraftCurtain,
  type ScheduleDraftOn,
} from "@/lib/admin/schedule-draft";

export function ScheduleDraftPanel({
  productionId,
  draft,
  returnMonth,
  returnVenue,
}: {
  productionId: string;
  draft: ScheduleDraftOn;
  returnMonth?: string;
  returnVenue?: string | null;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCurtains, setErrorCurtains] = useState<ScheduleDraftCurtain[]>([]);
  const [askingDiscard, setAskingDiscard] = useState(false);
  const [quietMoveConfirm, setQuietMoveConfirm] = useState<{
    totalBooked: number;
  } | null>(null);

  const unsaved = draft.unsaved_count;
  const disabled = pending || unsaved === 0;

  function keepPath(): { month?: string; venue?: string } {
    return {
      month: returnMonth,
      venue: returnVenue ?? undefined,
    };
  }

  function runSave(send: boolean, confirmedQuiet = false) {
    setStatus(null);
    setError(null);
    setErrorCurtains([]);
    setQuietMoveConfirm(null);

    if (!send) {
      if (draft.quiet_remove_refused.length > 0) {
        setError(formatQuietRemoveBlock(draft.quiet_remove_refused));
        setErrorCurtains(draft.quiet_remove_refused);
        return;
      }
      if (draft.booked_dep_count > 0 && !confirmedQuiet) {
        setQuietMoveConfirm({ totalBooked: draft.booked_dep_count });
        return;
      }
    }

    startTransition(async () => {
      const result = await saveScheduleDraftAction({
        productionId,
        message,
        send,
        ...keepPath(),
      });
      if (!result.ok) {
        setError(result.detail ?? "Save failed. Nothing was changed.");
        setErrorCurtains(result.curtains ?? []);
        return;
      }
      const n = result.applied_count;
      const noun = n === 1 ? "curtain" : "curtains";
      setStatus(
        send
          ? `Saved and sent. ${n} ${noun} changed.`
          : `Saved. No messages sent. ${n} ${noun} changed.`,
      );
      setMessage("");
      router.refresh();
    });
  }

  function runDiscard() {
    setAskingDiscard(false);
    setStatus(null);
    setError(null);
    startTransition(async () => {
      const result = await discardScheduleDraftAction({
        productionId,
        ...keepPath(),
      });
      if (!result.ok) {
        setError(result.detail ?? "Could not discard. Nothing was changed.");
        return;
      }
      setStatus(
        result.item_count > 0
          ? `Discarded ${result.item_count} unsaved change${result.item_count === 1 ? "" : "s"}.`
          : "Nothing to discard.",
      );
      router.refresh();
    });
  }

  return (
    <section className="admin-draft-panel" aria-label="Unsaved schedule changes">
      <div className="admin-draft-banner">
        <p className="admin-draft-count">
          {unsaved} unsaved change{unsaved === 1 ? "" : "s"}
        </p>
        {draft.stale_count > 0 ? (
          <p className="admin-draft-stale">
            Some curtains changed since you edited them. Check before saving.
          </p>
        ) : null}
        {draft.suggestions.length > 0 ? (
          <p className="admin-draft-note">
            Scrape suggestions are waiting (Accept comes later). They are not
            saved with these buttons yet.
          </p>
        ) : null}

        <label className="admin-draft-message">
          Optional message
          <textarea
            rows={2}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            disabled={pending || unsaved === 0}
            placeholder="Shown to players when you Save changes and send (optional)"
          />
        </label>

        {quietMoveConfirm ? (
          <div
            className="admin-draft-quiet-warn"
            role="alertdialog"
            aria-label="Confirm save without sending"
          >
            <p>
              {quietMoveConfirm.totalBooked} booked dep
              {quietMoveConfirm.totalBooked === 1 ? "" : "s"} won&rsquo;t be told
              about this change. Save anyway?
            </p>
            <div className="admin-draft-quiet-actions">
              <button
                type="button"
                className="admin-draft-cancel"
                disabled={pending}
                onClick={() => setQuietMoveConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-ghost"
                disabled={pending}
                onClick={() => runSave(false, true)}
              >
                {pending ? "Saving…" : "Save anyway"}
              </button>
            </div>
          </div>
        ) : null}

        <div className="admin-draft-actions">
          <button
            type="button"
            disabled={disabled || Boolean(quietMoveConfirm)}
            onClick={() => runSave(true)}
          >
            {pending ? "Saving…" : "Save changes and send"}
          </button>
          <button
            type="button"
            className="admin-ghost"
            disabled={disabled || Boolean(quietMoveConfirm)}
            onClick={() => runSave(false)}
          >
            {pending ? "Saving…" : "Save without sending"}
          </button>
          <button
            type="button"
            className="admin-draft-cancel"
            disabled={disabled || Boolean(quietMoveConfirm)}
            onClick={() => setAskingDiscard(true)}
          >
            Discard
          </button>
        </div>
      </div>

      {status ? (
        <p className="admin-banner ok" role="status">
          {status}
        </p>
      ) : null}
      {error ? (
        <div className="admin-banner error" role="alert">
          <p style={{ whiteSpace: "pre-wrap" }}>{error}</p>
          {errorCurtains.length > 0 && !error.includes("•") ? (
            <ul className="admin-draft-error-list">
              {errorCurtains.map((curtain, index) => (
                <li key={`${curtain.catalog_performance_id ?? "c"}-${index}`}>
                  {formatDraftCurtainLine(curtain)}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {askingDiscard ? (
        <AdminChoiceCard
          title={`Throw away ${unsaved} unsaved change${unsaved === 1 ? "" : "s"}?`}
          caption="The catalogue and player diaries stay as they are now."
          choices={[
            { id: "discard", label: "Discard" },
            { id: "cancel", label: "Cancel", cancel: true },
          ]}
          onChoose={() => runDiscard()}
          onClose={() => setAskingDiscard(false)}
        />
      ) : null}
    </section>
  );
}
