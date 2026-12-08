import { test } from "node:test";
import assert from "node:assert/strict";
import { activeSeason, SEASON_WINDOWS } from "./seasonal";

test("halloween runs from 20 Oct to the end of 31 Oct, Thai time", () => {
  assert.equal(activeSeason(new Date("2026-10-19T23:59:59+07:00")), null);
  assert.equal(activeSeason(new Date("2026-10-20T00:00:00+07:00")), "halloween");
  assert.equal(activeSeason(new Date("2026-10-31T23:59:59+07:00")), "halloween");
  assert.equal(activeSeason(new Date("2026-11-01T00:00:00+07:00")), null);
});

test("a UTC instant is judged by its Thai date", () => {
  // 31 Oct 17:30 UTC is already 1 Nov 00:30 in Bangkok.
  assert.equal(activeSeason(new Date("2026-10-31T17:30:00Z")), null);
});

test("christmas runs from 10 Dec to the end of 31 Dec, Thai time", () => {
  assert.equal(activeSeason(new Date("2026-12-09T23:59:59+07:00")), null);
  assert.equal(activeSeason(new Date("2026-12-10T00:00:00+07:00")), "christmas");
  assert.equal(activeSeason(new Date("2026-12-25T12:00:00+07:00")), "christmas");
  assert.equal(activeSeason(new Date("2026-12-31T23:59:59+07:00")), "christmas");
  assert.equal(activeSeason(new Date("2027-01-01T00:00:00+07:00")), null);
});

test("season windows never overlap", () => {
  const sorted = [...SEASON_WINDOWS].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  for (const w of sorted) assert.ok(w.startsAt < w.endsAt, `${w.season} ends before it starts`);
  for (let i = 1; i < sorted.length; i++) {
    assert.ok(sorted[i - 1].endsAt <= sorted[i].startsAt, `${sorted[i - 1].season} overlaps ${sorted[i].season}`);
  }
});
