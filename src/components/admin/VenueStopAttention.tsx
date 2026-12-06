import { PasteSource } from "@/components/admin/PasteSource";
import type { CatalogVenueRun } from "@/lib/admin/catalog";
import {
  httpsUrl,
  reviewReasonLabel,
  stopNeedsSource,
  stopStatusLabel,
  timesSourceLabel,
} from "@/lib/admin/labels";
import type { VenueProblem } from "@/lib/admin/venue-problems";

function linkOrNull(value: string | null | undefined, label: string) {
  const href = value ? httpsUrl(value) : null;
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

/**
 * When a venue is picked: plain-word problems (if any), plus the Stops-table
 * tools that used to live only in TourStops (status, links, paste-source).
 */
export function VenueStopAttention({
  productionId,
  run,
  problems,
}: {
  productionId: string;
  run: CatalogVenueRun;
  problems: VenueProblem[];
}) {
  const needsSource = stopNeedsSource(run);
  const book = run.book_url || run.ticket_url;
  const bookLink = linkOrNull(book, "Book");
  const timesLink = linkOrNull(run.times_url, "Times");
  const status = stopStatusLabel(run);
  const timesFrom = timesSourceLabel(run.times_source);
  const showReview =
    Boolean(run.review_reason) &&
    run.review_reason !== "duplicate_of" &&
    run.review_reason !== "admin_removed";
  const showBookingHost =
    run.times_status === "unsupported" && Boolean(run.booking_host?.trim());
  const showMeta =
    status !== "—" ||
    showReview ||
    showBookingHost ||
    timesFrom !== "—" ||
    Boolean(bookLink || timesLink);
  const showPaste = needsSource && !run.id.startsWith("perf:");
  const showPerfNote = needsSource && run.id.startsWith("perf:");

  if (
    problems.length === 0 &&
    !showMeta &&
    !showPaste &&
    !showPerfNote
  ) {
    return null;
  }

  return (
    <section className="admin-venue-attention" aria-label="Venue attention">
      {problems.length > 0 ? (
        <ul className="admin-venue-attention-problems">
          {problems.map((problem) => (
            <li key={problem.kind}>{problem.message}</li>
          ))}
        </ul>
      ) : null}

      {showMeta ? (
        <div className="admin-venue-attention-meta">
          {status !== "—" ? (
            <span className={statusClass(run.times_status)}>{status}</span>
          ) : null}
          {showReview ? (
            <span className="admin-source-label">
              {reviewReasonLabel(run.review_reason)}
            </span>
          ) : null}
          {showBookingHost ? (
            <span className="admin-source-label">
              Booking site {run.booking_host}
            </span>
          ) : null}
          {timesFrom !== "—" ? (
            <span className="admin-source-label">Times from {timesFrom}</span>
          ) : null}
          {bookLink || timesLink ? (
            <span className="admin-venue-attention-links">
              {bookLink}
              {bookLink && timesLink ? " · " : null}
              {timesLink}
            </span>
          ) : null}
        </div>
      ) : null}

      {showPaste ? (
        <PasteSource
          scope="venue_run"
          venueRunId={run.id}
          productionId={productionId}
          stop={{
            city: run.city ?? "",
            venueName: run.venue_name,
            startDate: run.start_date,
            endDate: run.end_date,
          }}
        />
      ) : null}
      {showPerfNote ? (
        <p className="admin-source-label">
          No saved stop row yet, so a source page cannot be attached.
        </p>
      ) : null}
    </section>
  );
}

function statusClass(status: string | null | undefined): string {
  if (status === "timed") return "admin-status ok";
  if (status === "tbc" || status === "unsupported") return "admin-status pending";
  return "admin-status";
}
