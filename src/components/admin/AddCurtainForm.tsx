"use client";

import { useMemo, useRef, useState, type FormEvent } from "react";
import { AdminChoiceCard } from "@/components/admin/AdminChoiceCard";
import { StayPutForm } from "@/components/admin/StayPutForm";
import { addCurtainAction } from "@/app/admin/actions";
import { londonYmd } from "@/lib/admin/london";

/** One live curtain the Add form can copy town/address from. */
export type AddCurtainVenueHint = {
  venueName: string;
  venueCity: string | null;
  venueAddress: string | null;
  /** ISO starts_at — used to pick the nearest-dated match. */
  startsAt: string;
};

function normVenue(value: string): string {
  return value.trim().toLowerCase();
}

function dayDistance(aYmd: string, bYmd: string): number {
  // YYYY-MM-DD lexicographic order matches calendar order.
  const a = Date.parse(`${aYmd}T12:00:00Z`);
  const b = Date.parse(`${bYmd}T12:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(a - b);
}

function nearestHint(
  hints: AddCurtainVenueHint[],
  venueName: string,
  dateYmd: string,
): AddCurtainVenueHint | null {
  const key = normVenue(venueName);
  if (!key) return null;
  const matches = hints.filter((h) => normVenue(h.venueName) === key);
  if (matches.length === 0) return null;
  if (!dateYmd) return matches[0] ?? null;
  let best = matches[0]!;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const h of matches) {
    const ymd = londonYmd(h.startsAt);
    const dist = dayDistance(ymd, dateYmd);
    if (dist < bestDist) {
      best = h;
      bestDist = dist;
    }
  }
  return best;
}

function sameText(a: string, b: string): boolean {
  return a.trim() === b.trim();
}

/**
 * Resident "Add a curtain" form.
 * Q1: when the theatre name matches another curtain on this show, fill town +
 * address from the nearest-dated one. If the admin then changes a non-blank
 * value, ask "Are you sure?" before submit (Save anyway / Cancel).
 * F3: blank city+address with a match → submit without asking (SQL copies).
 * N1: date change / venue blur only refill when boxes are blank or still hold
 * the last autofilled values — hand edits are kept.
 * F4: switching to a theatre with no hint clears stale town/address; Enter
 * before blur realigns untouched autofill to the current venue (or clears).
 * T3: no "Are you sure?" when the matched theatre's town and address are both
 * blank (nothing real to differ from).
 * T4: Venue box starts empty with the usual theatre as grey placeholder; a
 * blank submit still sends that theatre (same as today's pre-filled value).
 * After a successful Add, date and time clear so Enter twice cannot duplicate.
 * Form-side only — switch OFF/ON server actions unchanged.
 */
export function AddCurtainForm({
  productionId,
  defaultVenueName,
  venueHints,
}: {
  productionId: string;
  defaultVenueName: string;
  venueHints: AddCurtainVenueHint[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  /** After "Save anyway", let the next submit through without re-prompting. */
  const skipConfirmRef = useRef(false);
  // T4: first-render autofill uses the placeholder theatre while the box is blank.
  const initialHint = nearestHint(venueHints, defaultVenueName, "");
  const initialCity = initialHint?.venueCity?.trim() ?? "";
  const initialAddress = initialHint?.venueAddress?.trim() ?? "";
  /** Last values we wrote via autofill — used so hand edits survive date change. */
  const lastAutofillRef = useRef({ city: initialCity, address: initialAddress });
  // T4: empty value + grey placeholder (not real pre-filled text).
  const [venueName, setVenueName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [city, setCity] = useState(initialCity);
  const [address, setAddress] = useState(initialAddress);
  const [askingSure, setAskingSure] = useState(false);

  /** Blank Venue box means the show's usual theatre (placeholder). */
  function effectiveVenueName(): string {
    return venueName.trim() || defaultVenueName;
  }

  const match = useMemo(
    () => nearestHint(venueHints, venueName.trim() || defaultVenueName, date),
    [venueHints, venueName, defaultVenueName, date],
  );

  /** Fill from a hint, or clear both boxes when there is no match (F4). */
  function applyFill(hint: AddCurtainVenueHint | null) {
    const nextCity = hint?.venueCity?.trim() ?? "";
    const nextAddress = hint?.venueAddress?.trim() ?? "";
    setCity(nextCity);
    setAddress(nextAddress);
    lastAutofillRef.current = { city: nextCity, address: nextAddress };
  }

  /** Refill only when both boxes are blank or still equal the last autofill. */
  function shouldRefill(): boolean {
    const last = lastAutofillRef.current;
    const cityOk = !city.trim() || sameText(city, last.city);
    const addressOk = !address.trim() || sameText(address, last.address);
    return cityOk && addressOk;
  }

  function expectedFromMatch(): { city: string; address: string } {
    return {
      city: match?.venueCity?.trim() ?? "",
      address: match?.venueAddress?.trim() ?? "",
    };
  }

  function onVenueBlur() {
    if (!shouldRefill()) return;
    applyFill(nearestHint(venueHints, effectiveVenueName(), date));
  }

  function onDateChange(next: string) {
    setDate(next);
    if (!shouldRefill()) return;
    applyFill(nearestHint(venueHints, effectiveVenueName(), next));
  }

  /**
   * Ask only when a non-blank typed value differs from the match.
   * Blank boxes with a match are fine — SQL blank fallback copies them (F3).
   * T3: blank match town+address → nothing to differ from, so never ask.
   */
  function needsConfirm(): boolean {
    if (!match) return false;
    const expect = expectedFromMatch();
    if (!expect.city && !expect.address) return false;
    const cityDiffers = city.trim() !== "" && !sameText(city, expect.city);
    const addressDiffers =
      address.trim() !== "" && !sameText(address, expect.address);
    return cityDiffers || addressDiffers;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (skipConfirmRef.current) {
      skipConfirmRef.current = false;
      return;
    }
    // F4: boxes still hold a previous theatre's autofill (or blank vs match).
    // Realign to the current venue before confirm / submit. setTimeout(0) so
    // React has painted the controlled inputs before requestSubmit reads them.
    if (shouldRefill()) {
      const expect = expectedFromMatch();
      if (!sameText(city, expect.city) || !sameText(address, expect.address)) {
        event.preventDefault();
        applyFill(match);
        skipConfirmRef.current = true;
        setTimeout(() => formRef.current?.requestSubmit(), 0);
        return;
      }
    }
    // Enter before blur: city+address still blank but match exists → submit
    // as-is (SQL copies). Do not show a false "Are you sure?".
    if (match && !city.trim() && !address.trim()) {
      return;
    }
    if (!needsConfirm()) return;
    event.preventDefault();
    setAskingSure(true);
  }

  const theatreLabel = effectiveVenueName() || "this theatre";
  // T4: blank visible box still posts the placeholder theatre (today's value).
  const submittedVenueName = effectiveVenueName();

  return (
    <>
      <StayPutForm
        ref={formRef}
        action={addCurtainAction}
        className="admin-form row"
        onSubmit={onSubmit}
        onDone={() => {
          // After a successful Add the form stays put (calendar round). Clear
          // date + time so pressing Enter again cannot add a duplicate.
          setDate("");
          setTime("");
        }}
      >
        <input type="hidden" name="productionId" value={productionId} />
        <input type="hidden" name="venueName" value={submittedVenueName} />
        <label>
          Date
          <input
            type="date"
            name="date"
            required
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
          />
        </label>
        <label>
          Time
          <input
            type="time"
            name="time"
            required
            value={time}
            onChange={(e) => setTime(e.target.value)}
          />
        </label>
        <label>
          Venue (optional)
          <input
            type="text"
            value={venueName}
            placeholder={defaultVenueName || undefined}
            onChange={(e) => setVenueName(e.target.value)}
            onBlur={onVenueBlur}
          />
        </label>
        <label>
          City
          <input
            type="text"
            name="venueCity"
            value={city}
            onChange={(e) => setCity(e.target.value)}
          />
        </label>
        <label className="wide">
          Address
          <input
            type="text"
            name="venueAddress"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <button type="submit">Add curtain</button>
      </StayPutForm>

      {askingSure ? (
        <AdminChoiceCard
          title={`Are you sure? This curtain's town or address will be different from the show's other curtains at ${theatreLabel}.`}
          choices={[
            { id: "save", label: "Save anyway" },
            { id: "cancel", label: "Cancel", cancel: true },
          ]}
          onChoose={() => {
            setAskingSure(false);
            skipConfirmRef.current = true;
            queueMicrotask(() => formRef.current?.requestSubmit());
          }}
          onClose={() => setAskingSure(false)}
        />
      ) : null}
    </>
  );
}
