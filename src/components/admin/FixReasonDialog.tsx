"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fixReasonsLeading } from "@/lib/admin/fix-reason";

/**
 * Small pop-up asked after an admin presses a scrape-fix action.
 * Title is the action. Why? is the reason pick-list. Notes are optional.
 * Empty reason is stored as other. Same look on every admin screen.
 */
export function FixReasonDialog({
  title,
  confirmLabel,
  defaultReason = "",
  leadReason,
  pending = false,
  onCancel,
  onConfirm,
}: {
  title: string;
  confirmLabel: string;
  defaultReason?: string;
  /** Shown first and selected when defaultReason is empty. */
  leadReason?: string;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: (reason: string, notes: string) => void;
}) {
  const titleId = useId();
  const whyId = useId();
  const notesId = useId();
  const selectRef = useRef<HTMLSelectElement>(null);
  const startReason = defaultReason || leadReason || "";
  const [reason, setReason] = useState(startReason);
  const [notes, setNotes] = useState("");
  const reasons = fixReasonsLeading(leadReason);

  useEffect(() => {
    const before = document.activeElement;
    selectRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      if (before instanceof HTMLElement) before.focus();
    };
  }, [onCancel]);

  return createPortal(
    <div
      className="admin-choice-backdrop"
      role="presentation"
      onClick={() => {
        if (!pending) onCancel();
      }}
    >
      <div
        className="admin-choice-card admin-fix-reason-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        <label className="admin-fix-reason-why" htmlFor={whyId}>
          Why?
          <select
            ref={selectRef}
            id={whyId}
            className="admin-fix-reason-select"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            disabled={pending}
          >
            <option value="">Why?</option>
            {reasons.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="admin-fix-reason-notes-label" htmlFor={notesId}>
          Notes
          <input
            id={notesId}
            type="text"
            maxLength={500}
            className="admin-fix-reason-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            disabled={pending}
          />
        </label>
        <div className="admin-fix-reason-dialog-actions">
          <button
            type="button"
            className="admin-cancel"
            onClick={onCancel}
            disabled={pending}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => onConfirm(reason, notes)}
          >
            {pending ? "Saving…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.querySelector(".admin-app") ?? document.body,
  );
}
