import { isMissingSchema, plainAdminError } from "@/lib/admin/schema";
import {
  londonCalendarDate,
  splitAttentionRows,
  type TourCurtainStamp,
} from "./tour-times-format";

export type { TourCurtainStamp } from "./tour-times-format";
export {
  conflictingCurtains,
  formatCurtainPreview,
  formatCurtainPreviewFull,
  formatRunDayLabel,
  formatRunDayWithYear,
  formatStopDateRange,
  formatStopDateRangeWithYear,
  futureCurtainDisagreement,
  londonCalendarDate,
  splitAttentionRows,
  TOUR_ATTENTION_GROUPS,
} from "./tour-times-format";

type RestErrorBody = { message?: string; error?: string; code?: string; hint?: string };

/**
 * Before 17:00 = matinee; 17:00 or later = evening.
 * Matches the scraper listingSlot rule (hour < 17).
 */
export function isMatineeTime(hhmm: string): boolean {
  const hour = Number(hhmm.slice(0, 2));
  return Number.isFinite(hour) && hour < 17;
}

export type TourTimesNeedStop = {
  runId: string;
  productionId: string;
  productionName: string;
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
  boxOfficeUrl: string | null;
  reason: string;
  nights: TourCurtainStamp[];
  /** IANA zone for the stop; times are wall-clock in this zone. */
  timeZone: string;
};

export type TourTimesDisagree = {
  runId: string;
  productionId: string;
  productionName: string;
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
  boxOfficeUrl: string | null;
  adminTimes: TourCurtainStamp[];
  scrapedTimes: TourCurtainStamp[];
  sourceUrl: string | null;
};

export type TourTimesFlag = {
  runId: string;
  productionId: string;
  productionName: string;
  venueName: string;
  city: string;
  startDate: string;
  endDate: string;
  boxOfficeUrl: string | null;
  reason: string;
  sourceUrl: string | null;
};

export type TourTimesSnapshot =
  | { available: false }
  | {
      available: true;
      needsTimes: TourTimesNeedStop[];
      robotDisagrees: TourTimesDisagree[];
      officialChanged: Array<TourTimesDisagree & { snapshotTimes: TourCurtainStamp[] }>;
      lookalikes: TourTimesFlag[];
      venueJumps: TourTimesFlag[];
      bookingUnreadable: TourTimesFlag[];
      threeCurtains: TourTimesFlag[];
      laterCount: number;
      filledToday: number;
    };

type RpcRow = {
  group: string;
  run_id: string | null;
  production_id: string | null;
  production_name: string | null;
  venue_name: string | null;
  city: string | null;
  start_date: string | null;
  end_date: string | null;
  box_office_url: string | null;
  reason: string | null;
  nights: unknown;
  admin_times: unknown;
  scraped_times: unknown;
  source_url: string | null;
  later_count: number | null;
  filled_today: number | null;
  time_zone: string | null;
};

/** London (and blank) need no label; anything else is shown on the card. */
export function formatStopTimeZoneLabel(timeZone: string | null | undefined): string | null {
  const tz = (timeZone ?? "").trim() || "Europe/London";
  if (tz === "Europe/London") return null;
  return `Times in ${tz} (local)`;
}

function supabaseUrl(): string {
  return (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).replace(/\/$/, "");
}

function serviceKey(): string {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set on the server.");
  return key;
}

async function serviceRest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const key = serviceKey();
  const response = await fetch(`${supabaseUrl()}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    let message = text;
    let code = "";
    try {
      const parsed = JSON.parse(text) as RestErrorBody;
      message = parsed.message ?? parsed.error ?? parsed.hint ?? text;
      code = parsed.code ?? "";
    } catch {
      /* keep text */
    }
    const error = new Error(message || `Request failed (${response.status})`) as Error & {
      code?: string;
    };
    error.code = code;
    throw error;
  }
  if (!text) return [] as T;
  return JSON.parse(text) as T;
}

/** Calendar days from start to end inclusive (YYYY-MM-DD). No clock conversion. */
export function eachRunDay(startDate: string, endDate: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
    return [];
  }
  if (endDate < startDate) return [];
  const days: string[] = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    days.push(cursor);
    const [y, m, d] = cursor.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    cursor = next.toISOString().slice(0, 10);
    if (days.length > 120) break;
  }
  return days;
}

export async function loadTourTimesAttention(
  weeks = 520,
): Promise<TourTimesSnapshot> {
  let rows: RpcRow[];
  try {
    const raw = await serviceRest<RpcRow[]>("rpc/admin_tour_stops_needing_attention", {
      method: "POST",
      body: JSON.stringify({ p_weeks: weeks }),
    });
    rows = Array.isArray(raw) ? raw : [];
  } catch (error) {
    if (isMissingSchema(error)) return { available: false };
    throw error;
  }

  return { available: true, ...splitAttentionRows(rows, londonCalendarDate()) };
}

/** Tab badge; null when the RPC is not on this database yet. */
export async function loadTourTimesTabCount(weeks = 520): Promise<number | null> {
  try {
    const snap = await loadTourTimesAttention(weeks);
    if (!snap.available) return null;
    return (
      snap.needsTimes.length +
      snap.robotDisagrees.length +
      snap.officialChanged.length +
      snap.lookalikes.length +
      snap.venueJumps.length +
      snap.bookingUnreadable.length +
      snap.threeCurtains.length
    );
  } catch {
    return null;
  }
}

/** Mark a stop, or one date, as checked. The daily list then leaves it out. */
export async function checkTourStop(input: {
  runId: string;
  setBy: string;
  date?: string | null;
  reason?: string;
  notes?: string;
}): Promise<void> {
  await serviceRest<unknown>("rpc/admin_check_tour_stop", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_set_by: input.setBy,
      p_date: input.date ?? null,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

export async function fetchTourStopAttachmentCounts(
  runId: string,
): Promise<unknown> {
  return serviceRest<unknown>("rpc/admin_tour_stop_attachment_counts", {
    method: "POST",
    body: JSON.stringify({ p_run_id: runId }),
  });
}

export async function removeTourStop(input: {
  runId: string;
  setBy: string;
  reason?: string;
  notes?: string;
}): Promise<Record<string, unknown>> {
  return serviceRest<Record<string, unknown>>("rpc/admin_remove_tour_stop", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_set_by: input.setBy,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

export async function restoreTourStop(input: {
  runId: string;
  setBy: string;
  reason?: string;
  notes?: string;
}): Promise<Record<string, unknown>> {
  return serviceRest<Record<string, unknown>>("rpc/admin_restore_tour_stop", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_set_by: input.setBy,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

export async function changeTourStopVenue(input: {
  runId: string;
  venueId: string;
  setBy: string;
  reason?: string;
  notes?: string;
}): Promise<Record<string, unknown>> {
  return serviceRest<Record<string, unknown>>("rpc/admin_change_tour_stop_venue", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_venue_id: input.venueId,
      p_set_by: input.setBy,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

/**
 * Lock the new dates the same way a venue correction locks the theatre.
 * The database keeps clocks already inside the new range, hides a same-theatre
 * week the new dates cover, and refuses a different theatre by name.
 */
export async function changeTourStopDates(input: {
  runId: string;
  startDate: string;
  endDate: string;
  setBy: string;
  reason?: string;
  notes?: string;
}): Promise<Record<string, unknown>> {
  return serviceRest<Record<string, unknown>>("rpc/admin_change_tour_stop_dates", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_start: input.startDate,
      p_end: input.endDate,
      p_set_by: input.setBy,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

/** Read-only. Same-theatre weeks the new dates would fold in. */
export async function previewTourStopDates(input: {
  runId: string;
  startDate: string;
  endDate: string;
}): Promise<unknown> {
  return serviceRest<unknown>("rpc/admin_preview_tour_stop_dates", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_start: input.startDate,
      p_end: input.endDate,
    }),
  });
}

/** Dates only. The database does not invent curtain times. */
export async function addTourStop(input: {
  productionId: string;
  venueId: string;
  startDate: string;
  endDate: string;
  setBy: string;
  reason?: string;
  notes?: string;
}): Promise<Record<string, unknown>> {
  return serviceRest<Record<string, unknown>>("rpc/admin_add_tour_stop", {
    method: "POST",
    body: JSON.stringify({
      p_production_id: input.productionId,
      p_venue_id: input.venueId,
      p_start: input.startDate,
      p_end: input.endDate,
      p_set_by: input.setBy,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

export async function setTourStopTimes(input: {
  runId: string;
  datesTimes: TourCurtainStamp[];
  setBy: string;
  reason?: string;
  notes?: string;
}): Promise<void> {
  await serviceRest<unknown>("rpc/admin_set_tour_stop_times", {
    method: "POST",
    body: JSON.stringify({
      p_run_id: input.runId,
      p_dates_times: input.datesTimes,
      p_new_start: null,
      p_new_end: null,
      p_set_by: input.setBy,
      p_reason: input.reason ?? "other",
      p_notes: input.notes || null,
    }),
  });
}

export function tourTimesActionError(error: unknown): string {
  return plainAdminError(error);
}
