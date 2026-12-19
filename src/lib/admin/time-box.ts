/**
 * Format a Tour times clock box as the admin types.
 * Digits only, max 4. The colon is inserted while typing, never forced back
 * after a delete. A typed or pasted colon / dot is kept.
 */

function digitsOf(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 4);
}

function padHourMinute(hour: string, minute: string): string {
  const hh = hour.length === 1 ? hour.padStart(2, "0") : hour;
  return `${hh}:${minute}`;
}

/** Paste or a typed colon / dot: 19:30, 1930, 19.30, 7:30. */
function fromSeparated(raw: string): string | null {
  const match = /^(\d{1,2})[:.](\d{0,2})$/.exec(raw.trim());
  if (!match) return null;
  const hour = match[1];
  const minute = match[2];
  if (hour.length === 1 && minute.length === 2) return padHourMinute(hour, minute);
  if (hour.length === 2 && minute.length === 2) return `${hour}:${minute}`;
  return `${hour}:${minute}`;
}

export function formatTimeBoxInput(next: string, previous: string): string {
  const deleting = next.length < previous.length;
  const separated = fromSeparated(next);
  if (separated != null && !deleting) return separated;
  if (separated != null && deleting) {
    // Keep what is left. Do not pad or put a deleted colon back.
    return next;
  }

  const digits = digitsOf(next);
  if (digits.length === 0) return "";

  if (deleting) {
    if (!next.includes(":") && !next.includes(".")) return digits;
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}:${digits.slice(2)}`;
  }

  if (digits.length <= 1) return digits;
  if (digits.length === 2) return `${digits}:`;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}
