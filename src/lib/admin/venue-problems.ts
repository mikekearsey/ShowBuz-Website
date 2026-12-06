import type { CatalogPerformance, CatalogVenueRun } from "@/lib/admin/catalog";
import { LONDON_TZ } from "@/lib/admin/constants";
import { stopNeedsSource } from "@/lib/admin/labels";

/** Same venue match as Tour Times / admin_set_tour_stop_times. */
function stopVenueKey(name: string | null | undefined): string {
  return (name ?? "").replace(/^ +| +$/g, "").toLowerCase();
}

function wallYmd(
  iso: string,
  timeZone: string,
): string | null {
  try {
    const parts = new Map(
      new Intl.DateTimeFormat("en-GB", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      })
        .formatToParts(new Date(iso))
        .map((part) => [part.type, part.value]),
    );
    const y = parts.get("year");
    const m = parts.get("month");
    const d = parts.get("day");
    if (!y || !m || !d) return null;
    return `${y}-${m}-${d}`;
  } catch {
    return null;
  }
}

/**
 * Visible (non-suppressed) catalogue curtains that belong to this stop —
 * same venue name and local date inside the stop's dates, in the stop's zone.
 */
export function visibleCurtainsForVenueRun(
  run: CatalogVenueRun,
  performances: CatalogPerformance[],
): CatalogPerformance[] {
  const venue = stopVenueKey(run.venue_name);
  const timeZone = (run.time_zone ?? "").trim() || LONDON_TZ;
  const out: CatalogPerformance[] = [];
  for (const row of performances) {
    if (stopVenueKey(row.venue_name) !== venue) continue;
    const date = wallYmd(row.starts_at, timeZone);
    if (!date || date < run.start_date || date > run.end_date) continue;
    out.push(row);
  }
  return out;
}

export type VenueProblemKind = "needs_source" | "no_curtains" | "missing_place";

export type VenueProblem = {
  kind: VenueProblemKind;
  /** One word for the Venues sidebar amber marker. */
  word: string;
  /** Plain sentence for the detail list above the stop editor. */
  message: string;
};

/**
 * Problems for a touring venue row. Finished stops (end before today, London)
 * return none. Waiting-list / draft rows are never problems — callers pass
 * catalogue curtains only.
 */
export function problemsForVenueRun(
  run: CatalogVenueRun,
  curtainsAtStop: CatalogPerformance[],
  todayYmd: string,
): VenueProblem[] {
  if (run.end_date < todayYmd) return [];

  const out: VenueProblem[] = [];

  if (stopNeedsSource(run)) {
    out.push({
      kind: "needs_source",
      word: "Times",
      message: "Times couldn't be read — paste a source below",
    });
  }

  if (curtainsAtStop.length === 0) {
    out.push({
      kind: "no_curtains",
      word: "Empty",
      message: "No curtains at this stop yet",
    });
  }

  // T7 (Mike 18 Nov): Town flag = blank town only. Blank address alone is fine.
  const missingPlace = curtainsAtStop.filter(
    (row) => !(row.venue_city ?? "").trim(),
  ).length;
  if (missingPlace > 0) {
    out.push({
      kind: "missing_place",
      word: "Town",
      message:
        missingPlace === 1
          ? "1 curtain has no town"
          : `${missingPlace} curtains have no town`,
    });
  }

  return out;
}
