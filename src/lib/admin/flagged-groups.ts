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

/** Monday of the calendar week that contains this London date. */
function weekStart(ymd: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  const weekday = date.getUTCDay();
  const backToMonday = weekday === 0 ? 6 : weekday - 1;
  date.setUTCDate(date.getUTCDate() - backToMonday);
  return date.toISOString().slice(0, 10);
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
 * Outside-the-weeks rows and city clashes share a show, a theatre, a town
 * and a Monday-to-Sunday week. A dark day does not join the next week.
 * A city clash also stays with the saved week it disagrees with, when there
 * is one. Anything else stays one curtain per row.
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
      weekStart(londonYmd(night.startsAt)),
      reason === "city_clash" ? (night.venueRunId ?? "") : "",
    ].join("|");
    const list = buckets.get(key) ?? [];
    list.push(night);
    buckets.set(key, list);
  }

  const grouped: FlaggedGroup[] = [];
  for (const [key, list] of buckets) {
    grouped.push(toGroup(key, list));
  }

  return [...grouped, ...singles].sort(
    (a, b) =>
      a.rangeStart.localeCompare(b.rangeStart) ||
      a.productionName.localeCompare(b.productionName) ||
      a.venueName.localeCompare(b.venueName),
  );
}
