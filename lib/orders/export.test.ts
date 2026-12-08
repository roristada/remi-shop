import { test } from "node:test";
import assert from "node:assert/strict";
import { adminOrderParams, csvCell, ORDER_DISPLAY_STATUS_LABEL_TH, orderDisplayStatus, parseAdminOrderFilters, toCsv } from "./export";

test("csvCell quotes separators, quotes and newlines", () => {
  assert.equal(csvCell("plain"), "plain");
  assert.equal(csvCell("a,b"), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell("line1\nline2"), '"line1\nline2"');
});

test("csvCell neutralizes spreadsheet formulas", () => {
  assert.equal(csvCell("=HYPERLINK(1)"), "'=HYPERLINK(1)");
  assert.equal(csvCell("+66812345678"), "'+66812345678");
  assert.equal(csvCell("@cmd"), "'@cmd");
  // Numbers are written as numbers, not text.
  assert.equal(csvCell(-35.5), "-35.5");
});

test("toCsv starts with a BOM and uses CRLF rows", () => {
  const csv = toCsv(["a", "b"], [["1", "2"]]);
  assert.equal(csv, "\uFEFFa,b\r\n1,2\r\n");
});

test("parseAdminOrderFilters reads Bangkok day bounds and ignores junk", () => {
  const f = parseAdminOrderFilters({ status: "COMPLETED", q: "  RS26 ", from: "2026-09-01", to: "2026-09-30", page: "2" });
  assert.deepEqual(f.statuses, ["COMPLETED"]);
  assert.equal(f.q, "RS26");
  assert.equal(f.from?.toISOString(), "2026-08-31T17:00:00.000Z");
  assert.equal(f.to?.toISOString(), "2026-09-30T16:59:59.999Z");
  assert.equal(f.page, 2);

  const bad = parseAdminOrderFilters({ status: "HACKED", from: "yesterday", page: "-4" });
  assert.deepEqual(bad.statuses, []);
  assert.equal(bad.from, undefined);
  assert.equal(bad.page, 1);
});

test("parseAdminOrderFilters reads several statuses and folders, dropping junk", () => {
  const id = "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
  const f = parseAdminOrderFilters({ status: ["WAITING_REVIEW", "HACKED", "PENDING_PAYMENT"], folder: [id, "none", "x' OR 1=1"] });
  assert.deepEqual(f.statuses, ["WAITING_REVIEW", "PENDING_PAYMENT"]);
  assert.deepEqual(f.folders, [id, "none"]);
  assert.deepEqual(parseAdminOrderFilters({ folder: "all" }).folders, []);
});

test("a paid gift nobody has claimed shows as waiting; everything else keeps its status", () => {
  const paidGift = { status: "COMPLETED" as const, kind: "GIFT", gift: { claimedAt: null } };
  assert.equal(orderDisplayStatus(paidGift), "GIFT_UNCLAIMED");
  assert.equal(ORDER_DISPLAY_STATUS_LABEL_TH.GIFT_UNCLAIMED, "รอดำเนินการ");
  assert.equal(orderDisplayStatus({ ...paidGift, gift: { claimedAt: new Date() } }), "COMPLETED");
  assert.equal(orderDisplayStatus({ ...paidGift, status: "WAITING_REVIEW" }), "WAITING_REVIEW");
  assert.equal(orderDisplayStatus({ status: "COMPLETED", kind: "PRODUCT", gift: null }), "COMPLETED");
});

test("the waiting-gift status can be filtered on", () => {
  const f = parseAdminOrderFilters({ status: ["GIFT_UNCLAIMED", "COMPLETED"] });
  assert.deepEqual(f.statuses, ["GIFT_UNCLAIMED", "COMPLETED"]);
});

test("the order type filter accepts known types only and survives pagination", () => {
  assert.equal(parseAdminOrderFilters({ type: "giftUnclaimed" }).type, "giftUnclaimed");
  assert.equal(parseAdminOrderFilters({ type: "nonsense" }).type, undefined);
  assert.equal(parseAdminOrderFilters({ type: "all" }).type, undefined);
  assert.equal(adminOrderParams({ type: "gift" }).type, "gift");
});
