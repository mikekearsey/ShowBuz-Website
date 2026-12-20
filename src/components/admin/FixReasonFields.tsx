"use client";

import { FIX_REASONS } from "@/lib/admin/fix-reason";

/** Compact reason pick-list and one-line notes. Empty reason is stored as other. */
export function FixReasonFields({
  reason,
  notes,
  onReason,
  onNotes,
}: {
  reason?: string;
  notes?: string;
  onReason?: (value: string) => void;
  onNotes?: (value: string) => void;
} = {}) {
  const controlled = typeof onReason === "function";
  return (
    <span className="admin-fix-reason">
      <select
        name="reason"
        aria-label="Reason"
        className="admin-fix-reason-select"
        {...(controlled
          ? { value: reason ?? "", onChange: (event) => onReason?.(event.target.value) }
          : { defaultValue: "" })}
      >
        <option value="">Reason</option>
        {FIX_REASONS.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
      <input
        name="notes"
        type="text"
        maxLength={500}
        placeholder="Notes"
        aria-label="Notes"
        className="admin-fix-reason-notes"
        {...(controlled
          ? { value: notes ?? "", onChange: (event) => onNotes?.(event.target.value) }
          : { defaultValue: "" })}
      />
    </span>
  );
}
