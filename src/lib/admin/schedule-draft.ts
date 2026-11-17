/**
 * Admin schedule pending draft (R2+R3 Stage 2).
 *
 * Switch is read only from admin_schedule_draft_get.schedule_change_admin_draft.
 * Any error (missing RPC on prod, network, permissions) → treat as OFF.
 */

import { formatCurtainRemoveWhen, formatLondonTime, londonWallTimeToIso } from "./london";
import { isMissingSchema } from "./schema";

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
  suggestions: unknown[];
  /** Empty on a database without the G2 migration. */
  pending_stops: ScheduleDraftPendingStop[];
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
  booked_dep_count: number;
  shows_changed: number;
  draft_cleared: boolean;
  suggestions_left: number;
  /** G2: Tour Times stops marked done by this Save (0 on an older database). */
  stops_applied: number;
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

/** Curtain changes plus Tour Times stops waiting for Save. */
export function draftWaitingCount(draft: ScheduleDraftOn): number {
  return draft.unsaved_count + draft.pending_stops.length;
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
  return {
    flagOn: true,
    catalog_production_id: catalogProductionId,
    draft_id: typeof raw.draft_id === "string" ? raw.draft_id : null,
    unsaved_count: Number(raw.unsaved_count) || 0,
    booked_dep_count: Number(raw.booked_dep_count) || 0,
    stale_count: Number(raw.stale_count) || 0,
    items: asItems(raw.items),
    booked_curtains: asCurtains(raw.booked_curtains),
    quiet_remove_refused: asCurtains(raw.quiet_remove_refused),
    suggestions: Array.isArray(raw.suggestions) ? raw.suggestions : [],
    pending_stops: asPendingStops(raw.pending_stops),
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

export async function saveScheduleDraft(input: {
  catalogProductionId: string;
  message: string | null;
  setBy: string;
  send: boolean;
}): Promise<SaveScheduleDraftResult> {
  const raw = await rpc<Record<string, unknown>>("admin_save_schedule_draft", {
    p_catalog_production_id: input.catalogProductionId,
    p_message: input.message,
    p_set_by: input.setBy,
    p_send: input.send,
  });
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
    booked_dep_count: Number(raw.booked_dep_count) || 0,
    shows_changed: Number(raw.shows_changed) || 0,
    draft_cleared: Boolean(raw.draft_cleared),
    suggestions_left: Number(raw.suggestions_left) || 0,
    stops_applied: Number(raw.stops_applied) || 0,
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
