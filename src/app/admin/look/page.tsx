import Link from "next/link";
import { logoutAction } from "../actions";
import { AdminKindTabs } from "@/components/admin/AdminKindTabs";
import { FlaggedNightRow } from "@/components/admin/FlaggedNightRow";
import { requireAdminAccess } from "@/lib/admin/admin-access";
import { loadCatalogReview } from "@/lib/admin/catalog-review";
import { loadFlaggedNights } from "@/lib/admin/coverage";
import { groupFlaggedNights, type FlaggedGroup } from "@/lib/admin/flagged-groups";
import { loadTourTimesTabCount } from "@/lib/admin/tour-times";

function groupByShow(rows: FlaggedGroup[]): Array<{
  productionId: string;
  productionName: string;
  rows: FlaggedGroup[];
}> {
  const groups = new Map<string, { productionId: string; productionName: string; rows: FlaggedGroup[] }>();
  for (const row of rows) {
    const group = groups.get(row.productionId) ?? {
      productionId: row.productionId,
      productionName: row.productionName,
      rows: [],
    };
    group.rows.push(row);
    groups.set(row.productionId, group);
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.rows[0].rangeStart.localeCompare(b.rows[0].rangeStart) ||
      a.productionName.localeCompare(b.productionName),
  );
}

export default async function NeedsALookPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { email } = await requireAdminAccess();

  const query = await searchParams;
  let snapshot: Awaited<ReturnType<typeof loadFlaggedNights>>;
  let failed = false;
  try {
    snapshot = await loadFlaggedNights();
  } catch {
    failed = true;
    snapshot = { available: false, nights: [] };
  }
  const groups = groupByShow(groupFlaggedNights(snapshot.nights));
  const review = await loadCatalogReview().catch(() => null);
  const reviewCount = review && review.available && review.rpc ? review.queue.length : null;
  const tourTimesCount = await loadTourTimesTabCount();

  return (
    <main>
      <header className="admin-top">
        <div>
          <p className="admin-kicker">ShowBuz Admin</p>
          <h1>Needs a look</h1>
          <p className="admin-lead">
            Flagged curtains, grouped by tour. A show date that sits outside the
            tour&apos;s weeks, and a week listed in two towns, are one row per
            week with a count. Keep leaves them visible. Hide marks them
            superseded. Nothing on this page is deleted.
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
          active="look"
          reviewCount={reviewCount}
          tourTimesCount={tourTimesCount}
          residentHref="/admin/resident"
          touringHref="/admin/touring"
        />
      </div>

      {query.ok === "keep" ? (
        <p className="admin-banner ok" role="status">
          Curtain kept.
        </p>
      ) : null}
      {query.ok === "hide" ? (
        <p className="admin-banner ok" role="status">
          Curtain hidden. The row is still stored.
        </p>
      ) : null}
      {query.error === "keep" ? (
        <p className="admin-banner error" role="alert">
          Could not keep that curtain.
        </p>
      ) : null}
      {query.error === "hide" ? (
        <p className="admin-banner error" role="alert">
          Could not hide that curtain.
        </p>
      ) : null}

      {failed ? (
        <p className="admin-banner error" role="alert">
          Could not load flagged curtains.
        </p>
      ) : null}
      {!failed && !snapshot.available ? (
        <p className="admin-footnote">Flagged curtains are not available on this server yet.</p>
      ) : null}
      {!failed && snapshot.available && groups.length === 0 ? (
        <p className="admin-footnote">No curtains need a look.</p>
      ) : null}

      <div className="admin-look-list">
        {groups.map((group) => (
          <section key={group.productionId} className="admin-look-group">
            <h2>
              <Link href={`/admin/shows/${group.productionId}`}>{group.productionName}</Link>
            </h2>
            <ul>
              {group.rows.map((row) => (
                <FlaggedNightRow
                  key={row.key}
                  ids={row.nights.map((night) => night.id)}
                  productionId={row.productionId}
                  startsAt={row.nights[0].startsAt}
                  venueName={row.venueName}
                  venueCity={row.venueCity}
                  reviewReason={row.reviewReason}
                  venueRunId={row.venueRunId}
                  venueId={row.venueId}
                  stopStart={row.stopStart}
                  stopEnd={row.stopEnd}
                  rangeStart={row.rangeStart}
                  rangeEnd={row.rangeEnd}
                  count={row.nights.length}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
