/**
 * Date lines and the past-curtain check for Tour times.
 * No database and no Next.js, so the tests can run on their own.
 */

export type TourCurtainStamp = { date: string; time: string };

/** "Tue 24 Nov" from a calendar YYYY-MM-DD (noon UTC, no zone convert of times). */
export function formatRunDayLabel(ymd: string): string {
  return formatCalendarDay(ymd, false);
}

/** "Wed 2 Dec 2026" — same calendar style, year always included. */
export function formatRunDayWithYear(ymd: string): string {
  return formatCalendarDay(ymd, true);
}

function formatCalendarDay(ymd: string, withYear: boolean): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return ymd;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  // en-GB inserts a comma once the year is included ("Wed, 2 Dec 2026").
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(withYear ? { year: "numeric" as const } : {}),
    timeZone: "UTC",
  })
    .format(date)
    .replace(/,/g, "");
}

export function formatStopDateRange(start: string, end: string): string {
  return joinDateRange(formatRunDayLabel(start), formatRunDayLabel(end), start, end);
}

/** Card header on Robot sees different times: "Wed 17 Nov 2027 – Fri 31 Dec 2027". */
export function formatStopDateRangeWithYear(start: string, end: string): string {
  return joinDateRange(formatRunDayWithYear(start), formatRunDayWithYear(end), start, end);
}

function joinDateRange(startLabel: string, endLabel: string, start: string, end: string): string {
  if (start === end) return startLabel;
  return `${startLabel} – ${endLabel}`;
}

/** Curtains that are on one list and not the other. Matching clocks are left out. */
export function conflictingCurtains(
  adminTimes: TourCurtainStamp[],
  scrapedTimes: TourCurtainStamp[],
): { admin: TourCurtainStamp[]; scraped: TourCurtainStamp[] } {
  const key = (stamp: TourCurtainStamp) => `${stamp.date}|${stamp.time}`;
  const adminKeys = new Set(adminTimes.map(key));
  const scrapedKeys = new Set(scrapedTimes.map(key));
  const sort = (stamps: TourCurtainStamp[]) =>
    [...stamps].sort((a, b) =>
      a.date === b.date ? a.time.localeCompare(b.time) : a.date.localeCompare(b.date),
    );
  return {
    admin: sort(adminTimes.filter((stamp) => !scrapedKeys.has(key(stamp)))),
    scraped: sort(scrapedTimes.filter((stamp) => !adminKeys.has(key(stamp)))),
  };
}

function curtainPreviewParts(
  stamps: TourCurtainStamp[],
  dayLabel: (date: string) => string,
): string {
  if (stamps.length === 0) return "0 curtains";
  const byDay = new Map<string, string[]>();
  for (const stamp of [...stamps].sort((x, y) =>
    x.date === y.date ? x.time.localeCompare(y.time) : x.date.localeCompare(y.date),
  )) {
    const times = byDay.get(stamp.date) ?? [];
    times.push(stamp.time);
    byDay.set(stamp.date, times);
  }
  const parts: string[] = [];
  for (const [date, times] of byDay) {
    parts.push(`${dayLabel(date)} ${times.join(", ")}`);
  }
  const noun = stamps.length === 1 ? "curtain" : "curtains";
  return `${stamps.length} ${noun}: ${parts.join(" · ")}`;
}

export function formatCurtainPreview(stamps: TourCurtainStamp[]): string {
  return curtainPreviewParts(stamps, (date) => formatRunDayLabel(date).split(" ")[0] ?? date);
}

/**
 * Robot-disagreement list: "Wed 2 Dec 2026 19:30 · Thu 3 Dec 2026 14:30, 19:30".
 * Same-day clocks stay on one date. The year is always included.
 */
export function formatCurtainPreviewFull(stamps: TourCurtainStamp[]): string {
  return curtainPreviewParts(stamps, formatRunDayWithYear);
}

/** YYYY-MM-DD in Europe/London. Curtains before this date are not a real mismatch. */
export function londonCalendarDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

/**
 * Drop curtains dated before today (London), then the curtains that still
 * disagree. Nothing is written. Null means the card should not be shown.
 */
export function futureCurtainDisagreement(
  adminTimes: TourCurtainStamp[],
  scrapedTimes: TourCurtainStamp[],
  todayYmd: string,
): { adminTimes: TourCurtainStamp[]; scrapedTimes: TourCurtainStamp[] } | null {
  const stillAhead = (stamps: TourCurtainStamp[]) =>
    stamps.filter((stamp) => stamp.date >= todayYmd);
  const admin = stillAhead(adminTimes);
  const scraped = stillAhead(scrapedTimes);
  const clash = conflictingCurtains(admin, scraped);
  if (clash.admin.length === 0 && clash.scraped.length === 0) return null;
  return { adminTimes: admin, scrapedTimes: scraped };
}

export const TOUR_ATTENTION_GROUPS = [
  "needs_times",
  "robot_disagrees",
  "official_changed",
  "lookalike",
  "venue_jump",
  "booking_unreadable",
  "three_curtains",
] as const;

export type AttentionRpcRow = {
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

export type AttentionNeed = {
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
  timeZone: string;
};

export type AttentionDisagree = {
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

export type AttentionOfficialChange = AttentionDisagree & {
  snapshotTimes: TourCurtainStamp[];
};

export type AttentionFlag = {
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

export type AttentionSplit = {
  needsTimes: AttentionNeed[];
  robotDisagrees: AttentionDisagree[];
  officialChanged: AttentionOfficialChange[];
  lookalikes: AttentionFlag[];
  venueJumps: AttentionFlag[];
  bookingUnreadable: AttentionFlag[];
  threeCurtains: AttentionFlag[];
  laterCount: number;
  filledToday: number;
};

function asStamps(value: unknown): TourCurtainStamp[] {
  if (!Array.isArray(value)) return [];
  const out: TourCurtainStamp[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const date = String(row.date ?? "").trim();
    const time = String(row.time ?? "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) continue;
    out.push({ date, time });
  }
  return out;
}

function asCount(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

function flagFromRow(row: AttentionRpcRow): AttentionFlag | null {
  if (!row.run_id || !row.production_id) return null;
  return {
    runId: row.run_id,
    productionId: row.production_id,
    productionName: row.production_name?.trim() || "Tour",
    venueName: row.venue_name?.trim() || "",
    city: row.city?.trim() || "",
    startDate: row.start_date ?? "",
    endDate: row.end_date ?? "",
    boxOfficeUrl: row.box_office_url,
    reason: row.reason?.trim() || "",
    sourceUrl: row.source_url,
  };
}

/** Same groups the daily email lists. A past disagreement stays on the list. */
export function splitAttentionRows(
  rows: AttentionRpcRow[],
  todayLondon: string,
): AttentionSplit {
  const needsTimes: AttentionNeed[] = [];
  const robotDisagrees: AttentionDisagree[] = [];
  const officialChanged: AttentionOfficialChange[] = [];
  const lookalikes: AttentionFlag[] = [];
  const venueJumps: AttentionFlag[] = [];
  const bookingUnreadable: AttentionFlag[] = [];
  const threeCurtains: AttentionFlag[] = [];
  let laterCount = 0;
  let filledToday = 0;

  for (const row of rows) {
    if (row.group === "summary") {
      laterCount = asCount(row.later_count);
      filledToday = asCount(row.filled_today);
      continue;
    }
    if (!row.run_id || !row.production_id) continue;
    if (row.group === "needs_times") {
      needsTimes.push({
        runId: row.run_id,
        productionId: row.production_id,
        productionName: row.production_name?.trim() || "Tour",
        venueName: row.venue_name?.trim() || "",
        city: row.city?.trim() || "",
        startDate: row.start_date ?? "",
        endDate: row.end_date ?? "",
        boxOfficeUrl: row.box_office_url,
        reason: row.reason?.trim() || "times TBC",
        nights: asStamps(row.nights),
        timeZone: row.time_zone?.trim() || "Europe/London",
      });
      continue;
    }
    if (row.group === "robot_disagrees") {
      const adminTimes = asStamps(row.admin_times);
      const scrapedTimes = asStamps(row.scraped_times);
      const open = futureCurtainDisagreement(adminTimes, scrapedTimes, todayLondon);
      robotDisagrees.push({
        runId: row.run_id,
        productionId: row.production_id,
        productionName: row.production_name?.trim() || "Tour",
        venueName: row.venue_name?.trim() || "",
        city: row.city?.trim() || "",
        startDate: row.start_date ?? "",
        endDate: row.end_date ?? "",
        boxOfficeUrl: row.box_office_url,
        adminTimes: open?.adminTimes ?? adminTimes,
        scrapedTimes: open?.scrapedTimes ?? scrapedTimes,
        sourceUrl: row.source_url,
      });
      continue;
    }
    if (row.group === "official_changed") {
      officialChanged.push({
        runId: row.run_id,
        productionId: row.production_id,
        productionName: row.production_name?.trim() || "Tour",
        venueName: row.venue_name?.trim() || "",
        city: row.city?.trim() || "",
        startDate: row.start_date ?? "",
        endDate: row.end_date ?? "",
        boxOfficeUrl: row.box_office_url,
        adminTimes: asStamps(row.admin_times),
        snapshotTimes: asStamps(row.nights),
        scrapedTimes: asStamps(row.scraped_times),
        sourceUrl: row.source_url,
      });
      continue;
    }
    const flag = flagFromRow(row);
    if (!flag) continue;
    if (row.group === "lookalike") lookalikes.push(flag);
    else if (row.group === "venue_jump") venueJumps.push(flag);
    else if (row.group === "booking_unreadable") bookingUnreadable.push(flag);
    else if (row.group === "three_curtains") threeCurtains.push(flag);
  }

  return {
    needsTimes,
    robotDisagrees,
    officialChanged,
    lookalikes,
    venueJumps,
    bookingUnreadable,
    threeCurtains,
    laterCount,
    filledToday,
  };
}
