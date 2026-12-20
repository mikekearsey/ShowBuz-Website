/**
 * Admin schedule pending draft (R2+R3 Stage 2).
 *
 * Switch is read only from admin_schedule_draft_get.schedule_change_admin_draft.
 * Any error (missing RPC on prod, network, permissions) → treat as OFF.
 */

import { formatCurtainRemoveWhen, formatLondonTime, londonWallTimeToIso } from "./london";
import { isMissingSchema } from "./schema";
import type { TourCurtainStamp } from "./tour-times";

type RestErrorBody = {
  message?: string;
  error?: string;
  code?: string;
  hint?: string;
  details?: string | null;
};

export type ScheduleDraftOp =
  | "add"
  | "remove"
  | "restore"
  | "edit_time"
  | "edit_details";

export type ScheduleDraftItem = {
  id: string;
  op: ScheduleDraftOp;
  catalog_performance_id: string | null;
  client_key: string | null;
  starts_at: string | null;
  ends_at: string | null;
  venue_override: string | null;
  venue_name: string | null;
  /** G1: town typed on a pending Add (null = none typed). */
  venue_city: string | null;
  /** G1: address typed on a pending Add (null = none typed). */
  venue_address: string | null;
  notes: string | null;
  original_starts_at: string | null;
  source_before: string | null;
  snapshot_starts_at: string | null;
  snapshot_ends_at: string | null;
  snapshot_venue_name: string | null;
  snapshot_source: string | null;
  live_starts_at: string | null;
  live_venue_name: string | null;
  live_source: string | null;
  is_stale: boolean;
  booked_dep_count: number;
  linked_performance_count: number;
};

export type ScheduleDraftCurtain = {
  item_id?: string;
  catalog_performance_id?: string | null;
  starts_at?: string | null;
  new_starts_at?: string | null;
  venue_name?: string | null;
  booked_dep_count?: number;
  reason?: string | null;
};

/**
 * G2: a Tour Times stop waiting for Save. The stop itself is untouched until
 * then (not marked done, dates not moved).
 * F5: refreshed=true (venue_run_id null) when a tour website check deleted
 * the run — Discard and type again, or Save may rebind if nothing changed.
 */
export type ScheduleDraftPendingStop = {
  venue_run_id: string | null;
  venue_name: string | null;
  city: string | null;
  new_start_date: string | null;
  new_end_date: string | null;
  /** True when the tour refresh cleared venue_run_id (ON DELETE SET NULL). */
  refreshed?: boolean;
};

export type ScheduleDraftOff = { flagOn: false };

/** Scrape / gospel find waiting for Accept (R7b). Not an unsaved change yet. */
export type ScheduleSuggestionKind =
  | "scrape_add"
  | "scrape_move"
  | "gospel_absent";

export type ScheduleDraftSuggestion = {
  id: string;
  op: ScheduleDraftOp;
  suggestion_kind: ScheduleSuggestionKind;
  catalog_performance_id: string | null;
  client_key: string | null;
  starts_at: string | null;
  ends_at: string | null;
  venue_override: string | null;
  venue_name: string | null;
  original_starts_at: string | null;
  snapshot_starts_at: string | null;
  snapshot_venue_name: string | null;
  /** Human waiting item that covers the same curtain, if any. */
  conflicts_with_item_id: string | null;
};

export type ScheduleDraftOn = {
  flagOn: true;
  catalog_production_id: string;
  draft_id: string | null;
  /** Curtain changes only. Tour Times stops are in pending_stops. */
  unsaved_count: number;
  booked_dep_count: number;
  stale_count: number;
  items: ScheduleDraftItem[];
  booked_curtains: ScheduleDraftCurtain[];
  quiet_remove_refused: ScheduleDraftCurtain[];
  suggestions: ScheduleDraftSuggestion[];
  /** Empty on a database without the G2 migration. */
  pending_stops: ScheduleDraftPendingStop[];
  /**
   * Remove / venue change / restore waiting for Save.
   * Empty when the database reply has no stop_actions key yet.
   */
  stop_actions: ScheduleDraftStopAction[];
};

export type ScheduleDraftStopAction = {
  venue_run_id: string;
  action: string;
  venue_name: string | null;
  city: string | null;
  target_venue_name: string | null;
  target_city: string | null;
  start_date: string | null;
  end_date: string | null;
};

export type ScheduleDraft = ScheduleDraftOff | ScheduleDraftOn;

export type SaveScheduleDraftResult = {
  draft_id: string | null;
  catalog_production_id: string;
  p_send: boolean;
  applied_count: number;
  added: number;
  restored: number;
  removed: number;
  moved: number;
  edited: number;
  diary_rows_added: number;
  diary_rows_moved: number;
  diary_rows_edited: number;
  /** R4: chair-diary curtains deleted on this Save (0 on an older database). */
  diary_removed: number;
  booked_dep_count: number;
  shows_changed: number;
  draft_cleared: boolean;
  suggestions_left: number;
  /** G2: Tour Times stops marked done by this Save (0 on an older database). */
  stops_applied: number;
  /**
   * R4: Fixer-owned diary performance ids still waiting for Fixer Publish
   * (taken from the RPC's objects; empty when missing/null/non-array).
   */
  needs_fixer_publish: string[];
};

/** Typed PostgREST / Postgres error from draft RPCs. */
export class AdminScheduleDraftError extends Error {
  code: string;
  details: string | null;
  constructor(message: string, code = "", details: string | null = null) {
    super(message);
    this.name = "AdminScheduleDraftError";
    this.code = code;
    this.details = details;
  }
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

function restHeaders(): HeadersInit {
  const key = serviceKey();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
}

async function rpc<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const response = await fetch(`${supabaseUrl()}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: restHeaders(),
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const text = await response.text();
  if (!response.ok) {
    let message = text;
    let code = "";
    let details: string | null = null;
    try {
      const parsed = JSON.parse(text) as RestErrorBody;
      message = parsed.message ?? parsed.error ?? parsed.hint ?? text;
      code = parsed.code ?? "";
      details =
        typeof parsed.details === "string" && parsed.details.trim()
          ? parsed.details
          : null;
    } catch {
      /* keep text */
    }
    throw new AdminScheduleDraftError(
      message || `Request failed (${response.status})`,
      code,
      details,
    );
  }
  if (!text) {
    throw new AdminScheduleDraftError(`${name} returned an empty response.`);
  }
  return JSON.parse(text) as T;
}

function asItems(value: unknown): ScheduleDraftItem[] {
  if (!Array.isArray(value)) return [];
  const out: ScheduleDraftItem[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const op = String(row.op ?? "").toLowerCase();
    if (
      op !== "add" &&
      op !== "remove" &&
      op !== "restore" &&
      op !== "edit_time" &&
      op !== "edit_details"
    ) {
      continue;
    }
    out.push({
      id: String(row.id ?? ""),
      op,
      catalog_performance_id:
        typeof row.catalog_performance_id === "string"
          ? row.catalog_performance_id
          : null,
      client_key: typeof row.client_key === "string" ? row.client_key : null,
      starts_at: typeof row.starts_at === "string" ? row.starts_at : null,
      ends_at: typeof row.ends_at === "string" ? row.ends_at : null,
      venue_override:
        typeof row.venue_override === "string" ? row.venue_override : null,
      venue_name: typeof row.venue_name === "string" ? row.venue_name : null,
      venue_city: typeof row.venue_city === "string" ? row.venue_city : null,
      venue_address:
        typeof row.venue_address === "string" ? row.venue_address : null,
      notes: typeof row.notes === "string" ? row.notes : null,
      original_starts_at:
        typeof row.original_starts_at === "string"
          ? row.original_starts_at
          : null,
      source_before:
        typeof row.source_before === "string" ? row.source_before : null,
      snapshot_starts_at:
        typeof row.snapshot_starts_at === "string"
          ? row.snapshot_starts_at
          : null,
      snapshot_ends_at:
        typeof row.snapshot_ends_at === "string" ? row.snapshot_ends_at : null,
      snapshot_venue_name:
        typeof row.snapshot_venue_name === "string"
          ? row.snapshot_venue_name
          : null,
      snapshot_source:
        typeof row.snapshot_source === "string" ? row.snapshot_source : null,
      live_starts_at:
        typeof row.live_starts_at === "string" ? row.live_starts_at : null,
      live_venue_name:
        typeof row.live_venue_name === "string" ? row.live_venue_name : null,
      live_source: typeof row.live_source === "string" ? row.live_source : null,
      is_stale: Boolean(row.is_stale),
      booked_dep_count: Number(row.booked_dep_count) || 0,
      linked_performance_count: Number(row.linked_performance_count) || 0,
    });
  }
  return out;
}

function asCurtains(value: unknown): ScheduleDraftCurtain[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (row): row is ScheduleDraftCurtain =>
      Boolean(row) && typeof row === "object",
  ) as ScheduleDraftCurtain[];
}

function asStopActions(value: unknown): ScheduleDraftStopAction[] {
  if (!Array.isArray(value)) return [];
  const out: ScheduleDraftStopAction[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const runId = typeof row.venue_run_id === "string" ? row.venue_run_id : "";
    const action = typeof row.action === "string" ? row.action : "";
    if (!runId || !action) continue;
    out.push({
      venue_run_id: runId,
      action,
      venue_name: typeof row.venue_name === "string" ? row.venue_name : null,
      city: typeof row.city === "string" ? row.city : null,
      target_venue_name:
        typeof row.target_venue_name === "string" ? row.target_venue_name : null,
      target_city: typeof row.target_city === "string" ? row.target_city : null,
      start_date: typeof row.start_date === "string" ? row.start_date : null,
      end_date: typeof row.end_date === "string" ? row.end_date : null,
    });
  }
  return out;
}

function asPendingStops(value: unknown): ScheduleDraftPendingStop[] {
  if (!Array.isArray(value)) return [];
  const out: ScheduleDraftPendingStop[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const venueName =
      typeof row.venue_name === "string" ? row.venue_name : null;
    const runId =
      typeof row.venue_run_id === "string" && row.venue_run_id
        ? row.venue_run_id
        : null;
    const refreshed = row.refreshed === true || runId === null;
    // F5: orphan stops have no venue_run_id but still show in the panel.
    if (!runId && !venueName && !refreshed) continue;
    out.push({
      venue_run_id: runId,
      venue_name: venueName,
      city: typeof row.city === "string" ? row.city : null,
      new_start_date:
        typeof row.new_start_date === "string" ? row.new_start_date : null,
      new_end_date:
        typeof row.new_end_date === "string" ? row.new_end_date : null,
      refreshed,
    });
  }
  return out;
}

function asSuggestionKind(value: unknown): ScheduleSuggestionKind | null {
  const kind = String(value ?? "").toLowerCase();
  if (
    kind === "scrape_add" ||
    kind === "scrape_move" ||
    kind === "gospel_absent"
  ) {
    return kind;
  }
  return null;
}

function asSuggestions(
  value: unknown,
  humanItems: ScheduleDraftItem[],
): ScheduleDraftSuggestion[] {
  if (!Array.isArray(value)) return [];
  const byPerf = new Map<string, string>();
  const byClientKey = new Map<string, string>();
  for (const item of humanItems) {
    if (item.catalog_performance_id) {
      byPerf.set(item.catalog_performance_id, item.id);
    }
    if (item.client_key) {
      byClientKey.set(item.client_key, item.id);
    }
  }
  const out: ScheduleDraftSuggestion[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== "object") continue;
    const row = raw as Record<string, unknown>;
    const kind = asSuggestionKind(row.suggestion_kind);
    if (!kind) continue;
    const id = typeof row.id === "string" ? row.id : "";
    if (!id) continue;
    const op = String(row.op ?? "").toLowerCase();
    if (
      op !== "add" &&
      op !== "remove" &&
      op !== "restore" &&
      op !== "edit_time" &&
      op !== "edit_details"
    ) {
      continue;
    }
    const catalogPerformanceId =
      typeof row.catalog_performance_id === "string"
        ? row.catalog_performance_id
        : null;
    const clientKey =
      typeof row.client_key === "string" ? row.client_key : null;
    const conflictId =
      (catalogPerformanceId && byPerf.get(catalogPerformanceId)) ||
      (clientKey && !catalogPerformanceId
        ? byClientKey.get(clientKey)
        : undefined) ||
      null;
    const venueName =
      typeof row.venue_override === "string" && row.venue_override.trim()
        ? row.venue_override
        : typeof row.venue_name === "string"
          ? row.venue_name
          : typeof row.snapshot_venue_name === "string"
            ? row.snapshot_venue_name
            : null;
    out.push({
      id,
      op,
      suggestion_kind: kind,
      catalog_performance_id: catalogPerformanceId,
      client_key: clientKey,
      starts_at: typeof row.starts_at === "string" ? row.starts_at : null,
      ends_at: typeof row.ends_at === "string" ? row.ends_at : null,
      venue_override:
        typeof row.venue_override === "string" ? row.venue_override : null,
      venue_name: venueName,
      original_starts_at:
        typeof row.original_starts_at === "string"
          ? row.original_starts_at
          : null,
      snapshot_starts_at:
        typeof row.snapshot_starts_at === "string"
          ? row.snapshot_starts_at
          : null,
      snapshot_venue_name:
        typeof row.snapshot_venue_name === "string"
          ? row.snapshot_venue_name
          : null,
      conflicts_with_item_id: conflictId,
    });
  }
  return out;
}

/** Curtain changes plus Tour Times stops waiting for Save. */
export function draftWaitingCount(draft: ScheduleDraftOn): number {
  return draft.unsaved_count + draft.pending_stops.length + draft.stop_actions.length;
}

/**
 * T2: pending Tour Times adds for one stop (`client_key` tour:{runId}:{date}T{time}).
 * Live catalogue rows are untouched until Save — these are the clocks waiting in
 * the draft. Re-saving the stop nets against them (no double-count).
 */
export function tourDraftWaitingStamps(
  items: ScheduleDraftItem[],
  runId: string,
): Array<{ date: string; time: string }> {
  const prefix = `tour:${runId}:`;
  const out: Array<{ date: string; time: string }> = [];
  for (const item of items) {
    if (item.op !== "add" || !item.client_key?.startsWith(prefix)) continue;
    const wall = item.client_key.slice(prefix.length);
    const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(wall);
    if (!match) continue;
    out.push({ date: match[1], time: match[2] });
  }
  out.sort((a, b) =>
    a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
  );
  return out;
}

/** Window + nights for Tour Times boxes when a stop is waiting for Save. */
export type TourDraftEffectiveBoxes = {
  startDate: string;
  endDate: string;
  nights: TourCurtainStamp[];
};

function tourWallStamp(
  iso: string,
  timeZone: string,
): TourCurtainStamp | null {
  try {
    const wall = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    const parts = new Map(
      wall.formatToParts(new Date(iso)).map((part) => [part.type, part.value]),
    );
    const year = parts.get("year");
    const month = parts.get("month");
    const day = parts.get("day");
    const hour = parts.get("hour");
    const minute = parts.get("minute");
    if (!year || !month || !day || !hour || !minute) return null;
    return { date: `${year}-${month}-${day}`, time: `${hour}:${minute}` };
  } catch {
    return null;
  }
}

function tourStampKey(stamp: TourCurtainStamp): string {
  return `${stamp.date}T${stamp.time}`;
}

function sameVenueName(a: string | null | undefined, b: string): boolean {
  return (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * F1: draft-effective Tour Times boxes for a stop that is waiting for Save.
 * Window = pending stop dates when set, else the live run. Clocks start from
 * live nights, then apply pending remove / edit_time / restore, then pending
 * adds (tour:{runId}: keys plus same-venue adds in the SQL scan window).
 * Switch OFF / stop not waiting: callers skip this and keep live boxes.
 */
export function tourDraftEffectiveBoxes(input: {
  runId: string;
  venueName: string;
  startDate: string;
  endDate: string;
  nights: TourCurtainStamp[];
  timeZone: string;
  items: ScheduleDraftItem[];
  pendingStop: ScheduleDraftPendingStop | null | undefined;
}): TourDraftEffectiveBoxes {
  const winStart =
    input.pendingStop?.new_start_date?.trim() || input.startDate;
  const winEnd = input.pendingStop?.new_end_date?.trim() || input.endDate;
  const timeZone = input.timeZone.trim() || "Europe/London";
  const venue = input.venueName;
  const prefix = `tour:${input.runId}:`;
  // Same span the Tour Times draft RPC uses when matching pending adds.
  const scanStart = input.startDate < winStart ? input.startDate : winStart;
  const scanEnd = input.endDate > winEnd ? input.endDate : winEnd;

  const byKey = new Map<string, TourCurtainStamp>();
  for (const night of input.nights) {
    byKey.set(tourStampKey(night), night);
  }

  for (const item of input.items) {
    if (
      item.op !== "remove" &&
      item.op !== "edit_time" &&
      item.op !== "restore"
    ) {
      continue;
    }
    const itemVenue = item.live_venue_name ?? item.venue_name;
    if (itemVenue && !sameVenueName(itemVenue, venue)) continue;
    const liveIso = item.live_starts_at;
    if (!liveIso) continue;
    const live = tourWallStamp(liveIso, timeZone);
    if (!live) continue;
    const liveKey = tourStampKey(live);
    if (item.op === "remove") {
      byKey.delete(liveKey);
      continue;
    }
    if (item.op === "restore") {
      // Restore keeps the live clock (suppressed rows may be missing from nights).
      byKey.set(liveKey, live);
      continue;
    }
    // edit_time: drop the live clock, show the pending new clock.
    byKey.delete(liveKey);
    if (item.starts_at) {
      const moved = tourWallStamp(item.starts_at, timeZone);
      if (moved) byKey.set(tourStampKey(moved), moved);
    }
  }

  for (const item of input.items) {
    if (item.op !== "add" || !item.client_key) continue;
    const tourKey = item.client_key.startsWith(prefix);
    let stamp: TourCurtainStamp | null = null;
    if (tourKey) {
      const wall = item.client_key.slice(prefix.length);
      const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(wall);
      if (match) stamp = { date: match[1], time: match[2] };
    } else if (
      sameVenueName(item.venue_override, venue) &&
      item.starts_at
    ) {
      // Mirror SQL step b: same-venue pending add inside the old ∪ new window.
      const wall = tourWallStamp(item.starts_at, timeZone);
      if (
        wall &&
        wall.date >= scanStart &&
        wall.date <= scanEnd
      ) {
        stamp = wall;
      }
    }
    if (!stamp) continue;
    byKey.set(tourStampKey(stamp), stamp);
  }

  const nights = [...byKey.values()].sort((a, b) =>
    a.date === b.date
      ? a.time.localeCompare(b.time)
      : a.date.localeCompare(b.date),
  );
  return { startDate: winStart, endDate: winEnd, nights };
}

export function formatPendingStopLine(stop: ScheduleDraftPendingStop): string {
  const venue = (stop.venue_name ?? "").trim() || "Tour stop";
  const city = (stop.city ?? "").trim();
  return city && !venue.toLowerCase().includes(city.toLowerCase())
    ? `${venue}, ${city}`
    : venue;
}

function parseScheduleDraftGet(
  catalogProductionId: string,
  raw: Record<string, unknown> | null | undefined,
): ScheduleDraft {
  if (!raw?.schedule_change_admin_draft) {
    return { flagOn: false };
  }
  const items = asItems(raw.items);
  return {
    flagOn: true,
    catalog_production_id: catalogProductionId,
    draft_id: typeof raw.draft_id === "string" ? raw.draft_id : null,
    unsaved_count: Number(raw.unsaved_count) || 0,
    booked_dep_count: Number(raw.booked_dep_count) || 0,
    stale_count: Number(raw.stale_count) || 0,
    items,
    booked_curtains: asCurtains(raw.booked_curtains),
    quiet_remove_refused: asCurtains(raw.quiet_remove_refused),
    suggestions: asSuggestions(raw.suggestions, items),
    pending_stops: asPendingStops(raw.pending_stops),
    stop_actions: asStopActions(raw.stop_actions),
  };
}

/**
 * True only when admin_schedule_draft_get itself is not there (prod today:
 * PostgREST PGRST202 / "could not find the function"). A missing table or
 * column *inside* the function (42P01 / 42703 — a half-pasted migration) is
 * NOT this: the switch can't be read, so writes must stop rather than go live.
 */
function isMissingDraftRpc(error: unknown): boolean {
  const code =
    error instanceof AdminScheduleDraftError ? error.code.toLowerCase() : "";
  if (code === "pgrst202") return true;
  const message = (
    error instanceof Error ? error.message : String(error ?? "")
  ).toLowerCase();
  return message.includes("could not find the function");
}

/**
 * Read the pending draft. Any failure → { flagOn: false } (safe for display).
 */
export async function getScheduleDraft(
  catalogProductionId: string,
): Promise<ScheduleDraft> {
  if (!catalogProductionId) return { flagOn: false };
  try {
    const raw = await rpc<Record<string, unknown>>("admin_schedule_draft_get", {
      p_catalog_production_id: catalogProductionId,
    });
    return parseScheduleDraftGet(catalogProductionId, raw);
  } catch {
    return { flagOn: false };
  }
}

export type ScheduleDraftWriteCheck = ScheduleDraft | { unknown: true };

/**
 * Write-side draft check. Missing RPC → OFF (prod today). Any other failure
 * → { unknown: true } so Add / Remove / Restore do not fall through to the
 * live catalogue path.
 *
 * Missing = PGRST202 or "could not find the function" only (isMissingDraftRpc).
 * Narrower than isMissingSchema on purpose: 42P01 / 42703 from inside the RPC
 * mean a half-applied migration, not "switch OFF".
 */
export async function getScheduleDraftForWrite(
  catalogProductionId: string,
): Promise<ScheduleDraftWriteCheck> {
  if (!catalogProductionId) return { flagOn: false };
  try {
    const raw = await rpc<Record<string, unknown>>("admin_schedule_draft_get", {
      p_catalog_production_id: catalogProductionId,
    });
    return parseScheduleDraftGet(catalogProductionId, raw);
  } catch (error) {
    if (isMissingDraftRpc(error)) return { flagOn: false };
    return { unknown: true };
  }
}

export async function upsertScheduleDraftItem(input: {
  catalogProductionId: string;
  op: ScheduleDraftOp;
  catalogPerformanceId?: string | null;
  clientKey?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  venueOverride?: string | null;
  notes?: string | null;
  setBy: string;
  /** G1: town typed on an Add. Kept on the draft and used at Save. */
  venueCity?: string | null;
  /** G1: address typed on an Add. Kept on the draft and used at Save. */
  venueAddress?: string | null;
}): Promise<Record<string, unknown>> {
  const body: Record<string, unknown> = {
    p_catalog_production_id: input.catalogProductionId,
    p_op: input.op,
    p_catalog_performance_id: input.catalogPerformanceId ?? null,
    p_client_key: input.clientKey ?? null,
    p_starts_at: input.startsAt ?? null,
    p_ends_at: input.endsAt ?? null,
    p_venue_override: input.venueOverride ?? null,
    p_notes: input.notes ?? null,
    p_set_by: input.setBy,
  };
  // Sent only when typed, so Remove / Restore / Edit (and an Add with no town
  // or address) keep working on a database without the G1 migration.
  const city = input.venueCity?.trim();
  const address = input.venueAddress?.trim();
  if (city) body.p_venue_city = city;
  if (address) body.p_venue_address = address;
  return rpc<Record<string, unknown>>("admin_schedule_draft_upsert_item", body);
}

export async function discardScheduleDraft(
  catalogProductionId: string,
): Promise<Record<string, unknown>> {
  return rpc<Record<string, unknown>>("admin_schedule_draft_discard", {
    p_catalog_production_id: catalogProductionId,
  });
}

export async function acceptScheduleSuggestion(input: {
  itemId: string;
  setBy: string;
}): Promise<Record<string, unknown>> {
  return rpc<Record<string, unknown>>("admin_accept_schedule_suggestion", {
    p_item_id: input.itemId,
    p_set_by: input.setBy,
  });
}

/**
 * R7b-2: "Use the website's version" — delete the conflicting human waiting
 * change and promote the find in one database step.
 */
export async function acceptScheduleSuggestionReplacing(input: {
  itemId: string;
  setBy: string;
}): Promise<Record<string, unknown>> {
  return rpc<Record<string, unknown>>(
    "admin_accept_schedule_suggestion_replacing",
    {
      p_item_id: input.itemId,
      p_set_by: input.setBy,
    },
  );
}

export async function rejectScheduleSuggestion(input: {
  itemId: string;
  setBy: string;
}): Promise<Record<string, unknown>> {
  return rpc<Record<string, unknown>>("admin_reject_schedule_suggestion", {
    p_item_id: input.itemId,
    p_set_by: input.setBy,
  });
}

export async function saveScheduleDraft(input: {
  catalogProductionId: string;
  message: string | null;
  setBy: string;
  send: boolean;
  reason?: string;
  notes?: string;
}): Promise<SaveScheduleDraftResult> {
  const raw = await rpc<Record<string, unknown>>("admin_save_schedule_draft", {
    p_catalog_production_id: input.catalogProductionId,
    p_message: input.message,
    p_set_by: input.setBy,
    p_send: input.send,
    p_reason: input.reason ?? "other",
    p_notes: input.notes || null,
  });
  // R4 returns objects ({ show_id, performance_id, … }); keep the ids.
  const needsFixerPublish = Array.isArray(raw.needs_fixer_publish)
    ? raw.needs_fixer_publish
        .map((e: unknown) =>
          typeof e === "string"
            ? e
            : e && typeof e === "object"
              ? (e as { performance_id?: unknown }).performance_id
              : null,
        )
        .filter((id): id is string => typeof id === "string" && id.length > 0)
    : [];
  return {
    draft_id: typeof raw.draft_id === "string" ? raw.draft_id : null,
    catalog_production_id: String(raw.catalog_production_id ?? input.catalogProductionId),
    p_send: Boolean(raw.p_send),
    applied_count: Number(raw.applied_count) || 0,
    added: Number(raw.added) || 0,
    restored: Number(raw.restored) || 0,
    removed: Number(raw.removed) || 0,
    moved: Number(raw.moved) || 0,
    edited: Number(raw.edited) || 0,
    diary_rows_added: Number(raw.diary_rows_added) || 0,
    diary_rows_moved: Number(raw.diary_rows_moved) || 0,
    diary_rows_edited: Number(raw.diary_rows_edited) || 0,
    diary_removed: Number(raw.diary_removed) || 0,
    booked_dep_count: Number(raw.booked_dep_count) || 0,
    shows_changed: Number(raw.shows_changed) || 0,
    draft_cleared: Boolean(raw.draft_cleared),
    suggestions_left: Number(raw.suggestions_left) || 0,
    stops_applied: Number(raw.stops_applied) || 0,
    needs_fixer_publish: needsFixerPublish,
  };
}

/** Build starts_at for a pending Add from the Add form's date + time. */
export function draftAddStartsAt(date: string, time: string): string {
  return londonWallTimeToIso(date, time);
}

export function formatDraftCurtainLine(
  curtain: Pick<ScheduleDraftCurtain, "starts_at" | "venue_name">,
): string {
  const when = curtain.starts_at
    ? `${formatCurtainRemoveWhen(curtain.starts_at).date} ${formatLondonTime(curtain.starts_at)}`
    : "Unknown curtain";
  const venue = (curtain.venue_name ?? "").trim();
  return venue ? `${when} — ${venue}` : when;
}

/** Sort key for a waiting curtain line (London wall clock when known). */
function draftItemSortAt(item: ScheduleDraftItem): string {
  return (
    item.starts_at ??
    item.original_starts_at ??
    item.live_starts_at ??
    item.snapshot_starts_at ??
    ""
  );
}

function draftItemVenueName(item: ScheduleDraftItem): string | null {
  const name =
    item.venue_override ??
    item.venue_name ??
    item.live_venue_name ??
    item.snapshot_venue_name;
  const trimmed = (name ?? "").trim();
  return trimmed || null;
}

/**
 * I5: one plain line per waiting curtain change for the draft panel.
 * Pending Tour Times stops stay on the existing "Includes Tour Times…" note.
 */
export function formatDraftWaitingChangeLine(item: ScheduleDraftItem): string {
  const venue = draftItemVenueName(item);
  switch (item.op) {
    case "add":
      return `Add · ${formatDraftCurtainLine({ starts_at: item.starts_at, venue_name: venue })}`;
    case "remove":
      return `Remove · ${formatDraftCurtainLine({
        starts_at:
          item.starts_at ??
          item.live_starts_at ??
          item.snapshot_starts_at ??
          item.original_starts_at,
        venue_name: venue,
      })}`;
    case "restore":
      return `Restore · ${formatDraftCurtainLine({
        starts_at:
          item.starts_at ??
          item.live_starts_at ??
          item.snapshot_starts_at ??
          item.original_starts_at,
        venue_name: venue,
      })}`;
    case "edit_time": {
      const oldAt =
        item.original_starts_at ??
        item.snapshot_starts_at ??
        item.live_starts_at;
      const newAt = item.starts_at;
      const oldLine = formatDraftCurtainLine({
        starts_at: oldAt,
        venue_name: venue,
      });
      if (newAt && oldAt && newAt !== oldAt) {
        const newWhen = `${formatCurtainRemoveWhen(newAt).date} ${formatLondonTime(newAt)}`;
        return `Move · ${oldLine} → ${newWhen}`;
      }
      return `Edit time · ${formatDraftCurtainLine({ starts_at: newAt ?? oldAt, venue_name: venue })}`;
    }
    case "edit_details":
      return `Edit · ${formatDraftCurtainLine({
        starts_at:
          item.starts_at ??
          item.live_starts_at ??
          item.snapshot_starts_at ??
          item.original_starts_at,
        venue_name: venue,
      })}`;
    default:
      return formatDraftCurtainLine({
        starts_at: item.starts_at,
        venue_name: venue,
      });
  }
}

/** Sorted curtain waiting lines for the panel (stops excluded). Cap = first N. */
export function draftWaitingCurtainLines(
  items: ScheduleDraftItem[],
  cap = 10,
): { lines: string[]; more: number } {
  const sorted = [...items].sort((a, b) =>
    draftItemSortAt(a).localeCompare(draftItemSortAt(b)),
  );
  const lines = sorted.slice(0, cap).map(formatDraftWaitingChangeLine);
  return { lines, more: Math.max(0, sorted.length - lines.length) };
}

export function formatQuietRemoveBlock(
  curtains: ScheduleDraftCurtain[],
): string {
  const lines = curtains.map((c) => `• ${formatDraftCurtainLine(c)}`);
  return [
    "These curtains have a booked dep. Use Save changes and send so they are told.",
    ...lines,
  ].join("\n");
}

export function parseDraftErrorCurtains(
  details: string | null | undefined,
): ScheduleDraftCurtain[] {
  if (!details) return [];
  try {
    const parsed = JSON.parse(details) as unknown;
    if (Array.isArray(parsed)) return asCurtains(parsed);
    return [];
  } catch {
    return [];
  }
}

/**
 * Map admin_save_schedule_draft refusals to a plain banner + optional curtain list.
 * Nothing is half-applied on these errors (one transaction).
 */
export function mapSaveDraftError(error: unknown): {
  error: string;
  detail?: string;
  curtains?: ScheduleDraftCurtain[];
} {
  const message =
    error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();
  const details =
    error instanceof AdminScheduleDraftError ? error.details : null;
  const curtains = parseDraftErrorCurtains(details);

  if (
    isMissingSchema(error) ||
    lower.includes("could not find the function") ||
    (lower.includes("admin_save_schedule_draft") && lower.includes("does not exist"))
  ) {
    return {
      error: "save_missing",
      detail: "Save isn't switched on for this database yet — nothing was changed.",
    };
  }

  if (lower.includes("quiet_remove_has_booked_dep")) {
    return {
      error: "quiet_remove",
      detail: formatQuietRemoveBlock(
        curtains.length > 0 ? curtains : [],
      ),
      curtains,
    };
  }

  if (lower.includes("draft_stale")) {
    const reasons = new Set(
      curtains.map((c) => String(c.reason ?? "").toLowerCase()),
    );
    if (reasons.has("curtain_already_live") && !reasons.has("changed_since_edit")) {
      return {
        error: "draft_stale_live",
        detail: "A curtain already exists at that time. Nothing was changed.",
        curtains,
      };
    }
    return {
      error: "draft_stale",
      detail:
        "Some curtains changed since you edited them. Nothing was changed — check and try again.",
      curtains,
    };
  }

  // R4 codes first (full strings — avoid a short "remove_has" match).
  if (lower.includes("remove_has_attachments")) {
    return {
      error: "remove_attached",
      detail:
        "This curtain has bookings or history in a player's diary, so it can't be removed here. Nothing was changed. Restore it in the draft, or ask the chair to sort it out first.",
      curtains,
    };
  }

  if (lower.includes("remove_check_failed")) {
    return {
      error: "remove_check_failed",
      detail:
        "Couldn't check whether this curtain is safe to remove. Nothing was changed. Try again, or contact support if it keeps happening.",
      curtains,
    };
  }

  // Fallback for older databases that still raise the pre-R4 code.
  if (lower.includes("remove_has_linked_diary")) {
    return {
      error: "remove_diary",
      detail:
        "This curtain is in a player's diary. Removing it isn't possible yet. Nothing was changed.",
      curtains,
    };
  }

  if (lower.includes("curtain_clash")) {
    return {
      error: "curtain_clash",
      detail: "Two curtains would end up at the same time. Nothing was changed.",
      curtains,
    };
  }

  if (lower.includes("no_draft")) {
    return { error: "no_draft", detail: "Nothing to save." };
  }

  if (lower.includes("admin only") || lower.includes("bad p_set_by")) {
    return {
      error: "save_fail",
      detail: "Save failed. Nothing was changed.",
    };
  }

  return {
    error: "save_fail",
    detail: "Save failed. Nothing was changed.",
  };
}

/**
 * Map Accept / Reject suggestion refusals to plain admin wording.
 * Never surface raw table names or Postgres codes.
 */
export function mapSuggestionActionError(error: unknown): {
  error: string;
  detail: string;
  conflicts?: boolean;
} {
  const message =
    error instanceof Error ? error.message : String(error ?? "");
  const lower = message.toLowerCase();

  if (lower.includes("suggestion_conflicts_with_edit")) {
    return {
      error: "suggestion_conflicts_with_edit",
      detail: "You already have a waiting change for this curtain.",
      conflicts: true,
    };
  }

  if (lower.includes("suggestion_replace_blocked_by_stop")) {
    return {
      error: "suggestion_replace_blocked_by_stop",
      detail:
        "This curtain is part of a Tour Times change you haven't saved. Save or Discard that first, then try again.",
    };
  }

  if (
    isMissingSchema(error) ||
    lower.includes("could not find the function") ||
    ((lower.includes("admin_accept_schedule_suggestion") ||
      lower.includes("admin_reject_schedule_suggestion") ||
      lower.includes("admin_accept_schedule_suggestion_replacing")) &&
      (lower.includes("does not exist") || lower.includes("could not find")))
  ) {
    return {
      error: "suggestion_rpc_missing",
      detail:
        "Accept / Reject isn't switched on for this database yet — nothing was changed.",
    };
  }

  if (lower.includes("not a suggestion")) {
    return {
      error: "not_suggestion",
      detail: "That row is no longer a website find. Refresh the page.",
    };
  }

  if (lower.includes("suggestion item not found") || lower.includes("not found")) {
    return {
      error: "suggestion_gone",
      detail: "That find is no longer on the list. Nothing was changed.",
    };
  }

  if (lower.includes("admin only") || lower.includes("bad p_set_by")) {
    return {
      error: "suggestion_fail",
      detail: "Couldn't update that find. Nothing was changed.",
    };
  }

  return {
    error: "suggestion_fail",
    detail: "Couldn't update that find. Nothing was changed.",
  };
}

/** Plain label for a scrape / gospel suggestion kind. */
export function formatSuggestionKindLabel(
  kind: ScheduleSuggestionKind,
  suggestion: Pick<
    ScheduleDraftSuggestion,
    "starts_at" | "original_starts_at" | "snapshot_starts_at" | "venue_name" | "snapshot_venue_name"
  >,
): string {
  switch (kind) {
    case "scrape_add":
      return "New curtain found";
    case "scrape_move": {
      const oldAt =
        suggestion.original_starts_at ?? suggestion.snapshot_starts_at;
      const newAt = suggestion.starts_at;
      const oldVenue = (suggestion.snapshot_venue_name ?? "").trim();
      const newVenue = (suggestion.venue_name ?? "").trim();
      const oldWhen = oldAt
        ? `${formatCurtainRemoveWhen(oldAt).date} ${formatLondonTime(oldAt)}`
        : "previous time";
      const newWhen = newAt
        ? `${formatCurtainRemoveWhen(newAt).date} ${formatLondonTime(newAt)}`
        : "new time";
      const oldBit = oldVenue ? `${oldWhen} (${oldVenue})` : oldWhen;
      const newBit = newVenue ? `${newWhen} (${newVenue})` : newWhen;
      return `Time/venue changed on website: ${oldBit} → ${newBit}`;
    }
    case "gospel_absent":
      return "No longer on the official listing";
    default:
      return "Found on theatre website";
  }
}

export function formatSuggestionCurtainLine(
  suggestion: ScheduleDraftSuggestion,
): string {
  const whenAt =
    suggestion.starts_at ??
    suggestion.original_starts_at ??
    suggestion.snapshot_starts_at;
  return formatDraftCurtainLine({
    starts_at: whenAt,
    venue_name: suggestion.venue_name ?? suggestion.snapshot_venue_name,
  });
}

/** Tag text for a waiting change on the calendar / removed list. */
export function draftItemTag(item: ScheduleDraftItem): string {
  switch (item.op) {
    case "add":
      return "Will be added";
    case "remove":
      return "Will be removed";
    case "restore":
      return "Will be restored";
    case "edit_time": {
      if (item.starts_at) {
        const when = formatCurtainRemoveWhen(item.starts_at);
        return `Will move to ${when.date} ${formatLondonTime(item.starts_at)}`;
      }
      return "Will move";
    }
    case "edit_details":
      return item.venue_override
        ? `Will change venue to ${item.venue_override}`
        : "Will change details";
    default:
      return "Waiting";
  }
}

export function itemsByCatalogId(
  items: ScheduleDraftItem[],
): Map<string, ScheduleDraftItem> {
  const map = new Map<string, ScheduleDraftItem>();
  for (const item of items) {
    if (item.catalog_performance_id) {
      map.set(item.catalog_performance_id, item);
    }
  }
  return map;
}

export function pendingAddItems(items: ScheduleDraftItem[]): ScheduleDraftItem[] {
  return items
    .filter((item) => item.op === "add" && item.client_key && item.starts_at)
    .sort((a, b) =>
      String(a.starts_at).localeCompare(String(b.starts_at)),
    );
}
