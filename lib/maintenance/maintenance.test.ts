import { test } from "node:test";
import assert from "node:assert/strict";
import { isOutageStatus, maintenanceMode } from "./status";
import { maintenanceHtml, parseReopenAt, reopenText } from "./page";

test("maintenanceMode defaults to auto", () => {
  assert.equal(maintenanceMode(undefined), "auto");
  assert.equal(maintenanceMode("yes"), "auto");
  assert.equal(maintenanceMode("on"), "on");
  assert.equal(maintenanceMode("off"), "off");
});

test("only quota restriction and server errors close the shop", () => {
  assert.equal(isOutageStatus(402), true);
  assert.equal(isOutageStatus(503), true);
  assert.equal(isOutageStatus(200), false);
  assert.equal(isOutageStatus(401), false);
  assert.equal(isOutageStatus(404), false);
});

test("parseReopenAt reads a Bangkok day or an ISO time", () => {
  assert.equal(parseReopenAt("2026-11-13")?.toISOString(), "2026-11-12T17:00:00.000Z");
  assert.equal(parseReopenAt("2026-11-13T10:00:00Z")?.toISOString(), "2026-11-13T10:00:00.000Z");
  assert.equal(parseReopenAt("not a date"), null);
  assert.equal(parseReopenAt(undefined), null);
});

test("reopenText shows the date until the day has passed", () => {
  const reopen = parseReopenAt("2026-11-13");
  const before = reopenText(reopen, new Date("2026-11-08T12:00:00Z"));
  assert.match(before.th, /13/);
  assert.match(before.en, /13 November 2026/);
  // Still the 13th in Bangkok: keep the date.
  assert.match(reopenText(reopen, new Date("2026-11-13T15:00:00Z")).en, /13 November/);
  // The day after: no stale date.
  assert.match(reopenText(reopen, new Date("2026-11-13T18:00:00Z")).en, /very soon/);
  assert.match(reopenText(null, new Date()).th, /เร็วๆ นี้/);
});

test("maintenance page shows the reopening day and no noindex", () => {
  const html = maintenanceHtml(parseReopenAt("2026-11-13"), new Date("2026-11-08T12:00:00Z"));
  // Served with 200 on real URLs (the host hides 503s): noindex would drop the home page from search.
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /ปิดปรับปรุงชั่วคราว/);
  assert.match(html, /13 November 2026/);
});
