"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition } from "react";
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
  editWeekButtonLabel,
  editWeekPlaceAndRange,
  filterVenueChoices,
  type TourStopAttachmentPreview,
  type VenueChoice,
} from "@/lib/admin/tour-stop-correction";

/**
 * One open Edit menu on the page. The key is this copy of the control, not the
 * week id: the selected week is also drawn in the time card, and those two
 * copies must not open together.
 */
const weekMenuListeners = new Set<() => void>();
let openWeekMenuId: string | null = null;

function subscribeWeekMenu(listener: () => void) {
  weekMenuListeners.add(listener);
  return () => weekMenuListeners.delete(listener);
}

function weekMenuSnapshot(): string | null {
  return openWeekMenuId;
}

function weekMenuServerSnapshot(): string | null {
  return null;
}

function setOpenWeekMenu(menuId: string | null) {
  if (openWeekMenuId === menuId) return;
  // A confirmed save stays on screen until it finishes. Edit and Escape
  // cannot hide it, and another week cannot open over it.
  if (openWeekMenuId && writingMenuIds.has(openWeekMenuId)) return;
  openWeekMenuId = menuId;
  for (const listener of [...weekMenuListeners]) listener();
}

function useWeekMenuOpen(menuId: string): boolean {
  const openId = useSyncExternalStore(
    subscribeWeekMenu,
    weekMenuSnapshot,
    weekMenuServerSnapshot,
  );
  return openId === menuId;
}

/**
 * The selected week is drawn twice (venues list and time card). A Hide, move,
 * add, or Restore on one copy locks the other until that save returns.
 */
const writeCounts = new Map<string, number>();
const writingMenuIds = new Set<string>();
const writeListeners = new Set<() => void>();

function subscribeWrites(listener: () => void) {
  writeListeners.add(listener);
  return () => {
    writeListeners.delete(listener);
  };
}

function runWriteLocked(runId: string): boolean {
  return (writeCounts.get(runId) ?? 0) > 0;
}

function notifyWrites() {
  for (const listener of [...writeListeners]) listener();
}

function beginRunWrite(runId: string, menuId: string): boolean {
  if (runWriteLocked(runId)) return false;
  writeCounts.set(runId, 1);
  writingMenuIds.add(menuId);
  notifyWrites();
  return true;
}

function endRunWrite(runId: string, menuId: string) {
  if (!writeCounts.has(runId)) return;
  writeCounts.delete(runId);
  writingMenuIds.delete(menuId);
  notifyWrites();
}

function useRunWriteLocked(runId: string): boolean {
  return useSyncExternalStore(
    subscribeWrites,
    () => runWriteLocked(runId),
    () => false,
  );
}

type WeekNotice = { kind: "ok" | "error"; text: string };

const EMPTY_NOTICES: ReadonlyMap<string, WeekNotice> = new Map();
let weekNotices: ReadonlyMap<string, WeekNotice> = EMPTY_NOTICES;
const noticeListeners = new Set<() => void>();

function subscribeNotice(listener: () => void) {
  noticeListeners.add(listener);
  return () => {
    noticeListeners.delete(listener);
  };
}

function noticeSnapshot(): ReadonlyMap<string, WeekNotice> {
  return weekNotices;
}

function noticeServerSnapshot(): ReadonlyMap<string, WeekNotice> {
  return EMPTY_NOTICES;
}

function publishWeekNotices(next: ReadonlyMap<string, WeekNotice>) {
  weekNotices = next;
  for (const listener of [...noticeListeners]) listener();
}

function reportWeekResult(runId: string, kind: WeekNotice["kind"], text: string) {
  const next = new Map(weekNotices);
  next.set(runId, { kind, text });
  publishWeekNotices(next);
}

function clearWeekNotice(runId: string) {
  if (!weekNotices.has(runId)) return;
  const next = new Map(weekNotices);
  next.delete(runId);
  publishWeekNotices(next);
}

function useWeekNotice(runId: string): WeekNotice | null {
  const notices = useSyncExternalStore(
    subscribeNotice,
    noticeSnapshot,
    noticeServerSnapshot,
  );
  return notices.get(runId) ?? null;
}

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
  const menuId = useId();
  const menuOpen = useWeekMenuOpen(menuId);
  const writeLocked = useRunWriteLocked(runId);
  const actionLocked = pending || writeLocked;
  const sharedNotice = useWeekNotice(runId);
  const visibleError = error ?? (sharedNotice?.kind === "error" ? sharedNotice.text : null);
  const visibleNote = note ?? (sharedNotice?.kind === "ok" ? sharedNotice.text : null);
  const previewRequest = useRef(0);
  const menuWasOpen = useRef(false);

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
    const request = ++previewRequest.current;
    setError(null);
    setNote(null);
    setMode(next);
    setPreview(null);
    setChosen(null);
    startTransition(async () => {
      const result = await previewTourStopRemovalAction({ runId });
      if (request !== previewRequest.current) return;
      if (!result.ok) {
        showError(result.error);
        setMode(null);
        return;
      }
      setPreview(result.preview);
    });
  }

  function finish(draft: boolean, done: string) {
    const text = draft
      ? `${done} It is on the waiting list until you press Save changes and send. Nothing has changed for players yet.`
      : done;
    reset();
    setNote(text);
    endRunWrite(runId, menuId);
    if (openWeekMenuId === menuId) setOpenWeekMenu(null);
    reportWeekResult(runId, "ok", text);
    router.refresh();
  }

  function toggleMenu() {
    if (writeLocked) return;
    const next = menuOpen ? null : menuId;
    if (openWeekMenuId && writingMenuIds.has(openWeekMenuId) && next !== openWeekMenuId) {
      return;
    }
    if (!menuOpen) {
      setNote(null);
      setError(null);
      clearWeekNotice(runId);
    }
    setOpenWeekMenu(next);
  }

  function showError(text: string) {
    setError(text);
    reportWeekResult(runId, "error", text);
  }

  useEffect(() => {
    const listener = () => {
      const open = openWeekMenuId === menuId;
      if (menuWasOpen.current && !open) {
        previewRequest.current += 1;
        setPreview(null);
        setMode(null);
        setChosen(null);
        setQuery("");
        setAddStart("");
        setAddEnd("");
        setError(null);
        if (weekNotices.get(runId)?.kind === "error") clearWeekNotice(runId);
      }
      menuWasOpen.current = open;
    };
    weekMenuListeners.add(listener);
    return () => {
      weekMenuListeners.delete(listener);
      writingMenuIds.delete(menuId);
      if (openWeekMenuId !== menuId) return;
      openWeekMenuId = null;
      for (const other of [...weekMenuListeners]) other();
    };
  }, [menuId, runId]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenWeekMenu(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  function confirmRemove() {
    if (!preview || preview.blocked) return;
    if (!beginRunWrite(runId, menuId)) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await removeTourStopAction({ runId, productionId });
        if (!result.ok) {
          showError(result.error);
          return;
        }
        finish(
          result.draft,
          "This stop is hidden. A later scrape will not bring it back.",
        );
      } finally {
        endRunWrite(runId, menuId);
      }
    });
  }

  function confirmAdd() {
    if (!chosen) return;
    const dateError = addWeekDateError(addStart, addEnd);
    if (dateError) {
      showError(dateError);
      return;
    }
    if (!beginRunWrite(runId, menuId)) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await addTourStopAction({
          productionId,
          venueId: chosen.id,
          startDate: addStart,
          endDate: addEnd,
        });
        if (!result.ok) {
          showError(result.error);
          return;
        }
        finish(
          result.draft,
          `Added ${chosen.venueName}, ${formatStopDateRange(addStart, addEnd)}. No show times were made up.`,
        );
      } finally {
        endRunWrite(runId, menuId);
      }
    });
  }

  function confirmMove() {
    if (!preview || preview.blocked || !chosen) return;
    if (!beginRunWrite(runId, menuId)) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await changeTourStopVenueAction({
          runId,
          venueId: chosen.id,
          productionId,
        });
        if (!result.ok) {
          showError(result.error);
          return;
        }
        finish(
          result.draft,
          `Moved to ${chosen.venueName}. The scrape can still fill in show times.`,
        );
      } finally {
        endRunWrite(runId, menuId);
      }
    });
  }

  function restore() {
    if (!beginRunWrite(runId, menuId)) return;
    setError(null);
    setNote(null);
    startTransition(async () => {
      try {
        const result = await restoreTourStopAction({ runId, productionId });
        if (!result.ok) {
          showError(result.error);
          return;
        }
        finish(
          result.draft,
          "This stop is back.",
        );
      } finally {
        endRunWrite(runId, menuId);
      }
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
  const weekLabelInput = {
    venueName,
    city,
    startDate,
    endDate,
  };
  const editLabel = editWeekButtonLabel(weekLabelInput);
  const weekLabel = editWeekPlaceAndRange(weekLabelInput);

  return (
    <div className="admin-tour-stop-correction">
      {removed ? (
        <button
          type="button"
          className="admin-tour-stop-text"
          onClick={restore}
          disabled={actionLocked}
        >
          {pending ? "Restoring…" : "Restore"}
        </button>
      ) : (
        <>
          <button
            type="button"
            className="admin-tiny"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? menuId : undefined}
            aria-label={editLabel}
            onClick={toggleMenu}
            disabled={writeLocked}
          >
            Edit
          </button>
          {menuOpen ? (
            <div id={menuId} className="admin-tour-stop-menu" role="group" aria-label={weekLabel}>
              <button
                type="button"
                className="admin-tour-times-cancel"
                onClick={() => loadPreview("remove")}
                disabled={actionLocked}
              >
                Cancel this week.
              </button>
              <button
                type="button"
                className="admin-tour-stop-text"
                onClick={() => loadPreview("move")}
                disabled={actionLocked}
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
                disabled={actionLocked}
              >
                Add a week at another theatre.
              </button>
            </div>
          ) : null}
        </>
      )}

      {menuOpen && mode === "add" ? (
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
                disabled={actionLocked}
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

      {menuOpen && preview && mode && mode !== "add" ? (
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
                disabled={actionLocked}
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
                    disabled={actionLocked}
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

      {visibleError ? (
        <p className="admin-banner error" role="alert">
          {visibleError}
        </p>
      ) : null}
      {visibleNote ? (
        <p className="admin-banner ok" role="status">
          {visibleNote}
        </p>
      ) : null}
    </div>
  );
}
