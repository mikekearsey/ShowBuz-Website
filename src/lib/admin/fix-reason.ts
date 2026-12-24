/** Pick-list reasons stored on catalog_scrape_fix_log. Empty = other. */
export const FIX_REASONS = [
  { id: "wrong year", label: "Wrong year" },
  { id: "wrong venue", label: "Wrong venue" },
  { id: "wrong town", label: "Wrong town" },
  { id: "wrong time", label: "Wrong time" },
  { id: "duplicate", label: "Duplicate" },
  { id: "missing stop", label: "Missing stop" },
  { id: "false alarm", label: "False alarm – nothing changed" },
  { id: "no show", label: "No show" },
  { id: "other", label: "Other" },
] as const;

export type FixReason = (typeof FIX_REASONS)[number]["id"];

export function parseFixReason(value: unknown): FixReason {
  const raw = String(value ?? "")
    .trim()
    .toLowerCase()
    .replaceAll("_", " ");
  return FIX_REASONS.some((item) => item.id === raw) ? (raw as FixReason) : "other";
}

export function parseFixNotes(value: unknown): string {
  return String(value ?? "")
    .trim()
    .slice(0, 500);
}

export function fixReasonFromForm(formData: FormData): {
  reason: FixReason;
  notes: string;
} {
  return {
    reason: parseFixReason(formData.get("reason")),
    notes: parseFixNotes(formData.get("notes")),
  };
}

/** Put one reason first in the pick-list, e.g. No show when removing a curtain. */
export function fixReasonsLeading(lead?: string | null) {
  if (!lead) return FIX_REASONS;
  const first = FIX_REASONS.find((item) => item.id === lead);
  if (!first) return FIX_REASONS;
  return [first, ...FIX_REASONS.filter((item) => item.id !== lead)];
}
