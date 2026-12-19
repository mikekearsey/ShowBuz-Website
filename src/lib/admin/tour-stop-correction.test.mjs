import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ADD_WEEK_DATES_REQUIRED,
  ADD_WEEK_END_BEFORE_START,
  CURTAIN_SAVE_NEEDS_ONE,
  addWeekDateError,
  stopDateChangeError,
  sameTheatreMergeConfirm,
  previewTourStopDatesFromRpc,
  mergeConfirmFromPreview,
  confirmStopSentence,
  curtainSaveNeedsOneError,
  depBookingBlockMessage,
  editWeekButtonLabel,
  filterVenueChoices,
  formatStopActionLine,
  isHiddenTourStop,
  previewFromRpc,
  removalBlockedByDepBookings,
  stopEditWaitsForSend,
} from "./tour-stop-correction.ts";

describe("tour stop correction", () => {
  it("changing dates refuses an end before the start, and leaves overlap to the database", () => {
    assert.equal(stopDateChangeError("2028-02-07", "2028-02-06", []), ADD_WEEK_END_BEFORE_START);
    assert.equal(
      stopDateChangeError("2028-02-07", "2028-02-12", [
        { startDate: "2028-02-14", endDate: "2028-02-19" },
      ]),
      null,
    );
    assert.equal(
      stopDateChangeError("2028-02-07", "2028-02-16", [
        { startDate: "2028-02-14", endDate: "2028-02-19" },
      ]),
      null,
    );
  });

  it("same-theatre overlap is allowed, hidden stops are ignored, another theatre is not refused here", () => {
    const plymouth = { venueName: "Theatre Royal", city: "Plymouth" };
    assert.equal(
      stopDateChangeError(
        "2027-01-12",
        "2027-01-17",
        [{
          startDate: "2027-01-12",
          endDate: "2027-01-30",
          venueName: "Theatre Royal",
          city: "Plymouth",
        }],
        plymouth,
      ),
      null,
    );
    assert.equal(
      stopDateChangeError(
        "2027-01-12",
        "2027-01-17",
        [{
          startDate: "2027-01-12",
          endDate: "2027-01-30",
          venueName: "Theatre Royal",
          city: "Plymouth",
          reviewReason: "admin_removed",
        }],
        plymouth,
      ),
      null,
    );
    assert.equal(
      stopDateChangeError(
        "2027-01-12",
        "2027-01-17",
        [{
          startDate: "2027-01-12",
          endDate: "2027-01-16",
          venueName: "Theatre Royal",
          city: "Norwich",
        }],
        plymouth,
      ),
      null,
    );
    assert.equal(
      sameTheatreMergeConfirm(
        "2027-01-12",
        "2027-01-17",
        [{
          startDate: "2027-01-12",
          endDate: "2027-01-30",
          venueName: "Theatre Royal",
          city: "Plymouth",
        }],
        plymouth,
      ),
      "This will also remove the other Plymouth week (12–30 Jan 2027). OK?",
    );
    assert.equal(
      sameTheatreMergeConfirm(
        "2027-01-12",
        "2027-01-17",
        [{
          startDate: "2027-01-12",
          endDate: "2027-01-30",
          venueName: "Theatre Royal",
          city: "",
        }],
        plymouth,
      ),
      "This will also remove the other Plymouth week (12–30 Jan 2027). OK?",
    );
    const preview = previewTourStopDatesFromRpc({
      ok: true,
      merge_weeks: [{
        venue_name: "Theatre Royal Plymouth",
        city: "Plymouth",
        start_date: "2027-01-12",
        end_date: "2027-01-30",
      }],
      clash: null,
    });
    assert.ok(preview);
    assert.equal(
      mergeConfirmFromPreview(preview, plymouth),
      "This will also remove the other Plymouth week (12–30 Jan 2027). OK?",
    );
  });

  it("adding a week needs a start and an end, and the end is not earlier", () => {
    assert.equal(addWeekDateError("", "2027-01-16"), ADD_WEEK_DATES_REQUIRED);
    assert.equal(addWeekDateError("2027-01-16", "2027-01-06"), ADD_WEEK_END_BEFORE_START);
    assert.equal(addWeekDateError("2027-01-06", "2027-01-16"), null);
    assert.equal(addWeekDateError("2026-12-08", "2026-12-08"), null);
  });

  it("a normal save still needs one curtain", () => {
    assert.equal(curtainSaveNeedsOneError(0), CURTAIN_SAVE_NEEDS_ONE);
    assert.equal(curtainSaveNeedsOneError(0), "Add at least one curtain time.");
    assert.equal(curtainSaveNeedsOneError(1), null);
  });

  it("a dep booking blocks removal", () => {
    assert.equal(removalBlockedByDepBookings(0), false);
    assert.equal(removalBlockedByDepBookings(1), true);
    assert.match(depBookingBlockMessage(1), /1 dep booking/);
    assert.match(depBookingBlockMessage(2), /2 dep bookings/);
    assert.match(depBookingBlockMessage(1), /Nothing was changed/);
  });

  it("the draft switch waits for Save changes and send", () => {
    assert.equal(stopEditWaitsForSend(true), true);
    assert.equal(stopEditWaitsForSend(false), false);
  });

  it("hides a removed stop and a duplicate, and leaves a live stop", () => {
    assert.equal(isHiddenTourStop("admin_removed"), true);
    assert.equal(isHiddenTourStop("duplicate_of"), true);
    assert.equal(isHiddenTourStop(null), false);
    assert.equal(isHiddenTourStop("year_corrected"), false);
  });

  it("the confirm sentence names the show, theatre, dates, and counts", () => {
    const sentence = confirmStopSentence({
      showName: "Cats",
      venueName: "Birmingham Hippodrome",
      city: "Birmingham",
      dateRange: "24–28 Nov 2026",
      curtainCount: 5,
      diaryCount: 2,
      depBookingCount: 0,
      fixerDiaryCount: 1,
    });
    assert.match(sentence, /Cats/);
    assert.match(sentence, /Birmingham Hippodrome/);
    assert.match(sentence, /24–28 Nov 2026/);
    assert.match(sentence, /5 curtains/);
    assert.match(sentence, /2 chair diaries/);
    assert.match(sentence, /0 dep bookings/);
    assert.match(sentence, /fixer/);
  });

  it("reads the confirm counts from the database reply", () => {
    const preview = previewFromRpc({
      show_name: "Cats",
      venue_name: "Birmingham Hippodrome",
      city: "Birmingham",
      start_date: "2026-11-24",
      end_date: "2026-11-28",
      curtain_count: 5,
      diary_count: 2,
      dep_booking_count: 1,
      fixer_diary_count: 0,
      blocked: true,
    });
    assert.ok(preview);
    assert.equal(preview.blocked, true);
    assert.equal(preview.depBookingCount, 1);
    assert.equal(previewFromRpc(null), null);
  });

  it("searches the theatre list", () => {
    const venues = [
      { id: "1", venueName: "Birmingham Hippodrome", city: "Birmingham" },
      { id: "2", venueName: "Bristol Hippodrome", city: "Bristol" },
      { id: "3", venueName: "Theatre Royal", city: "Norwich" },
    ];
    const hit = filterVenueChoices(venues, "bristol");
    assert.deepEqual(hit.map((venue) => venue.id), ["2"]);
    assert.equal(filterVenueChoices(venues, "", 2).length, 2);
  });

  it("waiting-list lines for remove, move, and restore", () => {
    assert.equal(
      formatStopActionLine({
        action: "remove_stop",
        venueName: "Birmingham Hippodrome",
        city: "Birmingham",
      }),
      "Waiting to remove Birmingham Hippodrome",
    );
    assert.match(
      formatStopActionLine({
        action: "change_venue",
        venueName: "Birmingham Hippodrome",
        city: "Birmingham",
        targetVenueName: "Bristol Hippodrome",
        targetCity: "Bristol",
      }),
      /Waiting to move Birmingham Hippodrome to Bristol Hippodrome/,
    );
    assert.match(
      formatStopActionLine({ action: "restore_stop", venueName: "Theatre Royal", city: "Norwich" }),
      /Waiting to put Theatre Royal, Norwich back/,
    );
  });

  it("Edit button names the theatre and the week", () => {
    assert.equal(
      editWeekButtonLabel({
        venueName: "Sunderland Empire",
        city: "Sunderland",
        startDate: "2026-08-13",
        endDate: "2026-08-22",
      }),
      "Edit Sunderland Empire 13–22 Aug 2026",
    );
    assert.equal(
      editWeekButtonLabel({
        venueName: "Theatre Royal",
        city: "Norwich",
        startDate: "2026-12-28",
        endDate: "2027-01-03",
      }),
      "Edit Theatre Royal, Norwich 28 Dec 2026–3 Jan 2027",
    );
  });
});
