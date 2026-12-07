import Link from "next/link";
import { logoutAction } from "../actions";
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

export default async function AdminTourTimesPage() {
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
  const tourTimesCount =
    snapshot.available ? snapshot.needsTimes.length : null;

  const needs = snapshot.available ? snapshot.needsTimes : [];
  const disagrees = snapshot.available ? snapshot.robotDisagrees : [];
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
          <h1>Tour times</h1>
          <p className="admin-lead">
            Type in curtain times for tour stops the robot cannot read. Use the
            stop&apos;s local time (labelled when it is not London). Never guess —
            only what the box office shows.
          </p>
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
                  <TourTimesStopCard
                    key={stop.runId}
                    stop={stop}
                    venues={venueChoices}
                    waitingForSave={waitingRunIds.has(stop.runId)}
                    waitingDraftTimes={waitingDraftByRun.get(stop.runId)}
                    draftBoxSource={waitingBoxByRun.get(stop.runId)}
                  />
                ))}
              </div>
            )}
          </section>

          <section
            className="admin-tour-times-section"
            aria-labelledby="tour-times-disagree"
          >
            <h2 id="tour-times-disagree">Robot sees different times</h2>
            <p className="admin-footnote">
              Only the curtains whose times disagree. Matching clocks are left off the list.
            </p>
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
