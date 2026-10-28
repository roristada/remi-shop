import { test } from "node:test";
import assert from "node:assert/strict";
import { homeSectionSchema } from "./home-section";

const section = {
  titleTH: "ฮาโลวีน",
  titleEN: "Halloween",
  subtitleTH: "",
  subtitleEN: "",
  startAt: "",
  endAt: "",
  isActive: true,
};

test("home section: titles required, empty subtitles and dates become null", () => {
  const parsed = homeSectionSchema.safeParse(section);
  assert.equal(parsed.success, true);
  assert.equal(parsed.data?.subtitleTH, null);
  assert.equal(parsed.data?.startAt, null);
  assert.equal(homeSectionSchema.safeParse({ ...section, titleEN: "  " }).success, false);
  assert.equal(homeSectionSchema.safeParse({ ...section, subtitleTH: "x".repeat(161) }).success, false);
});

test("home section: dates are Bangkok wall-clock and end must follow start", () => {
  const parsed = homeSectionSchema.safeParse({ ...section, startAt: "2026-10-20T00:00", endAt: "2026-10-31T23:59" });
  assert.equal(parsed.data?.startAt?.toISOString(), "2026-10-19T17:00:00.000Z");
  assert.equal(homeSectionSchema.safeParse({ ...section, startAt: "2026-10-20T00:00", endAt: "2026-10-20T00:00" }).success, false);
});
