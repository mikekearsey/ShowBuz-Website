import Link from "next/link";
import { notFound } from "next/navigation";
import {
  confirmMonthAction,
  logoutAction,
  restoreCurtainAction,
} from "../../actions";
import { AddCurtainForm } from "@/components/admin/AddCurtainForm";
import { CurtainRow } from "@/components/admin/CurtainRow";
import { OfficialTourLink } from "@/components/admin/OfficialTourLink";
import { RefreshScrapeDialog } from "@/components/admin/RefreshScrapeDialog";
import { ScheduleDraftPanel } from "@/components/admin/ScheduleDraftPanel";
import { StayPutForm } from "@/components/admin/StayPutForm";
import { TourStopCorrection } from "@/components/admin/TourStopCorrection";
import { TourTimesStopCard } from "@/components/admin/TourTimesStopCard";
import { VenueStopAttention } from "@/components/admin/VenueStopAttention";
import { requireAdminAccess } from "@/lib/admin/admin-access";
import {
  formatTouringVenueSummaryFromRuns,
  getProduction,
  isAdminLocked,
  isSuppressed,
  listPerformances,
  listRemovedVenueRuns,
  listVenueRuns,
  scrapeStatusLabel,
  tourTimesStopFromRun,
  venueRunTitle,
  venueRunsFromPerformances,
  type CatalogPerformance,
  type CatalogVenueRun,
} from "@/lib/admin/catalog";
import {
  isUuid,
  loadTourCoverage,
  loadVenues,
  tourIsRechecking,
  type TourCoverage,
} from "@/lib/admin/coverage";
import { formatStopCoverage } from "@/lib/admin/labels";
import type { VenueChoice } from "@/lib/admin/tour-stop-correction";
import { formatStopDateRangeWithYear } from "@/lib/admin/tour-times";
import {
  formatAdminDate,
  formatAdminDateTime,
  formatLondonTime,
  londonTodayYmd,
  londonYmd,
  londonYearMonth,
} from "@/lib/admin/london";
import {
  draftItemTag,
  draftWaitingCount,
  getScheduleDraft,
  itemsByCatalogId,
  pendingAddItems,
  tourDraftEffectiveBoxes,
  tourDraftWaitingStamps,
  type ScheduleDraftItem,
  type ScheduleDraftOn,
} from "@/lib/admin/schedule-draft";
import {
  problemsForVenueRun,
  visibleCurtainsForVenueRun,
  type VenueProblem,
} from "@/lib/admin/venue-problems";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function monthLabel(year: number, month: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

function ymKey(year: number, month: number): number {
  return year * 12 + month;
}

/** I2: open on today's London month, clamped to the show's first/last month. */
function clampMonthToRun(
  today: { year: number; month: number },
  first: { year: number; month: number },
  last: { year: number; month: number },
): { year: number; month: number } {
  if (ymKey(today.year, today.month) < ymKey(first.year, first.month)) return first;
  if (ymKey(today.year, today.month) > ymKey(last.year, last.month)) return last;
  return today;
}

function calendarCells(year: number, month: number): Array<{ day: number | null; ymd: string | null }> {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const startWeekday = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const cells: Array<{ day: number | null; ymd: string | null }> = [];
  for (let i = 0; i < startWeekday; i += 1) {
    cells.push({ day: null, ymd: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const ymd = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    cells.push({ day, ymd });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ day: null, ymd: null });
  }
  return cells;
}

function notice(value: string | undefined): string | null {
  switch (value) {
    case "refresh":
      return "Refresh requested. New published curtains will be added; curtains you locked stay as you set them.";
    case "add":
      return "Curtain added. Further refreshes will not remove it.";
    case "delete":
      return "Curtain removed. Further refreshes will not put this curtain back.";
    case "restore":
      return "Curtain restored and locked.";
    case "confirm":
      return "This month is confirmed. Future scrapes will not change these curtains or add more in this month.";
    case "draft_add":
    case "draft_delete":
    case "draft_restore":
    case "draft_edit":
      return "Saved to the waiting list. Nothing has changed for players yet.";
    case "draft_tour":
      return "Saved to the waiting list. Nothing has changed for players yet, and this stop is not marked done until you Save.";
    default:
      return null;
  }
}

function editOkNotice(query: {
  ok?: string;
  old?: string;
  new?: string;
  n?: string;
  fixer?: string;
}): string | null {
  if (query.ok !== "edit") return null;
  const oldTime = (query.old ?? "").trim() || "?";
  const newTime = (query.new ?? "").trim() || "?";
  const moved = Number(query.n ?? "0");
  const count = Number.isFinite(moved) ? Math.max(0, Math.trunc(moved)) : 0;
  const diaryWord = count === 1 ? "diary" : "diaries";
  let message = `Curtain moved from ${oldTime} to ${newTime}. ${count} player ${diaryWord} moved.`;
  if (count === 0) {
    message += " No player diary had this curtain — catalogue only.";
  }
  if (query.fixer === "1") {
    message +=
      " Fixer show — please tell the Fixer (automatic notice comes later).";
  }
  return message;
}

function errorNotice(value: string | undefined): string | null {
  switch (value) {
    case "refresh":
      return "Could not refresh. Check SUPABASE_SERVICE_ROLE_KEY on the server.";
    case "curtain":
      return "Could not add that curtain. Check the date, time and venue.";
    case "delete":
      return "Could not remove that curtain.";
    case "restore":
      return "Could not restore that curtain.";
    case "confirm":
      return "Could not confirm this month.";
    case "edit_missing":
      return "Edit time isn't switched on for this database yet — nothing was changed.";
    case "edit_past":
      return "That time is already in the past";
    case "edit_clash":
      return "Another curtain is already at that time";
    case "edit_draft":
      return "The Fixer has an unpublished draft for this curtain — ask them to publish or discard it first";
    case "edit_dep":
      return "A dep would be double-booked — sort that first";
    case "edit_unchanged":
      return "Nothing changed — same time";
    case "edit_bad_time":
      return "Enter the new time as HH:MM (24-hour).";
    case "edit_suppressed":
      return "That curtain is removed — restore it or pick a live one.";
    case "edit_fail":
      return "Edit time failed — nothing was changed.";
    case "draft_check":
      return "Couldn't check the waiting list. Nothing was changed — try again.";
    case "stop_date":
      return "That date is not inside this stop. Pick another stop, or use Tour Times if you need to change the stop's dates.";
    case "stop_missing":
      return "That stop is no longer on this tour. Pick the stop again from the left.";
    default:
      return null;
  }
}

function standMonthHref(productionId: string, run: CatalogVenueRun): string {
  const month = run.start_date.slice(0, 7);
  return `/admin/shows/${productionId}?month=${month}&venue=${encodeURIComponent(run.id)}`;
}

type CalendarCurtain = CatalogPerformance & {
  draftTag?: string | null;
  clientKey?: string | null;
};

function CalendarGrid({
  cells,
  byDay,
  productionId,
  monthConfirmed,
  yearMonth,
  venueId,
  draftMode,
}: {
  cells: Array<{ day: number | null; ymd: string | null }>;
  byDay: Map<string, CalendarCurtain[]>;
  productionId: string;
  monthConfirmed: boolean;
  /** Month in view and picked stop, so Remove comes back to the same place. */
  yearMonth: string;
  venueId: string | null;
  /** schedule_change_admin_draft is ON for this show. */
  draftMode?: boolean;
}) {
  return (
    <div className={`admin-cal fit-page${monthConfirmed ? " confirmed" : ""}`}>
      {WEEKDAYS.map((label) => (
        <div key={label} className="admin-cal-head">
          {label}
        </div>
      ))}
      {cells.map((cell, index) => {
        const curtains = cell.ymd ? (byDay.get(cell.ymd) ?? []) : [];
        const multi = curtains.length >= 2;
        const dayVenue = (() => {
          const first = curtains[0];
          if (!first?.venue_name?.trim()) return null;
          return [first.venue_name.trim(), first.venue_city?.trim() || null]
            .filter(Boolean)
            .join(", ");
        })();
        return (
          <div
            key={`${cell.ymd ?? "empty"}-${index}`}
            className={`admin-cal-day${cell.day ? "" : " empty"}${multi ? " multi" : ""}`}
          >
            {cell.day ? <span className="admin-cal-num">{cell.day}</span> : null}
            <div className="admin-cal-curtains">
              {curtains.map((curtain) => (
                <CurtainRow
                  key={curtain.clientKey ? `draft-${curtain.clientKey}` : curtain.id}
                  productionId={productionId}
                  curtainId={curtain.id}
                  startsAt={curtain.starts_at}
                  locked={isAdminLocked(curtain)}
                  isFuture={new Date(curtain.starts_at).getTime() > Date.now()}
                  returnMonth={yearMonth}
                  returnVenue={venueId}
                  draftTag={curtain.draftTag}
                  draftMode={draftMode}
                  clientKey={curtain.clientKey}
                />
              ))}
            </div>
            {dayVenue ? (
              <span className="admin-cal-day-venue" title={dayVenue}>
                {dayVenue}
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function mergeDraftIntoCalendar(
  visible: CatalogPerformance[],
  draftItems: ScheduleDraftItem[],
): Map<string, CalendarCurtain[]> {
  const byId = itemsByCatalogId(draftItems);
  const byDay = new Map<string, CalendarCurtain[]>();

  for (const row of visible) {
    const pending = byId.get(row.id);
    const tagged: CalendarCurtain = {
      ...row,
      draftTag: pending ? draftItemTag(pending) : null,
    };
    const ymd = londonYmd(row.starts_at);
    const list = byDay.get(ymd) ?? [];
    list.push(tagged);
    byDay.set(ymd, list);
  }

  for (const add of pendingAddItems(draftItems)) {
    if (!add.starts_at || !add.client_key) continue;
    const ymd = londonYmd(add.starts_at);
    const list = byDay.get(ymd) ?? [];
    list.push({
      id: `draft-add:${add.client_key}`,
      production_id: "",
      starts_at: add.starts_at,
      venue_name: add.venue_name ?? add.venue_override ?? "",
      // G1: what was typed on the Add (null when nothing was typed).
      venue_address: add.venue_address,
      venue_city: add.venue_city,
      source: "admin",
      draftTag: draftItemTag(add),
      clientKey: add.client_key,
    });
    byDay.set(ymd, list);
  }

  for (const list of byDay.values()) {
    list.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }
  return byDay;
}

export default async function AdminShowPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    month?: string;
    venue?: string;
    ok?: string;
    error?: string;
    old?: string;
    new?: string;
    n?: string;
    fixer?: string;
    detail?: string;
  }>;
}) {
  await requireAdminAccess();

  const { id } = await params;
  const query = await searchParams;
  const production = await getProduction(id);
  if (!production) notFound();

  const [performances, storedVenueRuns, removedVenueRuns, venueSnap, coverageSnap, scheduleDraft] =
    await Promise.all([
    listPerformances(id),
    production.listing_kind === "touring" ? listVenueRuns(id) : Promise.resolve([] as CatalogVenueRun[]),
    production.listing_kind === "touring"
      ? listRemovedVenueRuns(id).catch(() => [] as CatalogVenueRun[])
      : Promise.resolve([] as CatalogVenueRun[]),
    production.listing_kind === "touring"
      ? loadVenues().catch(() => ({ available: false, venues: [] as { id: string; venueName: string; city: string }[] }))
      : Promise.resolve({ available: true, venues: [] as { id: string; venueName: string; city: string }[] }),
    production.listing_kind === "touring"
      ? loadTourCoverage(id).catch(() => ({
          available: false,
          byId: new Map<string, TourCoverage>(),
        }))
      : Promise.resolve({ available: true, byId: new Map<string, TourCoverage>() }),
    getScheduleDraft(id),
  ]);
  const venueChoices: VenueChoice[] = venueSnap.venues.map((venue) => ({
    id: venue.id,
    venueName: venue.venueName,
    city: venue.city,
  }));
  const coverage = coverageSnap.byId.get(id) ?? null;
  const draftOn: ScheduleDraftOn | null = scheduleDraft.flagOn ? scheduleDraft : null;
  const draftItems = draftOn?.items ?? [];
  const draftByCatalog = itemsByCatalogId(draftItems);
  // T1: "?ok=draft_*" stays in the address, so it used to survive a reload,
  // a Save / Discard, and the switch going OFF. Show it only while it is still
  // true: the switch reads ON and something is on the waiting list.
  const okFlash =
    query.ok?.startsWith("draft_") &&
    (!draftOn || draftWaitingCount(draftOn) === 0)
      ? undefined
      : query.ok;
  const visible = performances.filter((row) => !isSuppressed(row));
  const suppressed = performances.filter((row) => isSuppressed(row));
  const touring = production.listing_kind === "touring";
  const venueRuns =
    storedVenueRuns.length > 0
      ? storedVenueRuns
      : touring
        ? venueRunsFromPerformances(id, performances)
        : [];
  const touringSummary = touring
    ? formatTouringVenueSummaryFromRuns(venueRuns, {
        start: production.run_start_date,
        end: production.run_end_date,
      })
    : null;

  // LHS venue click jumps the calendar to that stand's month and highlights the
  // row. Month prev/next never keeps a venue filter — always show every curtain
  // in the month in view.
  const selectedVenue = touring && query.venue
    ? venueRuns.find((run) => run.id === query.venue) ?? null
    : null;

  // I2: no ?month= → today's London month, clamped to the run. Explicit
  // ?month= and venue links (stand start month) keep working as before.
  let year: number;
  let month: number;
  if (query.month && /^\d{4}-\d{2}$/.test(query.month)) {
    year = Number(query.month.slice(0, 4));
    month = Number(query.month.slice(5, 7));
  } else if (selectedVenue?.start_date) {
    year = Number(selectedVenue.start_date.slice(0, 4));
    month = Number(selectedVenue.start_date.slice(5, 7));
  } else {
    const bounds: Array<{ year: number; month: number }> = [];
    for (const row of visible) {
      bounds.push(londonYearMonth(row.starts_at));
    }
    if (production.run_start_date) {
      bounds.push(londonYearMonth(`${production.run_start_date}T12:00:00Z`));
    }
    if (production.run_end_date) {
      bounds.push(londonYearMonth(`${production.run_end_date}T12:00:00Z`));
    }
    bounds.sort((a, b) => ymKey(a.year, a.month) - ymKey(b.year, b.month));
    const todayYmd = londonTodayYmd();
    const todayYm = {
      year: Number(todayYmd.slice(0, 4)),
      month: Number(todayYmd.slice(5, 7)),
    };
    if (bounds.length === 0) {
      year = todayYm.year;
      month = todayYm.month;
    } else {
      const clamped = clampMonthToRun(todayYm, bounds[0], bounds[bounds.length - 1]);
      year = clamped.year;
      month = clamped.month;
    }
  }

  const byDay = draftOn
    ? mergeDraftIntoCalendar(visible, draftItems)
    : (() => {
        const map = new Map<string, CalendarCurtain[]>();
        for (const row of visible) {
          const ymd = londonYmd(row.starts_at);
          const list = map.get(ymd) ?? [];
          list.push(row);
          map.set(ymd, list);
        }
        for (const list of map.values()) {
          list.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
        }
        return map;
      })();

  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const cells = calendarCells(year, month);
  const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
  const monthConfirmed = (production.admin_locked_months ?? []).includes(yearMonth);
  const finish = production.run_end_date;

  // I4: problem venues from catalogue data already on the page (no extra query).
  const todayYmd = londonTodayYmd();
  const problemsByVenueId = new Map<string, VenueProblem[]>();
  if (touring) {
    for (const run of venueRuns) {
      const curtains = visibleCurtainsForVenueRun(run, visible);
      const problems = problemsForVenueRun(run, curtains, todayYmd);
      if (problems.length > 0) problemsByVenueId.set(run.id, problems);
    }
  }
  const venuesNeedingAttention = problemsByVenueId.size;
  const selectedVenueProblems = selectedVenue
    ? problemsByVenueId.get(selectedVenue.id) ?? []
    : [];

  // Touring: the venue list and the calendar sit above the stop's time boxes.
  // Prefill = the curtains on the calendar that
  // Save would replace (removed ones are not times to keep).
  const editorStop =
    selectedVenue && isUuid(selectedVenue.id)
      ? tourTimesStopFromRun(production, selectedVenue, visible)
      : null;
  const editorPendingStop = draftOn?.pending_stops.find(
    (stop) => stop.venue_run_id === editorStop?.runId,
  );
  const stopAttention = selectedVenue ? (
    <VenueStopAttention
      productionId={production.id}
      run={selectedVenue}
      problems={selectedVenueProblems}
    />
  ) : null;
  const stopEditor = !touring ? null : editorStop ? (
    <div className="admin-tour-stop-editor">
      {stopAttention}
      <TourTimesStopCard
        key={editorStop.runId}
        stop={editorStop}
        venues={venueChoices}
        otherStops={[...venueRuns, ...removedVenueRuns]
          .filter((run) => run.id !== editorStop.runId && run.review_reason !== "duplicate_of")
          .map((run) => ({ startDate: run.start_date, endDate: run.end_date }))}
        calendarMonth={yearMonth}
        waitingForSave={Boolean(editorPendingStop)}
        waitingDraftTimes={
          draftOn
            ? tourDraftWaitingStamps(draftOn.items, editorStop.runId)
            : undefined
        }
        draftBoxSource={
          // T6: a one-night Add (tour: key) waits without a pending stop —
          // still show it in the boxes so a stop Save keeps it.
          draftOn &&
          (editorPendingStop ||
            tourDraftWaitingStamps(draftOn.items, editorStop.runId).length > 0)
            ? tourDraftEffectiveBoxes({
                runId: editorStop.runId,
                venueName: editorStop.venueName,
                startDate: editorStop.startDate,
                endDate: editorStop.endDate,
                nights: editorStop.nights,
                timeZone: editorStop.timeZone,
                items: draftOn.items,
                pendingStop: editorPendingStop,
              })
            : undefined
        }
      />
    </div>
  ) : (
    <div className="admin-tour-stop-editor">
      {stopAttention}
      <p className="admin-footnote">
        {selectedVenue
          ? "This stop's times can't be edited on this page."
          : venueRuns.length > 0
            ? "Pick a stop on the left to edit its times."
            : "This tour has no stops listed yet, so there are no times to edit here."}
      </p>
    </div>
  );

  const touringAdd =
    touring && selectedVenue && isUuid(selectedVenue.id) ? (
      <section className="admin-add">
        <h2>Add a curtain</h2>
        <p>
          Added for this stop only. A later refresh will not delete it. Times are
          Europe/London.
        </p>
        <AddCurtainForm
          productionId={production.id}
          defaultVenueName={selectedVenue.venue_name}
          venueHints={visible.map((row) => ({
            venueName: row.venue_name ?? "",
            venueCity: row.venue_city,
            venueAddress: row.venue_address,
            startsAt: row.starts_at,
          }))}
          touringStop={{
            runId: selectedVenue.id,
            venueName: selectedVenue.venue_name,
            city: selectedVenue.city,
            startDate: selectedVenue.start_date,
            endDate: selectedVenue.end_date,
          }}
        />
        <p className="admin-footnote">
          Saving this stop&apos;s time boxes later replaces all its times — keep
          this night in its box.
        </p>
      </section>
    ) : null;

  const calendarPane = (
    <div className="admin-tour-calendar">
      {touringAdd}
      <section className="admin-toolbar compact">
        <div className="admin-toolbar-actions">
          <RefreshScrapeDialog
            productionId={production.id}
            listingKind={production.listing_kind}
            showName={production.name}
          />
          <StayPutForm action={confirmMonthAction}>
            <input type="hidden" name="productionId" value={production.id} />
            <input type="hidden" name="yearMonth" value={yearMonth} />
            {selectedVenue ? (
              <input type="hidden" name="venue" value={selectedVenue.id} />
            ) : null}
            <button type="submit" className="admin-ghost" disabled={monthConfirmed}>
              {monthConfirmed ? "Month confirmed" : "Confirm month"}
            </button>
          </StayPutForm>
        </div>
      </section>

      <nav className="admin-month-nav">
        <Link
          href={`/admin/shows/${id}?month=${prev.year}-${String(prev.month).padStart(2, "0")}${
            selectedVenue ? `&venue=${encodeURIComponent(selectedVenue.id)}` : ""
          }`}
          scroll={false}
        >
          Previous
        </Link>
        <h2>{monthLabel(year, month)}</h2>
        <Link
          href={`/admin/shows/${id}?month=${next.year}-${String(next.month).padStart(2, "0")}${
            selectedVenue ? `&venue=${encodeURIComponent(selectedVenue.id)}` : ""
          }`}
          scroll={false}
        >
          Next
        </Link>
      </nav>
      <p className="admin-footnote">
        {monthConfirmed
          ? `Confirmed — scrapes will not change this month. `
          : ""}
        {finish ? `Run until ${formatAdminDate(finish)}. ` : ""}
        {visible.length} curtains
        {suppressed.length ? `, ${suppressed.length} removed` : ""}.
      </p>

      {/* The result of an edit sits here, just above the month, because the
          page no longer jumps back to the top after an edit. */}
      {editOkNotice(query) || notice(okFlash) ? (
        <p className="admin-banner ok" role="status">
          {editOkNotice(query) ?? notice(okFlash)}
        </p>
      ) : null}
      {errorNotice(query.error) ? (
        <div className="admin-banner error" role="alert">
          <p>{errorNotice(query.error)}</p>
          {query.detail?.trim() ? (
            <p className="admin-banner-detail">{query.detail.trim()}</p>
          ) : null}
        </div>
      ) : null}

      <CalendarGrid
        cells={cells}
        byDay={byDay}
        productionId={production.id}
        monthConfirmed={monthConfirmed}
        yearMonth={yearMonth}
        venueId={selectedVenue?.id ?? null}
        draftMode={Boolean(draftOn)}
      />
    </div>
  );

  return (
    <main className={touring ? "admin-show-touring" : "admin-show-calendar-page"}>
      <header className="admin-top">
        <div>
          <p className="admin-kicker">
            <Link href={touring ? "/admin/touring" : "/admin/resident"}>
              {touring ? "Touring shows" : "Resident shows"}
            </Link>
            {" / "}
            Show
          </p>
          <h1>{production.name}</h1>
          <p className="admin-lead">
            {touring
              ? touringSummary
                ? `${touringSummary}. `
                : null
              : production.venue_summary
                ? `${production.venue_summary}. `
                : null}
            Catalog run {formatAdminDate(production.run_start_date)} to{" "}
            {formatAdminDate(production.run_end_date)}.{" "}
            {coverage &&
            coverage.tourStopsTimed != null &&
            coverage.tourStopsFuture != null
              ? `${formatStopCoverage(coverage.tourStopsTimed, coverage.tourStopsFuture)}. `
              : ""}
            {touring && production.scrape_status === "empty"
              ? "No published tour dates"
              : `Scrape ${scrapeStatusLabel(production)}`}
            {production.last_scraped_at
              ? `, last ${formatAdminDateTime(production.last_scraped_at)}`
              : ""}
            .
          </p>
          {production.scrape_error ? (
            <p className="admin-footnote">Last scrape note: {production.scrape_error}</p>
          ) : null}
          {touring ? (
            <OfficialTourLink
              productionId={production.id}
              url={coverage?.officialTourUrl ?? null}
              source={coverage?.officialTourUrlSource ?? null}
              foundAt={coverage?.officialTourUrlUpdatedAt ?? null}
              rechecking={coverage ? tourIsRechecking(coverage) : false}
            />
          ) : null}
          {touring && !coverageSnap.available ? (
            <p className="admin-footnote">
              The official tour page is not available on this server yet.
            </p>
          ) : null}
        </div>
        <div className="admin-top-actions">
          <Link href="/admin/two-step" className="admin-ghost">
            Two-step
          </Link>
          <form action={logoutAction}>
            <button type="submit" className="admin-ghost">
              Sign out
            </button>
          </form>
        </div>
      </header>

      {draftOn ? (
        <ScheduleDraftPanel
          productionId={production.id}
          draft={draftOn}
          returnMonth={yearMonth}
          returnVenue={selectedVenue?.id ?? null}
        />
      ) : null}

      {touring && venueRuns.length > 0 ? (
        <div className="admin-tour-split">
          <aside className="admin-itinerary sidebar">
            <h2>Venues</h2>
            <p className="admin-footnote">{touringSummary ?? "Tour itinerary"}</p>
            {venuesNeedingAttention > 0 ? (
              <p className="admin-footnote admin-venue-attention-count">
                {venuesNeedingAttention === 1
                  ? "1 venue needs attention"
                  : `${venuesNeedingAttention} venues need attention`}
              </p>
            ) : null}
            <ul className="admin-itinerary-list">
              {venueRuns.map((run) => {
                const active = selectedVenue?.id === run.id;
                const problems = problemsByVenueId.get(run.id) ?? [];
                const markerWord = problems[0]?.word ?? null;
                return (
                  <li key={run.id}>
                    <Link
                      href={standMonthHref(production.id, run)}
                      scroll={false}
                      className={active ? "admin-itinerary-row active" : "admin-itinerary-row"}
                    >
                      <span className="admin-itinerary-venue">{venueRunTitle(run)}</span>
                      <span className="admin-itinerary-dates">
                        {formatStopDateRangeWithYear(run.start_date, run.end_date)}
                      </span>
                      {markerWord ? (
                        <span className="admin-status pending admin-itinerary-flag">
                          {markerWord}
                        </span>
                      ) : null}
                    </Link>
                    <TourStopCorrection
                      runId={run.id}
                      productionId={production.id}
                      showName={production.name}
                      venueName={run.venue_name}
                      city={run.city ?? ""}
                      startDate={run.start_date}
                      endDate={run.end_date}
                      venues={venueChoices}
                      otherStops={[...venueRuns, ...removedVenueRuns]
                        .filter((other) => other.id !== run.id && other.review_reason !== "duplicate_of")
                        .map((other) => ({ startDate: other.start_date, endDate: other.end_date }))}
                    />
                  </li>
                );
              })}
            </ul>
          </aside>
          {calendarPane}
        </div>
      ) : (
        calendarPane
      )}

      {touring ? (
        <section className="admin-tour-stops" aria-label="Stops">
          {stopEditor}
        </section>
      ) : null}

      {/* Resident only. Touring Add sits in the calendar pane when a stop is
          picked (theatre locked to that stop — never free-typed here). */}
      {!touring ? (
        <section className="admin-add">
          <h2>Add a curtain</h2>
          <p>
            Saved as definite. A later refresh will not delete it. Times are
            Europe/London.
          </p>
          <AddCurtainForm
            productionId={production.id}
            defaultVenueName={production.venue_summary ?? ""}
            venueHints={visible.map((row) => ({
              venueName: row.venue_name ?? "",
              venueCity: row.venue_city,
              venueAddress: row.venue_address,
              startsAt: row.starts_at,
            }))}
          />
        </section>
      ) : null}

      {removedVenueRuns.length > 0 ? (
        <section className="admin-removed" aria-label="Removed stops">
          <h2>Removed stops</h2>
          <ul>
            {removedVenueRuns.map((run) => (
              <li key={run.id}>
                {run.venue_name}
                {run.city ? `, ${run.city}` : ""}
                {" · "}
                {formatStopDateRangeWithYear(run.start_date, run.end_date)}
                <TourStopCorrection
                  runId={run.id}
                  productionId={production.id}
                  showName={production.name}
                  venueName={run.venue_name}
                  city={run.city ?? ""}
                  startDate={run.start_date}
                  endDate={run.end_date}
                  venues={venueChoices}
                  otherStops={[...venueRuns, ...removedVenueRuns]
                    .filter((other) => other.id !== run.id && other.review_reason !== "duplicate_of")
                    .map((other) => ({ startDate: other.start_date, endDate: other.end_date }))}
                  removed
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {suppressed.length > 0 ? (
        <section className="admin-removed">
          <h2>Removed, locked against refresh</h2>
          <ul>
            {suppressed.map((curtain) => {
              const pending = draftByCatalog.get(curtain.id);
              const tag = pending ? draftItemTag(pending) : null;
              return (
                <li key={curtain.id}>
                  {formatAdminDate(londonYmd(curtain.starts_at))} {formatLondonTime(curtain.starts_at)}
                  {curtain.venue_name ? ` · ${curtain.venue_name}` : ""}
                  {tag ? <span className="admin-curtain-draft-tag"> {tag}</span> : null}
                  <StayPutForm action={restoreCurtainAction}>
                    <input type="hidden" name="productionId" value={production.id} />
                    <input type="hidden" name="curtainId" value={curtain.id} />
                    {/* Come back on the restored curtain's own month. */}
                    <input
                      type="hidden"
                      name="month"
                      value={londonYmd(curtain.starts_at).slice(0, 7)}
                    />
                    {selectedVenue ? (
                      <input type="hidden" name="venue" value={selectedVenue.id} />
                    ) : null}
                    <button type="submit" className="admin-tiny">
                      Restore
                    </button>
                  </StayPutForm>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </main>
  );
}
