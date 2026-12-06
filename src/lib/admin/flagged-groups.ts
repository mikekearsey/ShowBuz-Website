import type { FlaggedNight } from "@/lib/admin/coverage";
import { londonYmd } from "@/lib/admin/london";

/** Reasons that list one curtain per night. Group them into one row. */
const GROUPED_REASONS = new Set(["outside_itinerary", "city_clash"]);

export type FlaggedGroup = {
  key: string;
  productionId: string;
  productionName: string;
  nights: FlaggedNight[];
  reviewReason: string | null;
  venueName: string;
  venueCity: string | null;
  rangeStart: string;
  rangeEnd: string;
  stopStart: string;
  stopEnd: string;
  venueRunId: string | null;
  venueId: string | null;
};

function dayGap(earlier: string, later: string): number {
  const left = /^(\d{4})-(\d{2})-(\d{2})$/.exec(earlier);
  const right = /^(\d{4})-(\d{2})-(\d{2})$/.exec(later);
  if (!left || !right) return 99;
  const a = Date.UTC(Number(left[1]), Number(left[2]) - 1, Number(left[3]));
  const b = Date.UTC(Number(right[1]), Number(right[2]) - 1, Number(right[3]));
  return Math.round((b - a) / 86_400_000);
}

function toGroup(key: string, nights: FlaggedNight[]): FlaggedGroup {
  const sorted = [...nights].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return {
    key,
    productionId: first.productionId,
    productionName: first.productionName,
    nights: sorted,
    reviewReason: first.reviewReason,
    venueName: first.venueName,
    venueCity: first.venueCity,
    rangeStart: londonYmd(first.startsAt),
    rangeEnd: londonYmd(last.startsAt),
    stopStart: first.stopStart,
    stopEnd: first.stopEnd,
    venueRunId: first.venueRunId,
    venueId: first.venueId,
  };
}

/**
 * Outside-the-weeks rows share a show, a theatre and a town, and stay in one
 * row while the dates are at most two days apart (a dark Sunday still counts
 * as the same week). A city clash also has to be the same week.
 * Anything else stays one curtain per row.
 */
export function groupFlaggedNights(nights: FlaggedNight[]): FlaggedGroup[] {
  const singles: FlaggedGroup[] = [];
  const buckets = new Map<string, FlaggedNight[]>();

  for (const night of nights) {
    const reason = night.reviewReason ?? "";
    if (!GROUPED_REASONS.has(reason)) {
      singles.push(toGroup(night.id, [night]));
      continue;
    }
    const key = [
      night.productionId,
      reason,
      night.venueName.trim().toLowerCase(),
      (night.venueCity ?? "").trim().toLowerCase(),
      reason === "city_clash" ? `${night.stopStart}|${night.stopEnd}|${night.venueRunId ?? ""}` : "",
    ].join("|");
    const list = buckets.get(key) ?? [];
    list.push(night);
    buckets.set(key, list);
  }

  const grouped: FlaggedGroup[] = [];
  for (const [key, list] of buckets) {
    const sorted = [...list].sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    if (sorted[0]?.reviewReason === "city_clash") {
      grouped.push(toGroup(key, sorted));
      continue;
    }
    let cluster: FlaggedNight[] = [];
    let previous = "";
    let part = 0;
    for (const night of sorted) {
      const day = londonYmd(night.startsAt);
      if (cluster.length > 0 && dayGap(previous, day) > 2) {
        grouped.push(toGroup(`${key}|${part}`, cluster));
        part += 1;
        cluster = [];
      }
      cluster.push(night);
      previous = day;
    }
    if (cluster.length > 0) grouped.push(toGroup(`${key}|${part}`, cluster));
  }

  return [...grouped, ...singles].sort(
    (a, b) =>
      a.rangeStart.localeCompare(b.rangeStart) ||
      a.productionName.localeCompare(b.productionName) ||
      a.venueName.localeCompare(b.venueName),
  );
}
