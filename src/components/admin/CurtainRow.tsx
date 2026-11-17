"use client";

import { useRef, useState } from "react";
import {
  deleteCurtainAction,
  editCurtainTimeAction,
} from "@/app/admin/actions";
import { AdminChoiceCard } from "@/components/admin/AdminChoiceCard";
import { StayPutForm } from "@/components/admin/StayPutForm";
import { CircleX } from "@/components/icons/CircleX";
import { Pencil } from "@/components/icons/Pencil";
import {
  formatCurtainRemoveWhen,
  formatLondonTime,
} from "@/lib/admin/london";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function asHhMm(value: string): string {
  const trimmed = value.trim();
  if (TIME_RE.test(trimmed)) return trimmed;
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(trimmed);
  return match ? `${match[1]}:${match[2]}` : trimmed;
}

export function CurtainRow({
  productionId,
  curtainId,
  startsAt,
  locked,
  isFuture,
  returnMonth,
  returnVenue,
  draftTag,
  draftMode,
  clientKey,
}: {
  productionId: string;
  curtainId: string;
  startsAt: string;
  locked: boolean;
  /** Server-computed: curtain starts after "now" (Edit time only for these). */
  isFuture: boolean;
  /** Month (YYYY-MM) and picked stop to come back to after Remove / Edit. */
  returnMonth?: string;
  returnVenue?: string | null;
  /** Waiting-list tag while schedule_change_admin_draft is ON. */
  draftTag?: string | null;
  /** True when the show is in draft mode (switch ON) — Edit-time caption. */
  draftMode?: boolean;
  /** Pending Add identity — Remove nets the draft item away. */
  clientKey?: string | null;
}) {
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftTime, setDraftTime] = useState(() => formatLondonTime(startsAt));
  const [askingSave, setAskingSave] = useState(false);
  const editFormRef = useRef<HTMLFormElement>(null);

  const clock = formatLondonTime(startsAt);
  const when = formatCurtainRemoveWhen(startsAt);
  const removePhrase = `Remove ${when.time} on ${when.date}`;
  const editPhrase = `Edit time, ${when.time} on ${when.date}`;
  const pendingAdd = Boolean(clientKey);
  const canEdit = isFuture && !confirmingRemove && !pendingAdd;

  // The page no longer reloads from the top after Save / Remove, so this row
  // can still be on screen: close its box once the action has answered.
  function closeBoxes() {
    setEditing(false);
    setConfirmingRemove(false);
  }

  function openEdit() {
    setConfirmingRemove(false);
    setDraftTime(formatLondonTime(startsAt));
    setEditing(true);
  }

  function cancelEdit() {
    setAskingSave(false);
    setEditing(false);
    setDraftTime(formatLondonTime(startsAt));
  }

  function requestSave() {
    const next = asHhMm(draftTime);
    if (!TIME_RE.test(next)) return;
    setDraftTime(next);
    setAskingSave(true);
  }

  const confirmCaption = draftMode
    ? "This adds a waiting change. Nothing changes for players until you Save."
    : "This moves the curtain in every player's diary. Dep bookings and day offs stay on it. Players are not messaged yet.";

  return (
    <div
      className={`admin-curtain${locked ? " locked" : ""}${
        confirmingRemove || editing ? " confirming" : ""
      }${draftTag ? " draft" : ""}${pendingAdd ? " draft-add" : ""}`}
    >
      <div className="admin-curtain-row">
        {editing ? (
          <input
            type="time"
            name="newTimeDisplay"
            className="admin-curtain-time-input"
            aria-label="New curtain time"
            value={draftTime}
            step={60}
            required
            onChange={(event) => setDraftTime(asHhMm(event.target.value))}
          />
        ) : (
          <span className="admin-curtain-time">{clock}</span>
        )}
        {confirmingRemove || editing ? null : (
          <div className="admin-curtain-tools">
            {canEdit ? (
              <button
                type="button"
                className="admin-curtain-edit"
                aria-label={editPhrase}
                title="Edit time"
                onClick={openEdit}
              >
                <Pencil />
              </button>
            ) : null}
            <button
              type="button"
              className="admin-curtain-x"
              aria-label={removePhrase}
              title="Remove"
              onClick={() => {
                setEditing(false);
                setConfirmingRemove(true);
              }}
            >
              <CircleX />
            </button>
          </div>
        )}
      </div>

      {draftTag ? (
        <span className="admin-curtain-draft-tag">{draftTag}</span>
      ) : null}

      {editing ? (
        <div className="admin-curtain-confirm" role="group" aria-label="Edit time">
          <div className="admin-curtain-confirm-actions">
            <StayPutForm
              ref={editFormRef}
              action={editCurtainTimeAction}
              onDone={closeBoxes}
              className="admin-curtain-confirm-form"
            >
              <input type="hidden" name="productionId" value={productionId} />
              <input type="hidden" name="curtainId" value={curtainId} />
              <input type="hidden" name="newTime" value={asHhMm(draftTime)} />
              {returnMonth ? (
                <input type="hidden" name="month" value={returnMonth} />
              ) : null}
              {returnVenue ? (
                <input type="hidden" name="venue" value={returnVenue} />
              ) : null}
              <button
                type="button"
                className="admin-curtain-remove-pill"
                disabled={!TIME_RE.test(draftTime.trim())}
                onClick={requestSave}
              >
                Save
              </button>
            </StayPutForm>
            <button
              type="button"
              className="admin-curtain-cancel"
              onClick={cancelEdit}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {confirmingRemove ? (
        <div className="admin-curtain-confirm" role="group" aria-label={removePhrase}>
          <p className="admin-curtain-confirm-q">{removePhrase}?</p>
          <div className="admin-curtain-confirm-actions">
            <StayPutForm
              action={deleteCurtainAction}
              onDone={closeBoxes}
              className="admin-curtain-confirm-form"
            >
              <input type="hidden" name="productionId" value={productionId} />
              <input type="hidden" name="curtainId" value={curtainId} />
              {clientKey ? (
                <input type="hidden" name="clientKey" value={clientKey} />
              ) : null}
              {returnMonth ? <input type="hidden" name="month" value={returnMonth} /> : null}
              {returnVenue ? <input type="hidden" name="venue" value={returnVenue} /> : null}
              <button type="submit" className="admin-curtain-remove-pill">
                Remove
              </button>
            </StayPutForm>
            <button
              type="button"
              className="admin-curtain-cancel"
              onClick={() => setConfirmingRemove(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {askingSave ? (
        <AdminChoiceCard
          title={`Move ${when.date} ${clock} → ${draftTime.trim()}?`}
          caption={confirmCaption}
          choices={[
            { id: "save", label: "Save" },
            { id: "cancel", label: "Cancel", cancel: true },
          ]}
          onChoose={() => {
            setAskingSave(false);
            editFormRef.current?.requestSubmit();
          }}
          onClose={() => setAskingSave(false)}
        />
      ) : null}
    </div>
  );
}
