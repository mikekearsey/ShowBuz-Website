import assert from "node:assert/strict";
import test from "node:test";
import { parseFixNotes, parseFixReason } from "./fix-reason.ts";

test("blank reason is other", () => {
  assert.equal(parseFixReason(""), "other");
  assert.equal(parseFixReason(null), "other");
  assert.equal(parseFixReason("Wrong year"), "wrong year");
  assert.equal(parseFixReason("not-a-reason"), "other");
});

test("no show stays no show", () => {
  assert.equal(parseFixReason("no show"), "no show");
  assert.equal(parseFixReason("No show"), "no show");
  assert.equal(parseFixReason("no_show"), "no show");
});

test("notes are trimmed and capped", () => {
  assert.equal(parseFixNotes("  hello  "), "hello");
  assert.equal(parseFixNotes("x".repeat(600)).length, 500);
});
