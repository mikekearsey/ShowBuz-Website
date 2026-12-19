import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { splitAttentionRows, TOUR_ATTENTION_GROUPS } from "./tour-times-format.ts";
import {
  formatCurtainPreview,
  formatCurtainPreviewFull,
  formatRunDayLabel,
  formatStopDateRangeWithYear,
  futureCurtainDisagreement,
  londonCalendarDate,
} from "./tour-times-format.ts";

describe("tour times dates", () => {
  it("names the full date on a disagreement, and keeps same-day clocks together", () => {
    const line = formatCurtainPreviewFull([
      { date: "2026-12-03", time: "19:30" },
      { date: "2026-12-02", time: "19:30" },
      { date: "2026-12-03", time: "14:30" },
    ]);
    assert.equal(
      line,
      "3 curtains: Wed 2 Dec 2026 19:30 · Thu 3 Dec 2026 14:30, 19:30",
    );
  });

  it("puts the year on the stop's date range", () => {
    assert.equal(
      formatStopDateRangeWithYear("2027-11-17", "2027-12-31"),
      "Wed 17 Nov 2027 – Fri 31 Dec 2027",
    );
    assert.equal(formatStopDateRangeWithYear("2026-12-02", "2026-12-02"), "Wed 2 Dec 2026");
  });

  it("leaves the short weekday preview used by the type-in cards alone", () => {
    assert.equal(formatRunDayLabel("2026-12-02"), "Wed 2 Dec");
    assert.equal(
      formatCurtainPreview([
        { date: "2026-12-02", time: "19:30" },
        { date: "2026-12-03", time: "14:30" },
        { date: "2026-12-03", time: "19:30" },
      ]),
      "3 curtains: Wed 19:30 · Thu 14:30, 19:30",
    );
  });

  it("uses the London calendar date, including when London is an hour ahead", () => {
    assert.equal(londonCalendarDate(new Date("2026-12-06T23:30:00Z")), "2026-12-06");
    assert.equal(londonCalendarDate(new Date("2026-12-07T00:30:00Z")), "2026-12-07");
    assert.equal(londonCalendarDate(new Date("2026-07-07T23:30:00Z")), "2026-07-08");
  });

  it("leaves curtains before today out of both lists, and drops a stop that then agrees", () => {
    const pastAndMatching = futureCurtainDisagreement(
      [
        { date: "2026-12-02", time: "19:30" },
        { date: "2026-12-03", time: "14:30" },
        { date: "2026-12-03", time: "19:30" },
        { date: "2026-12-10", time: "19:30" },
      ],
      [{ date: "2026-12-10", time: "19:30" }],
      "2026-12-07",
    );
    assert.equal(pastAndMatching, null);

    const stillWrong = futureCurtainDisagreement(
      [
        { date: "2026-12-02", time: "19:30" },
        { date: "2026-12-10", time: "14:30" },
      ],
      [{ date: "2026-12-10", time: "19:30" }],
      "2026-12-07",
    );
    assert.deepEqual(stillWrong, {
      adminTimes: [{ date: "2026-12-10", time: "14:30" }],
      scrapedTimes: [{ date: "2026-12-10", time: "19:30" }],
    });

    const todayStays = futureCurtainDisagreement(
      [{ date: "2026-12-07", time: "19:30" }],
      [],
      "2026-12-07",
    );
    assert.deepEqual(todayStays, {
      adminTimes: [{ date: "2026-12-07", time: "19:30" }],
      scrapedTimes: [],
    });
  });
});

const SHARED_ATTENTION_LINE =
  "1 need times · 1 robot disagrees · 1 official time has changed · 2 later than 8 weeks · 0 filled automatically today · 1 theatre name to check · 1 wrong theatre · 1 booking page could not be read · 1 day has 3 show times";

describe("tour times list matches the daily email", () => {
  it("keeps every group the email counts, including a disagreement that is already past", () => {
    assert.deepEqual(
      [...TOUR_ATTENTION_GROUPS],
      ["needs_times", "robot_disagrees", "official_changed", "lookalike", "venue_jump", "booking_unreadable", "three_curtains"],
    );
    const row = (group, extra = {}) => ({
      group,
      run_id: "11111111-1111-1111-1111-111111111111",
      production_id: "22222222-2222-2222-2222-222222222222",
      production_name: "Dog Man",
      venue_name: "Festival Theatre",
      city: "Malvern",
      start_date: "2026-12-01",
      end_date: "2026-12-01",
      box_office_url: null,
      reason: group,
      nights: [],
      admin_times: [{ date: "2026-12-01", time: "19:30" }],
      scraped_times: [{ date: "2026-12-01", time: "14:30" }],
      source_url: null,
      later_count: null,
      filled_today: null,
      time_zone: "Europe/London",
      ...extra,
    });
    const snap = splitAttentionRows(
      [
        row("needs_times"),
        row("robot_disagrees"),
        row("official_changed"),
        row("lookalike"),
        row("venue_jump"),
        row("booking_unreadable"),
        row("three_curtains"),
        row("summary", { run_id: null, production_id: null, later_count: 2, filled_today: 0 }),
      ],
      "2026-12-07",
    );
    assert.equal(snap.needsTimes.length, 1);
    assert.equal(snap.robotDisagrees.length, 1);
    assert.equal(snap.officialChanged.length, 1);
    assert.equal(snap.lookalikes.length, 1);
    assert.equal(snap.venueJumps.length, 1);
    assert.equal(snap.bookingUnreadable.length, 1);
    assert.equal(snap.threeCurtains.length, 1);
    assert.equal(snap.laterCount, 2);
    const line = [
      `${snap.needsTimes.length} need times`,
      `${snap.robotDisagrees.length} robot disagrees`,
      `${snap.officialChanged.length} official time has changed`,
      `${snap.laterCount} later than 8 weeks`,
      `${snap.filledToday} filled automatically today`,
      `${snap.lookalikes.length} theatre name to check`,
      `${snap.venueJumps.length} wrong theatre`,
      `${snap.bookingUnreadable.length} booking page could not be read`,
      `${snap.threeCurtains.length} day has 3 show times`,
    ].join(" · ");
    assert.equal(line, SHARED_ATTENTION_LINE);
  });
});
