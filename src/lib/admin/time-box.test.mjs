import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatTimeBoxInput } from "./time-box.ts";

describe("time box colon", () => {
  it("adds the colon while typing", () => {
    assert.equal(formatTimeBoxInput("1", ""), "1");
    assert.equal(formatTimeBoxInput("19", "1"), "19:");
    assert.equal(formatTimeBoxInput("19:3", "19:"), "19:3");
    assert.equal(formatTimeBoxInput("19:30", "19:3"), "19:30");
    assert.equal(formatTimeBoxInput("1930", "193"), "19:30");
  });

  it("does not put the colon back while deleting", () => {
    assert.equal(formatTimeBoxInput("19", "19:"), "19");
    assert.equal(formatTimeBoxInput("1", "19"), "1");
    assert.equal(formatTimeBoxInput("19:3", "19:30"), "19:3");
    assert.equal(formatTimeBoxInput("19:", "19:3"), "19:");
  });

  it("pads the hour when a colon follows a single digit", () => {
    assert.equal(formatTimeBoxInput("7:30", ""), "07:30");
    assert.equal(formatTimeBoxInput("7:30", "7:3"), "07:30");
  });

  it("accepts pasted clocks", () => {
    assert.equal(formatTimeBoxInput("19:30", ""), "19:30");
    assert.equal(formatTimeBoxInput("1930", ""), "19:30");
    assert.equal(formatTimeBoxInput("19.30", ""), "19:30");
  });
});
