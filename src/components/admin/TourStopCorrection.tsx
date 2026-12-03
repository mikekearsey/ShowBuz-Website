"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  addTourStopAction,
  changeTourStopVenueAction,
  previewTourStopRemovalAction,
  removeTourStopAction,
  restoreTourStopAction,
} from "@/app/admin/actions";
import { formatStopDateRange } from "@/lib/admin/tour-times";
import {
  addWeekDateError,
  confirmStopSentence,
  depBookingBlockMessage,
  filterVenueChoices,
  type TourStopAttachmentPreview,
  type VenueChoice,
} from "@/lib/admin/tour-stop-correction";

type Props = {
  runId: string;
  productionId: string;
  showName: string;
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
  venues: VenueChoice[];
  /** A stop that is already hidden only offers Restore. */
  removed?: boolean;
};

export function TourStopCorrection({
  runId,
  productionId,
  showName,
  venueName,
  city,
  startDate,
  endDate,
  venues,
  removed = false,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [preview, setPreview] = useState<TourStopAttachmentPreview | null>(null);
  const [mode, setMode] = useState<"remove" | "move" | "add" | null>(null);
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<VenueChoice | null>(null);
  const [addStart, setAddStart] = useState("");
  const [addEnd, setAddEnd] = useState("");

  function reset() {
    setPreview(null);
    setMode(null);
    setChosen(null);
    setQuery("");
    setAddStart("");
    setAddEnd("");
    setError(null);
  }

  function loadPreview(next: "remove" | "move") {
    setError(null);
    setNote(null);
    setMode(next);
    setPreview(null);
    setChosen(null);
    startTransition(async () => {
      const result = await previewTourStopRemovalAction({ runId });
      if (!result.ok) {
        setError(result.error);
        setMode(null);
        return;
      }
      setPreview(result.preview);
    });
  }

  function finish(draft: boolean, done: string) {
    reset();
    setNote(
      draft
        ? `${done} It is on the waiting list until you press Save changes and send. Nothing has changed for players yet.`
        : done,
    );
    router.refresh();
  }

  function confirmRemove() {
    if (!preview || preview.blocked) return;
    setError(null);
    startTransition(async () => {
      const result = await removeTourStopAction({ runId, productionId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      finish(
        result.draft,
        "This stop is hidden. A later scrape will not bring it back.",
      );
    });
  }

  function confirmAdd() {
    if (!chosen) return;
    const dateError = addWeekDateError(addStart, addEnd);
    if (dateError) {
      setError(dateError);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await addTourStopAction({
        productionId,
        venueId: chosen.id,
        startDate: addStart,
        endDate: addEnd,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      finish(
        result.draft,
        `Added ${chosen.venueName}, ${formatStopDateRange(addStart, addEnd)}. No show times were made up.`,
      );
    });
  }

  function confirmMove() {
    if (!preview || preview.blocked || !chosen) return;
    setError(null);
    startTransition(async () => {
      const result = await changeTourStopVenueAction({
        runId,
        venueId: chosen.id,
        productionId,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      finish(
        result.draft,
        `Moved to ${chosen.venueName}. The scrape can still fill in show times.`,
      );
    });
  }

  function restore() {
    setError(null);
    setNote(null);
    startTransition(async () => {
      const result = await restoreTourStopAction({ runId, productionId });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      finish(
        result.draft,
        "This stop is back.",
      );
    });
  }

  const dateRange = formatStopDateRange(startDate, endDate);
  const sentence = preview
    ? confirmStopSentence({
      showName: preview.showName || showName,
      venueName: preview.venueName || venueName,
      city: preview.city || city,
      dateRange,
      curtainCount: preview.curtainCount,
      diaryCount: preview.diaryCount,
      depBookingCount: preview.depBookingCount,
      fixerDiaryCount: preview.fixerDiaryCount,
    })
    : "";
  const matches = filterVenueChoices(venues, query);

  return (
    <div className="admin-tour-stop-correction">
      {removed ? (
        <button
          type="button"
          className="admin-tour-stop-text"
          onClick={restore}
          disabled={pending}
        >
          {pending ? "Restoring…" : "Restore"}
        </button>
      ) : (
        <>
          <button
            type="button"
            className="admin-tour-times-cancel"
            onClick={() => loadPreview("remove")}
            disabled={pending}
          >
            Cancel this week.
          </button>
          <button
            type="button"
            className="admin-tour-stop-text"
            onClick={() => loadPreview("move")}
            disabled={pending}
          >
            Wrong theatre: change venue.
          </button>
          <button
            type="button"
            className="admin-tour-stop-text"
            onClick={() => {
              setError(null);
              setNote(null);
              setPreview(null);
              setChosen(null);
              setMode("add");
            }}
            disabled={pending}
          >
            Add a week at another theatre.
          </button>
        </>
      )}

      {mode === "add" ? (
        <div className="admin-tour-stop-confirm" role="region" aria-label="Add a week">
          <p>
            Add a week for {showName}. Dates only. No show times are made up.
          </p>
          <label>
            Theatre
            <input
              type="search"
              value={query}
              placeholder="Search theatres"
              onChange={(event) => {
                setQuery(event.target.value);
                setChosen(null);
              }}
            />
          </label>
          <ul>
            {matches.map((venue) => (
              <li key={venue.id}>
                <button
                  type="button"
                  className="admin-tour-stop-text"
                  onClick={() => setChosen(venue)}
                >
                  {venue.venueName}, {venue.city}
                </button>
              </li>
            ))}
          </ul>
          <label>
            First night
            <input type="date" value={addStart} onChange={(event) => setAddStart(event.target.value)} />
          </label>
          <label>
            Last night
            <input type="date" value={addEnd} onChange={(event) => setAddEnd(event.target.value)} />
          </label>
          {chosen ? (
            <p>
              <button
                type="button"
                className="admin-tour-stop-text"
                onClick={confirmAdd}
                disabled={pending}
              >
                {pending ? "Adding…" : `Add ${chosen.venueName}`}
              </button>
            </p>
          ) : null}
          <button type="button" className="admin-tour-stop-text" onClick={reset} disabled={pending}>
            Cancel
          </button>
        </div>
      ) : null}

      {preview && mode && mode !== "add" ? (
        <div className="admin-tour-stop-confirm" role="region" aria-label="Confirm stop change">
          <p>{sentence}</p>
          {preview.blocked ? (
            <p className="admin-banner error" role="alert">
              {depBookingBlockMessage(preview.depBookingCount)}
            </p>
          ) : mode === "remove" ? (
            <p>
              <button
                type="button"
                className="admin-tour-times-cancel"
                onClick={confirmRemove}
                disabled={pending}
              >
                {pending ? "Removing…" : "Hide this stop"}
              </button>
              <button type="button" className="admin-tour-stop-text" onClick={reset} disabled={pending}>
                Cancel
              </button>
            </p>
          ) : (
            <div>
              <label>
                Theatre
                <input
                  type="search"
                  value={query}
                  placeholder="Search theatres"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setChosen(null);
                  }}
                />
              </label>
              {venues.length === 0 ? (
                <p className="admin-footnote">The theatre list is not available.</p>
              ) : (
                <ul>
                  {matches.map((venue) => (
                    <li key={venue.id}>
                      <button
                        type="button"
                        className="admin-tour-stop-text"
                        onClick={() => setChosen(venue)}
                      >
                        {venue.venueName}, {venue.city}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {chosen ? (
                <p>
                  Move these dates to {chosen.venueName}, {chosen.city}. Any show times already stored move too. No new times are made up.{" "}
                  <button
                    type="button"
                    className="admin-tour-stop-text"
                    onClick={confirmMove}
                    disabled={pending}
                  >
                    {pending ? "Moving…" : "Change venue"}
                  </button>
                </p>
              ) : null}
              <button type="button" className="admin-tour-stop-text" onClick={reset} disabled={pending}>
                Cancel
              </button>
            </div>
          )}
        </div>
      ) : null}

      {error ? (
        <p className="admin-banner error" role="alert">
          {error}
        </p>
      ) : null}
      {note ? (
        <p className="admin-banner ok" role="status">
          {note}
        </p>
      ) : null}
    </div>
  );
}
