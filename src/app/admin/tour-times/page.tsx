import Link from "next/link";
import { Fragment } from "react";
import { checkTourStopAction, logoutAction } from "../actions";
import { AdminInfo } from "@/components/admin/AdminInfo";
import { FixReasonForm } from "@/components/admin/FixReasonForm";
import { AdminKindTabs } from "@/components/admin/AdminKindTabs";
import { TourStopCorrection } from "@/components/admin/TourStopCorrection";
import { TourTimesStopCard } from "@/components/admin/TourTimesStopCard";
import { loadVenues } from "@/lib/admin/coverage";
import type { VenueChoice } from "@/lib/admin/tour-stop-correction";
import { requireAdminAccess } from "@/lib/admin/admin-access";
import { loadCatalogReview } from "@/lib/admin/catalog-review";
import {
  draftWaitingCount,
  getScheduleDraft,
  tourDraftEffectiveBoxes,
  tourDraftWaitingStamps,
  type TourDraftEffectiveBoxes,
} from "@/lib/admin/schedule-draft";
import {
  conflictingCurtains,
  formatCurtainPreviewFull,
  formatStopDateRangeWithYear,
  loadTourTimesAttention,
  type TourCurtainStamp,
  type TourTimesFlag,
} from "@/lib/admin/tour-times";

function venueLine(venueName: string, city: string): string {
  return [venueName, city].filter(Boolean).join(", ");
}

function differingLine(stamps: TourCurtainStamp[]): string {
  if (stamps.length === 0) return "No differing time";
  return formatCurtainPreviewFull(stamps);
}

function DisagreeTimes({
  adminTimes,
  scrapedTimes,
}: {
  adminTimes: TourCurtainStamp[];
  scrapedTimes: TourCurtainStamp[];
}) {
  const clash = conflictingCurtains(adminTimes, scrapedTimes);
  return (
    <>
      <div>
        <p className="admin-tour-times-compare-label">Admin times</p>
        <p>{differingLine(clash.admin)}</p>
      </div>
      <div>
        <p className="admin-tour-times-compare-label">Robot times</p>
        <p>{differingLine(clash.scraped)}</p>
      </div>
    </>
  );
}

function CheckForm({ runId, date }: { runId: string; date?: string }) {
  return (
    <FixReasonForm
      action={checkTourStopAction}
      title="Checked"
      confirmLabel="Checked"
      leadReason="false alarm"
    >
      <input type="hidden" name="runId" value={runId} />
      {date ? <input type="hidden" name="date" value={date} /> : null}
      <button type="submit" className="admin-ghost">
        Checked
      </button>
    </FixReasonForm>
  );
}

function FlagCards({
  rows,
  empty,
  dateCheck,
}: {
  rows: TourTimesFlag[];
  empty: string;
  dateCheck?: boolean;
}) {
  if (rows.length === 0) return <p className="admin-footnote">{empty}</p>;
  return (
    <div className="admin-tour-times-list">
      {rows.map((row) => {
        const month = /^\d{4}-\d{2}/.test(row.startDate) ? row.startDate.slice(0, 7) : "";
        const dayHref = month
          ? `/admin/shows/${row.productionId}?month=${month}&venue=${row.runId}`
          : `/admin/shows/${row.productionId}`;
        return (
          <article key={`${row.runId}-${row.startDate}`} className="admin-tour-times-card readonly">
            <header className="admin-tour-times-card-head">
              <div>
                <h3>
                  <Link href={dayHref}>{row.productionName}</Link>
                </h3>
                <p className="admin-tour-times-meta">
                  {venueLine(row.venueName, row.city)}
                  {venueLine(row.venueName, row.city) ? " · " : ""}
                  {formatStopDateRangeWithYear(row.startDate, row.endDate)}
                </p>
                {row.reason ? <p className="admin-tour-times-meta">{row.reason}</p> : null}
              </div>
              <div className="admin-top-actions">
                {row.sourceUrl ? (
                  <a href={row.sourceUrl} target="_blank" rel="noopener noreferrer" className="admin-tour-times-pill">
                    Open source
                  </a>
                ) : row.boxOfficeUrl ? (
                  <a href={row.boxOfficeUrl} target="_blank" rel="noopener noreferrer" className="admin-tour-times-pill">
                    Open box office
                  </a>
                ) : null}
                <CheckForm runId={row.runId} date={dateCheck ? row.startDate : undefined} />
              </div>
            </header>
          </article>
        );
      })}
    </div>
  );
}

export default async function AdminTourTimesPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const query = await searchParams;
  const { email } = await requireAdminAccess();

  let failed = false;
  let snapshot: Awaited<ReturnType<typeof loadTourTimesAttention>>;
  try {
    snapshot = await loadTourTimesAttention(8);
  } catch {
    failed = true;
    snapshot = { available: false };
  }

  const venueSnap = await loadVenues().catch(() => ({
    available: false,
    venues: [] as { id: string; venueName: string; city: string }[],
  }));
  const venueChoices: VenueChoice[] = venueSnap.venues.map((venue) => ({
    id: venue.id,
    venueName: venue.venueName,
    city: venue.city,
  }));
  const review = await loadCatalogReview().catch(() => null);
  const reviewCount = review && review.available && review.rpc ? review.queue.length : null;
  const tourTimesCount = snapshot.available
    ? snapshot.needsTimes.length +
      snapshot.robotDisagrees.length +
      snapshot.officialChanged.length +
      snapshot.lookalikes.length +
      snapshot.venueJumps.length +
      snapshot.bookingUnreadable.length +
      snapshot.threeCurtains.length
    : null;

  const needs = snapshot.available ? snapshot.needsTimes : [];
  const disagrees = snapshot.available ? snapshot.robotDisagrees : [];
  const officialChanged = snapshot.available ? snapshot.officialChanged : [];
  const lookalikes = snapshot.available ? snapshot.lookalikes : [];
  const venueJumps = snapshot.available ? snapshot.venueJumps : [];
  const bookingUnreadable = snapshot.available ? snapshot.bookingUnreadable : [];
  const threeCurtains = snapshot.available ? snapshot.threeCurtains : [];
  const laterCount = snapshot.available ? snapshot.laterCount : 0;
  const filledToday = snapshot.available ? snapshot.filledToday : 0;

  // Read the draft switch per production shown here (any error → treated as OFF).
  const productionIds = [
    ...new Set([
      ...needs.map((stop) => stop.productionId),
      ...disagrees.map((row) => row.productionId),
    ]),
  ];
  const draftSnaps = await Promise.all(
    productionIds.map(async (productionId) => ({
      productionId,
      draft: await getScheduleDraft(productionId),
    })),
  );
  // Curtain changes plus stops waiting to be marked done (a stop whose typed
  // times already match the live ones leaves no curtain change of its own).
  const waitingShows = draftSnaps.filter(
    (row) => row.draft.flagOn && draftWaitingCount(row.draft) > 0,
  );
  // Stops saved here that are waiting for Save on the show page. They stay in
  // this list on purpose: nothing is marked done until then.
  const waitingRunIds = new Set(
    draftSnaps.flatMap((row) =>
      row.draft.flagOn
        ? row.draft.pending_stops
            .map((stop) => stop.venue_run_id)
            .filter((id): id is string => Boolean(id))
        : [],
    ),
  );
  // T2: draft add clocks per waiting stop (waiting line).
  // F1: draft-effective box source so a re-Save after reload keeps those adds.
  const waitingDraftByRun = new Map<string, TourCurtainStamp[]>();
  const waitingBoxByRun = new Map<string, TourDraftEffectiveBoxes>();
  const needByRun = new Map(needs.map((stop) => [stop.runId, stop]));
  for (const row of draftSnaps) {
    if (!row.draft.flagOn) continue;
    for (const pending of row.draft.pending_stops) {
      const runId = pending.venue_run_id;
      if (!runId || waitingDraftByRun.has(runId)) continue;
      waitingDraftByRun.set(
        runId,
        tourDraftWaitingStamps(row.draft.items, runId),
      );
      const live = needByRun.get(runId);
      if (!live) continue;
      waitingBoxByRun.set(
        runId,
        tourDraftEffectiveBoxes({
          runId,
          venueName: live.venueName,
          startDate: live.startDate,
          endDate: live.endDate,
          nights: live.nights,
          timeZone: live.timeZone,
          items: row.draft.items,
          pendingStop: pending,
        }),
      );
    }
    // T6: stops with a one-night Add (tour: key) but no pending stop.
    for (const live of needs) {
      if (waitingBoxByRun.has(live.runId)) continue;
      const stamps = tourDraftWaitingStamps(row.draft.items, live.runId);
      if (stamps.length === 0) continue;
      waitingDraftByRun.set(live.runId, stamps);
      waitingBoxByRun.set(
        live.runId,
        tourDraftEffectiveBoxes({
          runId: live.runId,
          venueName: live.venueName,
          startDate: live.startDate,
          endDate: live.endDate,
          nights: live.nights,
          timeZone: live.timeZone,
          items: row.draft.items,
          pendingStop: null,
        }),
      );
    }
  }

  return (
    <main>
      <header className="admin-top">
        <div>
          <p className="admin-kicker">ShowBuz Admin</p>
          <h1>
            Tour times
            <AdminInfo
              label="About tour times"
              text="Type in curtain times for tour stops the robot cannot read. Use the stop's local time (labelled when it is not London). Never guess — only what the box office shows. Checked means this stop will not be asked about again."
            />
          </h1>
        </div>
        <div className="admin-top-actions">
          <Link href="/admin/two-step" className="admin-ghost">
            Two-step
          </Link>
          <form action={logoutAction}>
            <button type="submit" className="admin-ghost">
              Sign out {email}
            </button>
          </form>
        </div>
      </header>

      <div className="admin-list-nav">
        <AdminKindTabs
          active="tour-times"
          reviewCount={reviewCount}
          tourTimesCount={tourTimesCount}
          residentHref="/admin/resident"
          touringHref="/admin/touring"
        />
      </div>

      {failed ? (
        <p className="admin-banner error" role="alert">
          Could not load stops that need times.
        </p>
      ) : null}
      {!failed && !snapshot.available ? (
        <p className="admin-footnote">
          Tour times is not available on this server yet. Apply the R2a migration
          on the test copy first.
        </p>
      ) : null}

      {waitingShows.length > 0 ? (
        <div className="admin-banner ok" role="status">
          <p>
            {waitingShows.length} tour{" "}
            {waitingShows.length === 1 ? "show has" : "shows have"} unsaved
            schedule changes. Open the show page to Save or Discard.
          </p>
          <ul className="admin-draft-error-list">
            {waitingShows.map((row) => {
              const name =
                needs.find((s) => s.productionId === row.productionId)
                  ?.productionName ??
                disagrees.find((s) => s.productionId === row.productionId)
                  ?.productionName ??
                "Show";
              const count = row.draft.flagOn ? draftWaitingCount(row.draft) : 0;
              return (
                <li key={row.productionId}>
                  <Link href={`/admin/shows/${row.productionId}`}>
                    {name}
                  </Link>
                  {` — ${count} unsaved change${count === 1 ? "" : "s"}`}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {snapshot.available ? (
        <>
          <section className="admin-tour-times-section" aria-labelledby="tour-times-needs">
            <h2 id="tour-times-needs">Please type in times</h2>
            {needs.length === 0 ? (
              <p className="admin-footnote">Nothing needs times in the next 8 weeks.</p>
            ) : (
              <div className="admin-tour-times-list">
                {needs.map((stop) => (
                  <Fragment key={stop.runId}>
                    <TourTimesStopCard
                      stop={stop}
                      venues={venueChoices}
                      waitingForSave={waitingRunIds.has(stop.runId)}
                      waitingDraftTimes={waitingDraftByRun.get(stop.runId)}
                      draftBoxSource={waitingBoxByRun.get(stop.runId)}
                    />
                    <CheckForm runId={stop.runId} />
                  </Fragment>
                ))}
              </div>
            )}
          </section>

          <section
            className="admin-tour-times-section"
            aria-labelledby="tour-times-disagree"
          >
            <h2 id="tour-times-disagree">
              Robot sees different times
              <AdminInfo
                label="About disagreements"
                text="Only the curtains whose times disagree. Matching clocks are left off the comparison. A past night still stays on this list until you press Checked."
              />
            </h2>
            {disagrees.length === 0 ? (
              <p className="admin-footnote">No open disagreements.</p>
            ) : (
              <div className="admin-tour-times-list">
                {disagrees.map((row) => (
                  <article key={row.runId} className="admin-tour-times-card readonly">
                    <header className="admin-tour-times-card-head">
                      <div>
                        <h3>
                          <Link href={`/admin/shows/${row.productionId}`}>
                            {row.productionName}
                          </Link>
                        </h3>
                        <p className="admin-tour-times-meta">
                          {venueLine(row.venueName, row.city)}
                          {venueLine(row.venueName, row.city) ? " · " : ""}
                          {formatStopDateRangeWithYear(row.startDate, row.endDate)}
                        </p>
                      </div>
                      {row.sourceUrl ? (
                        <a
                          href={row.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-tour-times-pill"
                        >
                          Open source
                        </a>
                      ) : row.boxOfficeUrl ? (
                        <a
                          href={row.boxOfficeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-tour-times-pill"
                        >
                          Open box office
                        </a>
                      ) : null}
                    </header>
                    <div className="admin-tour-times-compare">
                      <DisagreeTimes
                        adminTimes={row.adminTimes}
                        scrapedTimes={row.scrapedTimes}
                      />
                    </div>
                    <CheckForm runId={row.runId} />
                    <TourStopCorrection
                      runId={row.runId}
                      productionId={row.productionId}
                      showName={row.productionName}
                      venueName={row.venueName}
                      city={row.city}
                      startDate={row.startDate}
                      endDate={row.endDate}
                      venues={venueChoices}
                    />
                  </article>
                ))}
              </div>
            )}
          </section>

          <section
            className="admin-tour-times-section"
            aria-labelledby="tour-times-official"
          >
            <h2 id="tour-times-official">Official times changed</h2>
            {officialChanged.length === 0 ? (
              <p className="admin-footnote">No official time changes.</p>
            ) : (
              <div className="admin-tour-times-list">
                {officialChanged.map((row) => (
                  <article key={row.runId} className="admin-tour-times-card readonly">
                    <header className="admin-tour-times-card-head">
                      <div>
                        <h3>
                          <Link href={`/admin/shows/${row.productionId}`}>
                            {row.productionName}
                          </Link>
                        </h3>
                        <p className="admin-tour-times-meta">
                          {venueLine(row.venueName, row.city)}
                          {venueLine(row.venueName, row.city) ? " · " : ""}
                          {formatStopDateRangeWithYear(row.startDate, row.endDate)}
                        </p>
                      </div>
                      {row.sourceUrl ? (
                        <a
                          href={row.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-tour-times-pill"
                        >
                          Open source
                        </a>
                      ) : row.boxOfficeUrl ? (
                        <a
                          href={row.boxOfficeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="admin-tour-times-pill"
                        >
                          Open box office
                        </a>
                      ) : null}
                    </header>
                    <div className="admin-tour-times-compare">
                      <div>
                        <p className="admin-tour-times-compare-label">Admin times</p>
                        <p>{formatCurtainPreviewFull(row.adminTimes)}</p>
                      </div>
                      <div>
                        <p className="admin-tour-times-compare-label">Old official times</p>
                        <p>{formatCurtainPreviewFull(row.snapshotTimes)}</p>
                      </div>
                      <div>
                        <p className="admin-tour-times-compare-label">New official times</p>
                        <p>{formatCurtainPreviewFull(row.scrapedTimes)}</p>
                      </div>
                    </div>
                    <CheckForm runId={row.runId} />
                    <TourStopCorrection
                      runId={row.runId}
                      productionId={row.productionId}
                      showName={row.productionName}
                      venueName={row.venueName}
                      city={row.city}
                      startDate={row.startDate}
                      endDate={row.endDate}
                      venues={venueChoices}
                    />
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="admin-tour-times-section" aria-labelledby="tour-times-unread">
            <h2 id="tour-times-unread">Booking page could not be read</h2>
            <FlagCards rows={bookingUnreadable} empty="No unreadable booking pages." />
          </section>

          <section className="admin-tour-times-section" aria-labelledby="tour-times-lookalike">
            <h2 id="tour-times-lookalike">Theatre name to check</h2>
            <FlagCards rows={lookalikes} empty="No theatre names to check." />
          </section>

          <section className="admin-tour-times-section" aria-labelledby="tour-times-jump">
            <h2 id="tour-times-jump">Wrong theatre</h2>
            <FlagCards rows={venueJumps} empty="No wrong theatres." />
          </section>

          <section className="admin-tour-times-section" aria-labelledby="tour-times-three">
            <h2 id="tour-times-three">Three show times in one day</h2>
            <FlagCards rows={threeCurtains} empty="No days with three show times." dateCheck />
          </section>

          {query.ok === "checked" ? (
            <p className="admin-banner ok" role="status">
              Marked as checked.
            </p>
          ) : null}
          {query.error === "check" ? (
            <p className="admin-banner error" role="alert">
              Could not mark that stop as checked.
            </p>
          ) : null}

          <p className="admin-footnote admin-tour-times-footer">
            {filledToday} {filledToday === 1 ? "stop" : "stops"} filled automatically
            today · {laterCount} further-out{" "}
            {laterCount === 1 ? "stop" : "stops"} not on sale yet (no action).
          </p>
        </>
      ) : null}
    </main>
  );
}
