"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveTourStopTimesAction } from "@/app/admin/actions";
import { FixReasonDialog } from "@/components/admin/FixReasonDialog";
import { TourStopCorrection } from "@/components/admin/TourStopCorrection";
import {
  curtainSaveNeedsOneError,
  type StopDateWindow,
  type VenueChoice,
} from "@/lib/admin/tour-stop-correction";
import {
  eachRunDay,
  formatCurtainPreview,
  formatRunDayWithYear,
  formatStopDateRangeWithYear,
  formatStopTimeZoneLabel,
  isMatineeTime,
  type TourCurtainStamp,
  type TourTimesNeedStop,
} from "@/lib/admin/tour-times";
import { formatTimeBoxInput } from "@/lib/admin/time-box";

type DayDraft = {
  date: string;
  /** Matinee box (usually before 17:00). */
  time1: string;
  /** Evening box (usually 17:00 or later). */
  time2: string;
  noShow: boolean;
};

/** Distinct times on one day, earliest first. */
function timesForDay(nights: TourCurtainStamp[], date: string): string[] {
  return [
    ...new Set(nights.filter((night) => night.date === date).map((night) => night.time)),
  ].sort();
}

function stampKey(stamp: TourCurtainStamp): string {
  return `${stamp.date}T${stamp.time}`;
}

/** "Tue 17 Nov 20:00" */
function stampLabel(stamp: TourCurtainStamp): string {
  return `${formatRunDayWithYear(stamp.date)} ${stamp.time}`;
}

/** Days holding more curtains than the two boxes can show: date → how many. */
function overfullDays(nights: TourCurtainStamp[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const date of new Set(nights.map((night) => night.date))) {
    const count = timesForDay(nights, date).length;
    if (count > 2) out.set(date, count);
  }
  return out;
}

/** Live stop or F1 draft-effective window + nights used to fill the boxes. */
type BoxSource = {
  startDate: string;
  endDate: string;
  nights: TourCurtainStamp[];
};

/** Changes when the stop's stored curtains (or its dates) change. */
function boxSourceKey(source: BoxSource): string {
  return [
    source.startDate,
    source.endDate,
    ...source.nights.map(stampKey).sort(),
  ].join("|");
}

/** How many removed curtains the "Save anyway?" question names before "and N more". */
const CONFIRM_LIST_MAX = 12;

/** Place times into matinee / evening boxes by clock, not by list order. */
function assignBoxes(times: string[]): { time1: string; time2: string } {
  // A day with more than two is flagged on its row and Save is blocked (see overfullDays).
  const a = times[0];
  const b = times[1];
  if (!a) return { time1: "", time2: "" };
  if (!b) {
    return isMatineeTime(a) ? { time1: a, time2: "" } : { time1: "", time2: a };
  }
  const aMat = isMatineeTime(a);
  const bMat = isMatineeTime(b);
  if (aMat && !bMat) return { time1: a, time2: b };
  if (!aMat && bMat) return { time1: b, time2: a };
  // Two afternoon or two evening: earlier → matinee box, later → evening box.
  return { time1: a, time2: b };
}

function buildInitialDays(source: BoxSource): DayDraft[] {
  return eachRunDay(source.startDate, source.endDate).map((date) => {
    const { time1, time2 } = assignBoxes(timesForDay(source.nights, date));
    return { date, time1, time2, noShow: false };
  });
}

/**
 * Redraw the times table for a new date range.
 * Same number of days: the typed times stay in order on the new dates.
 * A longer or shorter week keeps a day that did not move and leaves a new day empty.
 */
function daysForRange(
  start: string,
  end: string,
  previous: DayDraft[],
  nights: TourCurtainStamp[],
): DayDraft[] {
  const dates = eachRunDay(start, end);
  if (dates.length === 0) return previous;
  const sameLength = previous.length === dates.length;
  return dates.map((date, index) => {
    const exact = previous.find((day) => day.date === date);
    if (exact) return { ...exact };
    if (sameLength) {
      const shifted = previous[index];
      if (shifted) return { ...shifted, date };
    }
    const { time1, time2 } = assignBoxes(timesForDay(nights, date));
    return { date, time1, time2, noShow: false };
  });
}

/** Muted row note when both filled boxes fall on the same side of 17:00. */
function sameSlotNote(time1: string, time2: string): string | null {
  const a = normalizeTime(time1);
  const b = normalizeTime(time2);
  if (!a || !b) return null;
  const aMat = isMatineeTime(a);
  const bMat = isMatineeTime(b);
  if (aMat && bMat) return "Two afternoon times";
  if (!aMat && !bMat) return "Two evening times";
  return null;
}

function normalizeTime(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return null;
  const hour = Number(trimmed.slice(0, 2));
  const minute = Number(trimmed.slice(3, 5));
  if (hour > 23 || minute > 59) return null;
  return trimmed;
}

function collectStamps(days: DayDraft[]): {
  stamps: TourCurtainStamp[];
  error: string | null;
} {
  const stamps: TourCurtainStamp[] = [];
  for (const day of days) {
    if (day.noShow) continue;
    const a = normalizeTime(day.time1);
    const b = normalizeTime(day.time2);
    if (day.time1.trim() && !a) {
      return { stamps: [], error: `Invalid time on ${formatRunDayWithYear(day.date)}.` };
    }
    if (day.time2.trim() && !b) {
      return { stamps: [], error: `Invalid time on ${formatRunDayWithYear(day.date)}.` };
    }
    if (a && b && a === b) {
      return {
        stamps: [],
        error: `Two identical times on ${formatRunDayWithYear(day.date)}.`,
      };
    }
    if (a) stamps.push({ date: day.date, time: a });
    if (b) stamps.push({ date: day.date, time: b });
  }
  const needsOne = curtainSaveNeedsOneError(stamps.length);
  if (needsOne) {
    return { stamps: [], error: needsOne };
  }
  return { stamps, error: null };
}

const DEFAULT_TIME1 = "14:30";
const DEFAULT_TIME2 = "19:30";

/** "19:30 on Tue 17 Nov · 14:30 on Wed 18 Nov" from draft waiting stamps. */
function formatWaitingDraftTimesLine(stamps: TourCurtainStamp[]): string {
  return stamps
    .map((stamp) => `${stamp.time} on ${formatRunDayWithYear(stamp.date)}`)
    .join(" · ");
}

export function TourTimesStopCard({
  stop,
  calendarMonth,
  waitingForSave,
  waitingDraftTimes,
  draftBoxSource,
  venues = [],
  otherStops = [],
}: {
  stop: TourTimesNeedStop;
  /** Theatres from the venue list, for "Wrong theatre: change venue." */
  venues?: VenueChoice[];
  /** Other stops on this tour, so a date change can refuse an overlap. */
  otherStops?: readonly StopDateWindow[];
  /**
   * Show page only: the YYYY-MM its calendar is showing. After a save the page
   * stays on this stop, and on this month unless only another month's days changed.
   */
  calendarMonth?: string;
  /**
   * Draft switch ON: this stop's times were saved to the waiting list and the
   * stop is not marked done until Save on the show page.
   */
  waitingForSave?: boolean;
  /**
   * T2: clocks held in the schedule draft for this stop (waiting line only).
   */
  waitingDraftTimes?: TourCurtainStamp[];
  /**
   * F1: when the stop is waiting for Save, fill the boxes from draft-effective
   * times over the waiting window so an unchanged re-Save nets to nothing.
   * Switch OFF / not waiting: omit — boxes stay on live stop nights.
   */
  draftBoxSource?: BoxSource;
}) {
  const router = useRouter();
  const [askingReason, setAskingReason] = useState(false);
  const pendingSaveRef = useRef<{
    stamps: TourCurtainStamp[];
    changedDates: string[];
  } | null>(null);
  // Waiting stop → draft-effective window/nights; otherwise the live stop.
  const boxSource = useMemo<BoxSource>(
    () =>
      draftBoxSource ?? {
        startDate: stop.startDate,
        endDate: stop.endDate,
        nights: stop.nights,
      },
    [draftBoxSource, stop.startDate, stop.endDate, stop.nights],
  );
  const [days, setDays] = useState<DayDraft[]>(() => buildInitialDays(boxSource));
  const [draftRange, setDraftRange] = useState<{ start: string; end: string } | null>(null);
  const viewStart = draftRange?.start ?? boxSource.startDate;
  const viewEnd = draftRange?.end ?? boxSource.endDate;
  // The server sent different curtains for this stop (a save, or Remove / Restore
  // on the calendar underneath): show those, never stale boxes that Save would write back.
  // A date draft redraws the same times on the new days without waiting for a save.
  const dataKey = useMemo(() => boxSourceKey(boxSource), [boxSource]);
  const rangeKey = `${dataKey}|${viewStart}|${viewEnd}`;
  const [loadedKey, setLoadedKey] = useState(rangeKey);
  if (loadedKey !== rangeKey) {
    const serverChanged = !loadedKey.startsWith(`${dataKey}|`);
    setLoadedKey(rangeKey);
    if (serverChanged) setDraftRange(null);
    setDays((current) =>
      serverChanged
        ? buildInitialDays(boxSource)
        : daysForRange(viewStart, viewEnd, current, boxSource.nights),
    );
  }
  const overfull = useMemo(
    () => overfullDays(boxSource.nights),
    [boxSource.nights],
  );
  const blockedReason = useMemo(() => {
    const first = [...overfull.keys()].sort()[0];
    if (!first) return null;
    const others = overfull.size - 1;
    const also =
      others > 0 ? ` (and ${others} more ${others === 1 ? "day" : "days"})` : "";
    return `Save is off for this stop: ${formatRunDayWithYear(first)} has ${overfull.get(first)} curtains${also}. The boxes hold two a day, so saving here would drop one.`;
  }, [overfull]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [savedDraft, setSavedDraft] = useState(false);
  const [pending, startTransition] = useTransition();
  // Faded hint in empty boxes; follows the last good time typed in that column.
  const [hint1, setHint1] = useState(DEFAULT_TIME1);
  const [hint2, setHint2] = useState(DEFAULT_TIME2);
  const listRef = useRef<HTMLUListElement>(null);

  const preview = useMemo(() => {
    const { stamps, error: previewError } = collectStamps(days);
    if (previewError && stamps.length === 0 && !days.some((d) => !d.noShow && (d.time1 || d.time2))) {
      return "0 curtains";
    }
    if (stamps.length === 0) return "0 curtains";
    return formatCurtainPreview(stamps);
  }, [days]);

  function updateDay(date: string, patch: Partial<DayDraft>) {
    setSaved(false);
    setSavedDraft(false);
    setError(null);
    setDays((prev) =>
      prev.map((day) => (day.date === date ? { ...day, ...patch } : day)),
    );
  }

  function changeTime(date: string, column: 1 | 2, value: string) {
    const day = days.find((row) => row.date === date);
    const previous = column === 1 ? (day?.time1 ?? "") : (day?.time2 ?? "");
    const formatted = formatTimeBoxInput(value, previous);
    updateDay(date, column === 1 ? { time1: formatted } : { time2: formatted });
    const good = normalizeTime(formatted);
    if (good) (column === 1 ? setHint1 : setHint2)(good);
  }

  // Return: empty box takes the hint, then focus moves to the same box on the next open day.
  function onTimeKeyDown(
    event: React.KeyboardEvent<HTMLInputElement>,
    index: number,
    column: 1 | 2,
  ) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const day = days[index];
    const current = column === 1 ? day.time1 : day.time2;
    if (!current.trim()) {
      updateDay(day.date, column === 1 ? { time1: hint1 } : { time2: hint2 });
    }
    const inputs = listRef.current?.querySelectorAll<HTMLInputElement>(
      `input[data-time-col="${column}"]`,
    );
    if (!inputs) return;
    for (let i = index + 1; i < inputs.length; i++) {
      if (!inputs[i].disabled) {
        inputs[i].focus();
        return;
      }
    }
  }

  function reset() {
    setDays(buildInitialDays({ ...boxSource, startDate: viewStart, endDate: viewEnd }));
    setHint1(DEFAULT_TIME1);
    setHint2(DEFAULT_TIME2);
    setError(null);
    setSaved(false);
    setSavedDraft(false);
  }

  function save() {
    // Never silently drop a curtain the two boxes cannot show.
    if (blockedReason) {
      setError(blockedReason);
      return;
    }
    const { stamps, error: checkError } = collectStamps(days);
    if (checkError) {
      setError(checkError);
      return;
    }

    // Saving replaces every curtain at this stop, so anything stored that is not
    // in the boxes now is deleted. A changed time removes the old one. Ask first.
    const keeping = new Set(stamps.map(stampKey));
    const stored = new Map(boxSource.nights.map((night) => [stampKey(night), night]));
    const removed = [...stored.keys()]
      .filter((key) => !keeping.has(key))
      .sort()
      .map((key) => stored.get(key)!);
    if (removed.length > 0) {
      const listed = removed.slice(0, CONFIRM_LIST_MAX).map(stampLabel).join(", ");
      const more =
        removed.length > CONFIRM_LIST_MAX
          ? `, and ${removed.length - CONFIRM_LIST_MAX} more`
          : "";
      const noun = removed.length === 1 ? "curtain" : "curtains";
      const question = `This will remove ${removed.length} ${noun}: ${listed}${more}. Save anyway?`;
      if (!window.confirm(question)) return;
    }
    const changedDates = [
      ...removed,
      ...stamps.filter((stamp) => !stored.has(stampKey(stamp))),
    ]
      .map((stamp) => stamp.date)
      .sort();

    pendingSaveRef.current = { stamps, changedDates };
    setAskingReason(true);
  }

  function saveWithReason(reason: string, notes: string) {
    const pendingSave = pendingSaveRef.current;
    if (!pendingSave) return;
    const { stamps, changedDates } = pendingSave;
    setAskingReason(false);
    setError(null);
    setSaved(false);
    setSavedDraft(false);
    startTransition(async () => {
      const result = await saveTourStopTimesAction({
        runId: stop.runId,
        productionId: stop.productionId,
        datesTimes: stamps,
        reason,
        notes,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.draft) {
        setSavedDraft(true);
        if (!calendarMonth) {
          router.refresh();
          return;
        }
        const inView =
          changedDates.length === 0 ||
          changedDates.some((date) => date.startsWith(calendarMonth));
        const month = inView ? calendarMonth : changedDates[0].slice(0, 7);
        const href = `/admin/shows/${stop.productionId}?month=${month}&venue=${encodeURIComponent(stop.runId)}&ok=draft_tour`;
        router.replace(href, { scroll: false });
        return;
      }
      setSaved(true);
      if (!calendarMonth) {
        router.refresh();
        return;
      }
      // Show page: keep this stop selected and the calendar on a month where the
      // change is visible. Also drops any old ?ok= banner from the address.
      const inView =
        changedDates.length === 0 ||
        changedDates.some((date) => date.startsWith(calendarMonth));
      const month = inView ? calendarMonth : changedDates[0].slice(0, 7);
      const href = `/admin/shows/${stop.productionId}?month=${month}&venue=${encodeURIComponent(stop.runId)}`;
      if (`${window.location.pathname}${window.location.search}` === href) {
        router.refresh();
      } else {
        router.replace(href, { scroll: false });
      }
    });
  }

  const venueLine = [stop.venueName, stop.city].filter(Boolean).join(", ");
  const zoneLabel = formatStopTimeZoneLabel(stop.timeZone);

  return (
    <article className="admin-tour-times-card">
      <header className="admin-tour-times-card-head">
        <div>
          <h3>
            <Link href={`/admin/shows/${stop.productionId}`}>{stop.productionName}</Link>
          </h3>
          <p className="admin-tour-times-meta">
            {venueLine}
            {venueLine ? " · " : ""}
            {formatStopDateRangeWithYear(viewStart, viewEnd)}
          </p>
          {stop.reason ? <p className="admin-reason">{stop.reason}</p> : null}
          {zoneLabel ? (
            <p className="admin-tour-times-zone">{zoneLabel}</p>
          ) : null}
        </div>
        {stop.boxOfficeUrl ? (
          <a
            href={stop.boxOfficeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="admin-tour-times-pill"
          >
            Open box office
          </a>
        ) : null}
      </header>

      <div className="admin-tour-times-day head" aria-hidden="true">
        <span />
        <span className="admin-tour-times-compare-label">Matinee</span>
        <span className="admin-tour-times-compare-label">Evening</span>
        <span />
      </div>

      <ul ref={listRef} className="admin-tour-times-days">
        {days.map((day, index) => {
          const tooMany = overfull.get(day.date);
          const note = tooMany
            ? `${tooMany} curtains on this day — can't edit here`
            : day.noShow
              ? null
              : sameSlotNote(day.time1, day.time2);
          return (
            <li key={day.date}>
              <div className="admin-tour-times-day">
                <span className="admin-tour-times-day-label">{formatRunDayWithYear(day.date)}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={hint1}
                  aria-label={`${formatRunDayWithYear(day.date)} matinee`}
                  data-time-col="1"
                  className="admin-tour-times-time"
                  value={day.time1}
                  disabled={day.noShow || pending || Boolean(tooMany)}
                  onChange={(event) => changeTime(day.date, 1, event.target.value)}
                  onKeyDown={(event) => onTimeKeyDown(event, index, 1)}
                />
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={hint2}
                  aria-label={`${formatRunDayWithYear(day.date)} evening`}
                  data-time-col="2"
                  className="admin-tour-times-time"
                  value={day.time2}
                  disabled={day.noShow || pending || Boolean(tooMany)}
                  onChange={(event) => changeTime(day.date, 2, event.target.value)}
                  onKeyDown={(event) => onTimeKeyDown(event, index, 2)}
                />
                <label className="admin-tour-times-noshow">
                  <input
                    type="checkbox"
                    checked={day.noShow}
                    disabled={pending || Boolean(tooMany)}
                    onChange={(event) =>
                      updateDay(day.date, {
                        noShow: event.target.checked,
                        ...(event.target.checked ? { time1: "", time2: "" } : {}),
                      })
                    }
                  />
                  No show
                </label>
              </div>
              {note ? (
                <p className="admin-muted" style={{ margin: "2px 0 0", fontSize: 12 }}>
                  {note}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="admin-tour-times-preview" aria-live="polite">
        {preview}
      </p>

      {error ? (
        <p className="admin-banner error" role="alert">
          {error}
        </p>
      ) : null}
      {savedDraft ? (
        <p className="admin-banner ok" role="status">
          Saved to the waiting list. Nothing has changed for players yet, and
          this stop is not marked done until you Save.{" "}
          <a href={`/admin/shows/${stop.productionId}`}>Open the show page</a> to
          Save or Discard.
        </p>
      ) : waitingForSave ? (
        <p className="admin-footnote" role="status">
          {waitingDraftTimes && waitingDraftTimes.length > 0 ? (
            <>
              Waiting to be saved: {formatWaitingDraftTimesLine(waitingDraftTimes)}
              .{" "}
            </>
          ) : null}
          This stop&rsquo;s times are on the waiting list. It is not marked done
          until you Save on{" "}
          <a href={`/admin/shows/${stop.productionId}`}>the show page</a>.
        </p>
      ) : null}
      {saved ? (
        <p className="admin-banner ok" role="status">
          Saved ✓ — admin times
        </p>
      ) : null}

      {askingReason ? (
        <FixReasonDialog
          title="Save times"
          confirmLabel="Save"
          pending={pending}
          onCancel={() => {
            setAskingReason(false);
            pendingSaveRef.current = null;
          }}
          onConfirm={saveWithReason}
        />
      ) : null}

      <div className="admin-tour-times-actions">
        <button
          type="button"
          className="admin-tour-times-pill solid"
          onClick={save}
          disabled={pending || Boolean(blockedReason)}
        >
          {pending ? "Saving…" : "Save"}
        </button>
        <button
          type="button"
          className="admin-tour-times-cancel"
          onClick={reset}
          disabled={pending}
        >
          Cancel
        </button>
        <p className="admin-tour-times-save-note">
          {blockedReason ??
            "Saving replaces all times for this stop. Empty boxes and No show remove curtains."}
        </p>
      </div>
      <TourStopCorrection
        runId={stop.runId}
        productionId={stop.productionId}
        showName={stop.productionName}
        venueName={stop.venueName}
        city={stop.city}
        startDate={stop.startDate}
        endDate={stop.endDate}
        venues={venues}
        otherStops={otherStops}
        onDraftDates={(startDate, endDate) => setDraftRange({ start: startDate, end: endDate })}
      />
    </article>
  );
}
