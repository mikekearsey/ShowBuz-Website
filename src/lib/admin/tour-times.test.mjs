import assert from "node:assert/strict";
import { describe, it } from "node:test";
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
