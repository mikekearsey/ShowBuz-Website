"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  acceptScheduleSuggestionAction,
  discardScheduleDraftAction,
  rejectScheduleSuggestionAction,
  saveScheduleDraftAction,
} from "@/app/admin/actions";
import { AdminChoiceCard } from "@/components/admin/AdminChoiceCard";
import { FixReasonDialog } from "@/components/admin/FixReasonDialog";
import { formatStopActionLine } from "@/lib/admin/tour-stop-correction";
import {
  draftWaitingCount,
  draftWaitingCurtainLines,
  formatDraftCurtainLine,
  formatPendingStopLine,
  formatQuietRemoveBlock,
  formatSuggestionCurtainLine,
  formatSuggestionKindLabel,
  type ScheduleDraftCurtain,
  type ScheduleDraftOn,
  type ScheduleDraftSuggestion,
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
  const [reasonAsk, setReasonAsk] = useState<{
    send: boolean;
    confirmedQuiet: boolean;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<string | null>(null);
  const [fixerPublishNote, setFixerPublishNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCurtains, setErrorCurtains] = useState<ScheduleDraftCurtain[]>([]);
  const [askingDiscard, setAskingDiscard] = useState(false);
  const [quietMoveConfirm, setQuietMoveConfirm] = useState<{
    totalBooked: number;
  } | null>(null);
  /** Accept refused with conflict — show banner on that suggestion id. */
  const [forcedConflictIds, setForcedConflictIds] = useState<Set<string>>(
    () => new Set(),
  );

  // Curtain changes plus Tour Times stops waiting to be marked done. A stop
  // can wait on its own (its typed times already match the live curtains).
  const unsaved = draftWaitingCount(draft);
  const pendingStops = draft.pending_stops;
  const stopActions = draft.stop_actions;
  // I5: list curtain changes under the count (stops stay on the note below).
  const waitingCurtains = draftWaitingCurtainLines(draft.items, 10);
  const suggestions = draft.suggestions;
  const disabled = pending || unsaved === 0;

  function keepPath(): { month?: string; venue?: string } {
    return {
      month: returnMonth,
      venue: returnVenue ?? undefined,
    };
  }

  function askSave(send: boolean, confirmedQuiet = false) {
    setStatus(null);
    setFixerPublishNote(null);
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

    setReasonAsk({ send, confirmedQuiet });
  }

  function runSave(send: boolean, reason = "", notes = "") {
    setStatus(null);
    setFixerPublishNote(null);
    setError(null);
    setErrorCurtains([]);
    setQuietMoveConfirm(null);
    setReasonAsk(null);

    startTransition(async () => {
      const result = await saveScheduleDraftAction({
        productionId,
        message,
        send,
        reason,
        notes,
        ...keepPath(),
      });
      if (!result.ok) {
        setError(result.detail ?? "Save failed. Nothing was changed.");
        setErrorCurtains(result.curtains ?? []);
        return;
      }
      const n = result.applied_count;
      const noun = n === 1 ? "curtain" : "curtains";
      const stops = result.stops_applied;
      const stopsNote =
        stops > 0
          ? ` ${stops} tour stop${stops === 1 ? "" : "s"} marked done.`
          : "";
      setStatus(
        send
          ? `Saved and sent. ${n} ${noun} changed.${stopsNote}`
          : `Saved. No messages sent. ${n} ${noun} changed.${stopsNote}`,
      );
      const fixerCount = result.needs_fixer_publish_count;
      if (fixerCount > 0) {
        setFixerPublishNote(
          fixerCount === 1
            ? "1 curtain is on a Fixer's schedule, so it's still in players' diaries until the Fixer publishes."
            : `${fixerCount} curtains are on a Fixer's schedule, so they're still in players' diaries until the Fixer publishes.`,
        );
      } else {
        setFixerPublishNote(null);
      }
      setMessage("");
      router.refresh();
    });
  }

  function runDiscard() {
    setAskingDiscard(false);
    setStatus(null);
    setFixerPublishNote(null);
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
      const discarded = result.item_count + result.stop_count;
      setStatus(
        discarded > 0
          ? `Discarded ${discarded} unsaved change${discarded === 1 ? "" : "s"}.`
          : "Nothing to discard.",
      );
      router.refresh();
    });
  }

  function suggestionShowsConflict(suggestion: ScheduleDraftSuggestion): boolean {
    return (
      Boolean(suggestion.conflicts_with_item_id) ||
      forcedConflictIds.has(suggestion.id)
    );
  }

  function runAccept(suggestion: ScheduleDraftSuggestion, useWebsite = false) {
    setStatus(null);
    setFixerPublishNote(null);
    setError(null);
    startTransition(async () => {
      const result = await acceptScheduleSuggestionAction({
        productionId,
        itemId: suggestion.id,
        useWebsiteVersion: useWebsite,
      });
      if (!result.ok) {
        if (result.conflicts) {
          setForcedConflictIds((prev) => new Set(prev).add(suggestion.id));
        }
        setError(result.detail ?? "Couldn't update that find. Nothing was changed.");
        return;
      }
      setForcedConflictIds((prev) => {
        const next = new Set(prev);
        next.delete(suggestion.id);
        return next;
      });
      setStatus(
        useWebsite
          ? "Using the website's version. It is now a waiting change — Save to apply."
          : "Accepted. It is now a waiting change — Save to apply.",
      );
      router.refresh();
    });
  }

  function runReject(suggestion: ScheduleDraftSuggestion) {
    setStatus(null);
    setFixerPublishNote(null);
    setError(null);
    startTransition(async () => {
      const result = await rejectScheduleSuggestionAction({
        productionId,
        itemId: suggestion.id,
      });
      if (!result.ok) {
        setError(result.detail ?? "Couldn't update that find. Nothing was changed.");
        return;
      }
      setForcedConflictIds((prev) => {
        const next = new Set(prev);
        next.delete(suggestion.id);
        return next;
      });
      setStatus("Rejected. That find was cleared from the list.");
      router.refresh();
    });
  }

  return (
    <section className="admin-draft-panel" aria-label="Unsaved schedule changes">
      <div className="admin-draft-banner">
        <p className="admin-draft-count">
          {unsaved} unsaved change{unsaved === 1 ? "" : "s"}
        </p>
        {waitingCurtains.lines.length > 0 ? (
          <ul className="admin-draft-waiting-list">
            {waitingCurtains.lines.map((line, index) => (
              <li key={`${line}-${index}`}>{line}</li>
            ))}
            {waitingCurtains.more > 0 ? (
              <li className="admin-draft-waiting-more">
                and {waitingCurtains.more} more
              </li>
            ) : null}
          </ul>
        ) : null}
        {pendingStops.length > 0 ? (
          <p className="admin-draft-note">
            Includes Tour Times for{" "}
            {pendingStops.map(formatPendingStopLine).join("; ")}.{" "}
            {pendingStops.some((s) => s.refreshed) ? (
              <>
                The tour website check refreshed this stop. Discard and type it
                again.
              </>
            ) : (
              <>
                {pendingStops.length === 1 ? "That stop is" : "Those stops are"}{" "}
                not marked done until you Save. Discard leaves{" "}
                {pendingStops.length === 1 ? "it" : "them"} as{" "}
                {pendingStops.length === 1 ? "it was" : "they were"}.
              </>
            )}
          </p>
        ) : null}
        {stopActions.length > 0 ? (
          <ul className="admin-draft-waiting-list">
            {stopActions.map((action) => (
              <li key={`${action.action}-${action.venue_run_id}`}>
                {formatStopActionLine({
                  action: action.action,
                  venueName: action.venue_name,
                  city: action.city,
                  targetVenueName: action.target_venue_name,
                  targetCity: action.target_city,
                })}
                . Nothing changes for players until you Save.
              </li>
            ))}
          </ul>
        ) : null}
        {draft.stale_count > 0 ? (
          <p className="admin-draft-stale">
            Some curtains changed since you edited them. Check before saving.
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
                onClick={() => askSave(false, true)}
              >
                {pending ? "Saving…" : "Save anyway"}
              </button>
            </div>
          </div>
        ) : null}

        {reasonAsk ? (
          <FixReasonDialog
            title={reasonAsk.send ? "Save changes and send" : "Save without sending"}
            confirmLabel={reasonAsk.send ? "Save changes and send" : "Save without sending"}
            pending={pending}
            onCancel={() => setReasonAsk(null)}
            onConfirm={(reason, notes) =>
              runSave(reasonAsk.send, reason, notes)
            }
          />
        ) : null}

        <div className="admin-draft-actions">
          <button
            type="button"
            disabled={disabled || Boolean(quietMoveConfirm)}
            onClick={() => askSave(true)}
          >
            {pending ? "Saving…" : "Save changes and send"}
          </button>
          <button
            type="button"
            className="admin-ghost"
            disabled={disabled || Boolean(quietMoveConfirm)}
            onClick={() => askSave(false)}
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

      {suggestions.length > 0 ? (
        <div
          className="admin-draft-suggestions"
          aria-label="Finds from theatre websites"
        >
          <p className="admin-draft-suggestions-count">
            {suggestions.length} find{suggestions.length === 1 ? "" : "s"} from
            theatre websites
          </p>
          <p className="admin-draft-note">
            These are not unsaved changes until you Accept. Nothing goes live
            until you Save.
          </p>
          <ul className="admin-draft-suggestions-list">
            {suggestions.map((suggestion) => {
              const conflict = suggestionShowsConflict(suggestion);
              return (
                <li key={suggestion.id} className="admin-draft-suggestion-card">
                  <p className="admin-draft-suggestion-label">
                    Found on theatre website
                  </p>
                  <p className="admin-draft-suggestion-kind">
                    {formatSuggestionKindLabel(
                      suggestion.suggestion_kind,
                      suggestion,
                    )}
                  </p>
                  <p className="admin-draft-suggestion-curtain">
                    {formatSuggestionCurtainLine(suggestion)}
                  </p>
                  {suggestion.op === "remove" &&
                  suggestion.suggestion_kind === "gospel_absent" ? (
                    <p className="admin-draft-note">
                      Accept turns this into a waiting Remove. The usual Save
                      rules apply if a player has bookings on it.
                    </p>
                  ) : null}
                  {conflict ? (
                    <div
                      className="admin-draft-suggestion-conflict"
                      role="status"
                    >
                      <p>You already have a waiting change for this curtain.</p>
                      <div className="admin-draft-suggestion-actions">
                        <button
                          type="button"
                          className="admin-ghost"
                          disabled={pending}
                          onClick={() => runReject(suggestion)}
                        >
                          {pending ? "Working…" : "Keep my change"}
                        </button>
                        <button
                          type="button"
                          disabled={pending}
                          onClick={() => runAccept(suggestion, true)}
                        >
                          {pending ? "Working…" : "Use the website's version"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="admin-draft-suggestion-actions">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => runAccept(suggestion, false)}
                      >
                        {pending ? "Working…" : "Accept"}
                      </button>
                      <button
                        type="button"
                        className="admin-ghost"
                        disabled={pending}
                        onClick={() => runReject(suggestion)}
                      >
                        {pending ? "Working…" : "Reject"}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="admin-draft-note">
            Rejected finds may come back after the next website check.
          </p>
        </div>
      ) : null}

      {status ? (
        <p className="admin-banner ok" role="status">
          {status}
        </p>
      ) : null}
      {fixerPublishNote ? (
        <p className="admin-draft-quiet-warn" role="status">
          {fixerPublishNote}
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
