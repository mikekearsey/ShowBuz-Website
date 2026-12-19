/**
 * Pure rules for "not at this venue" and "wrong theatre".
 * No database and no Next.js, so the tests can run on their own.
 */

export const CURTAIN_SAVE_NEEDS_ONE = "Add at least one curtain time.";

export const ADD_WEEK_DATES_REQUIRED = "Enter a start date and an end date.";
export const ADD_WEEK_END_BEFORE_START = "The end date has to be on or after the start date.";
export const STOP_DATES_OVERLAP = "Those dates overlap another stop on this tour.";

export const ADMIN_REMOVED_REVIEW_REASON = "admin_removed";

export type VenueChoice = {
  id: string;
  venueName: string;
  city: string;
};

export type TourStopAttachmentPreview = {
  showName: string;
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
  curtainCount: number;
  diaryCount: number;
  depBookingCount: number;
  fixerDiaryCount: number;
  blocked: boolean;
};

/** A normal Tour Times save still needs at least one curtain. */
export function curtainSaveNeedsOneError(stampCount: number): string | null {
  return stampCount > 0 ? null : CURTAIN_SAVE_NEEDS_ONE;
}

/** Adding a week needs two real dates and no made-up show times. */
export function addWeekDateError(start: string, end: string): string | null {
  const startDate = start.trim();
  const endDate = end.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return ADD_WEEK_DATES_REQUIRED;
  }
  if (endDate < startDate) return ADD_WEEK_END_BEFORE_START;
  return null;
}

export type StopDateWindow = {
  startDate: string;
  endDate: string;
  venueName?: string;
  city?: string;
  reviewReason?: string | null;
};

export type StopDatePlace = {
  venueName: string;
  city: string;
};

function normPlace(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

/**
 * Same theatre for the confirm: same name, and the same town when both
 * sides name one. A blank town on one side still counts as possibly the
 * same theatre, so the confirm is not skipped. The database decides the
 * merge.
 */
export function sameTourTheatre(
  a: { venueName?: string | null; city?: string | null },
  b: { venueName?: string | null; city?: string | null },
): boolean {
  const venueA = normPlace(a.venueName);
  const venueB = normPlace(b.venueName);
  if (!venueA || venueA !== venueB) return false;
  const cityA = normPlace(a.city);
  const cityB = normPlace(b.city);
  if (cityA && cityB) return cityA === cityB;
  return true;
}

function datesOverlap(
  startDate: string,
  endDate: string,
  other: StopDateWindow,
): boolean {
  return other.startDate <= endDate && other.endDate >= startDate;
}

function liveOtherStops(others: readonly StopDateWindow[]): StopDateWindow[] {
  return others.filter((other) => !isHiddenTourStop(other.reviewReason));
}

function placeLabel(venueName: string, city: string): string {
  const venue = venueName.trim();
  const town = city.trim();
  if (venue && town && !venue.toLowerCase().includes(town.toLowerCase())) {
    return `${venue}, ${town}`;
  }
  return venue || town || "this theatre";
}

/** Other live stops at a different theatre whose dates hit the new range. */
export function overlappingOtherTheatreStops(
  start: string,
  end: string,
  others: readonly StopDateWindow[] = [],
  place?: StopDatePlace,
): StopDateWindow[] {
  const startDate = start.trim();
  const endDate = end.trim();
  return liveOtherStops(others).filter((other) => {
    if (!datesOverlap(startDate, endDate, other)) return false;
    if (place && sameTourTheatre(place, other)) return false;
    return true;
  });
}

/** Other live stops at this same theatre whose dates hit the new range. */
export function overlappingSameTheatreStops(
  start: string,
  end: string,
  others: readonly StopDateWindow[] = [],
  place?: StopDatePlace,
): StopDateWindow[] {
  if (!place) return [];
  const startDate = start.trim();
  const endDate = end.trim();
  return liveOtherStops(others).filter(
    (other) =>
      datesOverlap(startDate, endDate, other) && sameTourTheatre(place, other),
  );
}

export function overlapStopMessage(stop: StopDateWindow): string {
  const theatre = placeLabel(stop.venueName ?? "", stop.city ?? "");
  const dates = spokenWeekRange(stop.startDate, stop.endDate);
  return dates
    ? `Those dates overlap ${theatre}, ${dates}.`
    : `Those dates overlap ${theatre}.`;
}

function mergeConfirmSentence(
  hits: readonly StopDateWindow[],
  place?: StopDatePlace,
): string | null {
  if (hits.length === 0) return null;
  const town = (place?.city ?? "").trim() || (place?.venueName ?? "").trim() || "theatre";
  const weeks = hits
    .map((hit) => spokenWeekRange(hit.startDate, hit.endDate))
    .filter(Boolean)
    .join(", ");
  if (hits.length === 1) {
    return `This will also remove the other ${town} week (${weeks}). OK?`;
  }
  return `This will also remove the other ${town} weeks (${weeks}). OK?`;
}

/** Confirm before a same-theatre week is folded into the new dates. */
export function sameTheatreMergeConfirm(
  start: string,
  end: string,
  others: readonly StopDateWindow[] = [],
  place?: StopDatePlace,
): string | null {
  return mergeConfirmSentence(
    overlappingSameTheatreStops(start, end, others, place),
    place,
  );
}

export function otherStopsFromRuns(
  runs: readonly {
    id: string;
    start_date: string;
    end_date: string;
    venue_name: string;
    city?: string | null;
    review_reason?: string | null;
  }[],
  runId: string,
): StopDateWindow[] {
  return runs
    .filter((run) => run.id !== runId && !isHiddenTourStop(run.review_reason))
    .map((run) => ({
      startDate: run.start_date,
      endDate: run.end_date,
      venueName: run.venue_name,
      city: run.city ?? "",
      reviewReason: run.review_reason ?? null,
    }));
}

/**
 * Changing a stop's dates: both dates, and the end not before the start.
 * Overlap with another week is decided by the database, which can merge
 * the same theatre even when the names are spelled a little differently.
 */
export function stopDateChangeError(
  start: string,
  end: string,
  others: readonly StopDateWindow[] = [],
  place?: StopDatePlace,
): string | null {
  void others;
  void place;
  return addWeekDateError(start, end);
}

export type TourStopDatesPreview = {
  mergeWeeks: StopDateWindow[];
  clashMessage: string | null;
};

export function previewTourStopDatesFromRpc(raw: unknown): TourStopDatesPreview | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const weeksRaw = Array.isArray(row.merge_weeks) ? row.merge_weeks : [];
  const mergeWeeks: StopDateWindow[] = [];
  for (const item of weeksRaw) {
    if (!item || typeof item !== "object") continue;
    const week = item as Record<string, unknown>;
    const startDate = typeof week.start_date === "string" ? week.start_date.slice(0, 10) : "";
    const endDate = typeof week.end_date === "string" ? week.end_date.slice(0, 10) : "";
    if (!startDate || !endDate) continue;
    mergeWeeks.push({
      startDate,
      endDate,
      venueName: typeof week.venue_name === "string" ? week.venue_name : "",
      city: typeof week.city === "string" ? week.city : "",
    });
  }
  let clashMessage: string | null = null;
  if (row.clash && typeof row.clash === "object") {
    const clash = row.clash as Record<string, unknown>;
    if (typeof clash.message === "string" && clash.message.trim()) {
      clashMessage = clash.message.trim();
    }
  }
  return { mergeWeeks, clashMessage };
}

/** Confirm text from the database preview weeks. */
export function mergeConfirmFromPreview(
  preview: TourStopDatesPreview,
  place?: StopDatePlace,
): string | null {
  return mergeConfirmSentence(preview.mergeWeeks, place);
}

/** duplicate_of and admin_removed stay stored and stay off the live lists. */
export function isHiddenTourStop(reviewReason: string | null | undefined): boolean {
  return reviewReason === "duplicate_of" || reviewReason === ADMIN_REMOVED_REVIEW_REASON;
}

/** Any dep booking blocks the remove. Nothing is written. */
export function removalBlockedByDepBookings(count: number): boolean {
  return count > 0;
}

/**
 * Draft switch on: the hide or venue move waits for "Save changes and send".
 * Switch off: it is written straight away.
 */
export function stopEditWaitsForSend(draftOn: boolean): boolean {
  return draftOn;
}

function noun(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

export function depBookingBlockMessage(count: number): string {
  const n = Math.max(0, Math.trunc(count));
  return `This stop still has ${noun(n, "dep booking", "dep bookings")}. Sort that out first. Nothing was changed.`;
}

/** The confirm step. Names the show, theatre, town, dates, and what is attached. */
export function confirmStopSentence(input: {
  showName: string;
  venueName: string;
  city: string;
  dateRange: string;
  curtainCount: number;
  diaryCount: number;
  depBookingCount: number;
  fixerDiaryCount: number;
}): string {
  const place = [input.venueName.trim(), input.city.trim()].filter(Boolean).join(", ");
  const bits = [
    `${input.showName.trim() || "This show"} at ${place || "this theatre"}`,
    input.dateRange.trim(),
    noun(input.curtainCount, "curtain", "curtains"),
    noun(input.diaryCount, "chair diary", "chair diaries"),
    noun(input.depBookingCount, "dep booking", "dep bookings"),
  ].filter(Boolean);
  let sentence = `${bits.join(". ")}.`;
  if (input.fixerDiaryCount > 0) {
    sentence += ` ${noun(input.fixerDiaryCount, "of those diaries belongs to a fixer", "of those diaries belong to a fixer")}. Those stay until the fixer sends them out.`;
  }
  return sentence;
}

export function previewFromRpc(raw: unknown): TourStopAttachmentPreview | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const venueName = typeof row.venue_name === "string" ? row.venue_name : "";
  if (!venueName) return null;
  const depBookingCount = Number(row.dep_booking_count) || 0;
  return {
    showName: typeof row.show_name === "string" ? row.show_name : "",
    venueName,
    city: typeof row.city === "string" ? row.city : "",
    startDate: typeof row.start_date === "string" ? row.start_date.slice(0, 10) : "",
    endDate: typeof row.end_date === "string" ? row.end_date.slice(0, 10) : "",
    curtainCount: Number(row.curtain_count) || 0,
    diaryCount: Number(row.diary_count) || 0,
    depBookingCount,
    fixerDiaryCount: Number(row.fixer_diary_count) || 0,
    blocked: row.blocked === true || removalBlockedByDepBookings(depBookingCount),
  };
}

export function filterVenueChoices(
  venues: readonly VenueChoice[],
  query: string,
  limit = 8,
): VenueChoice[] {
  const needle = query.trim().toLowerCase();
  const matched = needle
    ? venues.filter((venue) =>
      `${venue.venueName} ${venue.city}`.toLowerCase().includes(needle)
    )
    : [...venues];
  return matched.slice(0, limit);
}

export type StopActionKind = "remove_stop" | "change_venue" | "restore_stop";

/** One line for the waiting list on the show page. */
export function formatStopActionLine(action: {
  action: string;
  venueName?: string | null;
  city?: string | null;
  targetVenueName?: string | null;
  targetCity?: string | null;
}): string {
  const venue = (action.venueName ?? "").trim() || "this stop";
  const city = (action.city ?? "").trim();
  const from = city && !venue.toLowerCase().includes(city.toLowerCase())
    ? `${venue}, ${city}`
    : venue;
  if (action.action === "change_venue") {
    const target = (action.targetVenueName ?? "").trim() || "the new theatre";
    const targetCity = (action.targetCity ?? "").trim();
    const to = targetCity && !target.toLowerCase().includes(targetCity.toLowerCase())
      ? `${target}, ${targetCity}`
      : target;
    return `Waiting to move ${from} to ${to}`;
  }
  if (action.action === "restore_stop") {
    return `Waiting to put ${from} back`;
  }
  return `Waiting to remove ${from}`;
}

const WEEK_LABEL_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

function calendarDay(value: string): { day: number; month: number; year: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { day, month, year };
}

/** "13–22 Aug 2026" from two calendar days. No weekday, no clock. */
export function spokenWeekRange(start: string, end: string): string {
  const first = calendarDay(start);
  const last = calendarDay(end);
  if (!first) return "";
  const firstMonth = WEEK_LABEL_MONTHS[first.month - 1];
  if (
    !last ||
    (first.year === last.year && first.month === last.month && first.day === last.day)
  ) {
    return `${first.day} ${firstMonth} ${first.year}`;
  }
  const lastMonth = WEEK_LABEL_MONTHS[last.month - 1];
  if (first.year === last.year && first.month === last.month) {
    return `${first.day}–${last.day} ${firstMonth} ${first.year}`;
  }
  if (first.year === last.year) {
    return `${first.day} ${firstMonth}–${last.day} ${lastMonth} ${first.year}`;
  }
  return `${first.day} ${firstMonth} ${first.year}–${last.day} ${lastMonth} ${last.year}`;
}

/** Theatre plus week, without the word Edit. Town is added when the name omits it. */
export function editWeekPlaceAndRange(input: {
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
}): string {
  const venue = input.venueName.trim();
  const city = input.city.trim();
  let place = venue || city || "this week";
  if (venue && city && !venue.toLowerCase().includes(city.toLowerCase())) {
    place = `${venue}, ${city}`;
  }
  const range = spokenWeekRange(input.startDate, input.endDate);
  return range ? `${place} ${range}` : place;
}

/**
 * Accessible name for the week Edit button.
 * "Edit Sunderland Empire 13–22 Aug 2026".
 */
export function editWeekButtonLabel(input: {
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
}): string {
  return `Edit ${editWeekPlaceAndRange(input)}`;
}
