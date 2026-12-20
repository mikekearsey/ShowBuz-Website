"use client";

import { useState } from "react";
import { hideFlaggedNightAction, keepFlaggedNightAction } from "@/app/admin/actions";
import { FixReasonForm } from "@/components/admin/FixReasonForm";
import { PasteSource } from "@/components/admin/PasteSource";
import { formatAdminDate, formatLondonTime } from "@/lib/admin/london";
import { reviewReasonLabel } from "@/lib/admin/labels";

export function FlaggedNightRow({
  ids,
  productionId,
  startsAt,
  venueName,
  venueCity,
  reviewReason,
  venueRunId,
  venueId,
  stopStart,
  stopEnd,
  rangeStart,
  rangeEnd,
  count = 1,
}: {
  ids: string[];
  productionId: string;
  startsAt: string;
  venueName: string;
  venueCity: string | null;
  reviewReason: string | null;
  venueRunId: string | null;
  venueId: string | null;
  stopStart: string;
  stopEnd: string;
  rangeStart?: string;
  rangeEnd?: string;
  count?: number;
}) {
  const [hiding, setHiding] = useState(false);
  const where = [venueName, venueCity].filter(Boolean).join(", ");
  const scope = venueRunId ? "venue_run" : "venue";
  const many = count > 1;
  const when = many
    ? `${formatAdminDate(rangeStart)}–${formatAdminDate(rangeEnd)} · ${where} · ${count} curtains`
    : `${formatAdminDate(startsAt)} ${formatLondonTime(startsAt)} · ${where}`;
  const hideQuestion = many
    ? `Hide these ${count} curtains? They stay stored and are marked superseded.`
    : "Hide this curtain? It stays stored and is marked superseded.";

  return (
    <li className="admin-look-night">
      <div className="admin-look-night-main">
        <span>{when}</span>
        <span className="admin-reason">{reviewReasonLabel(reviewReason)}</span>
      </div>
      <div className="admin-inline-actions">
        <FixReasonForm
          action={keepFlaggedNightAction}
          title={many ? `Keep these ${count} curtains` : "Keep"}
          confirmLabel="Keep"
        >
          {ids.map((id) => (
            <input key={id} type="hidden" name="nightId" value={id} />
          ))}
          <input type="hidden" name="productionId" value={productionId} />
          <button type="submit" className="admin-tiny">
            Keep
          </button>
        </FixReasonForm>
        {hiding ? (
          <FixReasonForm
            action={hideFlaggedNightAction}
            title={many ? `Hide these ${count} curtains` : "Hide"}
            confirmLabel="Hide"
            className="admin-hide-confirm"
          >
            {ids.map((id) => (
              <input key={id} type="hidden" name="nightId" value={id} />
            ))}
            <input type="hidden" name="productionId" value={productionId} />
            <p>{hideQuestion}</p>
            <button type="submit" className="admin-compact">
              Hide
            </button>
            <button type="button" className="admin-cancel" onClick={() => setHiding(false)}>
              Cancel
            </button>
          </FixReasonForm>
        ) : (
          <button type="button" className="admin-tiny" onClick={() => setHiding(true)}>
            Hide
          </button>
        )}
        <PasteSource
          collapsed
          scope={scope}
          venueRunId={venueRunId}
          venueId={venueId}
          stop={{
            city: venueCity ?? "",
            venueName,
            startDate: stopStart,
            endDate: stopEnd,
          }}
        />
      </div>
    </li>
  );
}
