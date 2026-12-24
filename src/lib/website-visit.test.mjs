import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  isBotUserAgent,
  isPublicVisitPath,
  shouldCountWebsiteVisit,
  visitorHash,
} from "./website-visit.ts";

describe("website visit counter", () => {
  it("counts a public HTML page and skips admin, bots, and assets", () => {
    assert.equal(isPublicVisitPath("/"), true);
    assert.equal(isPublicVisitPath("/privacy"), true);
    assert.equal(isPublicVisitPath("/admin"), false);
    assert.equal(isPublicVisitPath("/admin/look"), false);
    assert.equal(isPublicVisitPath("/showbuz-logo.png"), false);
    assert.equal(isBotUserAgent("Mozilla/5.0"), false);
    assert.equal(isBotUserAgent("Googlebot/2.1"), true);
    assert.equal(
      shouldCountWebsiteVisit({
        method: "GET",
        pathname: "/",
        userAgent: "Mozilla/5.0",
        rsc: false,
        accept: "text/html",
      }),
      true,
    );
    assert.equal(
      shouldCountWebsiteVisit({
        method: "GET",
        pathname: "/admin/look",
        userAgent: "Mozilla/5.0",
        rsc: false,
        accept: "text/html",
      }),
      false,
    );
    assert.equal(
      shouldCountWebsiteVisit({
        method: "HEAD",
        pathname: "/",
        userAgent: "Mozilla/5.0",
        rsc: false,
        accept: "text/html",
      }),
      false,
    );
  });

  it("does not make a visitor hash without the salt", async () => {
    assert.equal(
      await visitorHash({
        ip: "203.0.113.9",
        userAgent: "Mozilla/5.0",
        day: "2026-12-23",
        salt: "",
      }),
      null,
    );
    const hashed = await visitorHash({
      ip: "203.0.113.9",
      userAgent: "Mozilla/5.0",
      day: "2026-12-23",
      salt: "test-salt",
    });
    assert.equal(typeof hashed, "string");
    assert.equal(hashed?.length, 64);
    const again = await visitorHash({
      ip: "203.0.113.9",
      userAgent: "Mozilla/5.0",
      day: "2026-12-23",
      salt: "other-salt",
    });
    assert.notEqual(hashed, again);
  });
});
