import test from "node:test";
import assert from "node:assert/strict";
import { buyerSeesLink, canAttemptEmail, EMAIL_COOLDOWN_MS, EMAIL_SEND_LIMIT, giftClaimBlock, giftDetailsSchema, recipientEmailSchema } from "./rules";

const base = {
  orderStatus: "COMPLETED",
  claimedById: null,
  claimedAt: null,
  buyerId: "buyer",
  userId: "friend",
  emailVerified: true,
  owned: false,
  inOpenOrder: false,
} as const;

test("a friend with a verified account can claim a paid gift", () => {
  assert.equal(giftClaimBlock(base), null);
});

test("the buyer can never claim their own gift", () => {
  assert.equal(giftClaimBlock({ ...base, userId: "buyer" }), "SENDER");
});

test("an unpaid gift cannot be claimed", () => {
  for (const orderStatus of ["PENDING_PAYMENT", "WAITING_REVIEW", "PAYMENT_REJECTED", "CANCELLED"] as const) {
    assert.equal(giftClaimBlock({ ...base, orderStatus }), "GONE");
  }
});

test("a gift is claimed once", () => {
  const claimedAt = new Date();
  assert.equal(giftClaimBlock({ ...base, claimedAt, claimedById: "someone" }), "CLAIMED");
  assert.equal(giftClaimBlock({ ...base, claimedAt, claimedById: "friend" }), "CLAIMED_BY_YOU");
  assert.equal(giftClaimBlock({ ...base, claimedAt, claimedById: null }), "CLAIMED", "claimer's account was deleted");
});

test("a recipient who already has the line is blocked, leaving the link usable for someone else", () => {
  assert.equal(giftClaimBlock({ ...base, owned: true }), "OWNED");
  assert.equal(giftClaimBlock({ ...base, inOpenOrder: true }), "IN_ORDER");
  assert.equal(giftClaimBlock({ ...base, emailVerified: false }), "EMAIL_UNVERIFIED");
});

test("the buyer sees the link only without a recipient email, once paid, until claimed", () => {
  const open = { recipientEmail: null, claimedAt: null };
  assert.equal(buyerSeesLink(open, "COMPLETED"), true);
  assert.equal(buyerSeesLink(open, "WAITING_REVIEW"), false);
  assert.equal(buyerSeesLink({ ...open, recipientEmail: "a@b.co" }, "COMPLETED"), false);
  assert.equal(buyerSeesLink({ ...open, claimedAt: new Date() }, "COMPLETED"), false);
});

test("resending is rate limited per gift", () => {
  const now = new Date("2026-11-06T00:00:00Z");
  assert.equal(canAttemptEmail({ emailAttemptAt: null, emailSendCount: 0 }, now), true);
  assert.equal(canAttemptEmail({ emailAttemptAt: new Date(now.getTime() - EMAIL_COOLDOWN_MS + 1), emailSendCount: 1 }, now), false);
  assert.equal(canAttemptEmail({ emailAttemptAt: new Date(now.getTime() - EMAIL_COOLDOWN_MS), emailSendCount: 1 }, now), true);
  assert.equal(canAttemptEmail({ emailAttemptAt: null, emailSendCount: EMAIL_SEND_LIMIT }, now), false);
});

test("gift details are normalised and bounded", () => {
  const ok = giftDetailsSchema.parse({ senderName: "  Mint ", message: "  ", recipientEmail: " " });
  assert.deepEqual(ok, { senderName: "Mint", message: null, recipientEmail: null });
  assert.equal(giftDetailsSchema.parse({ senderName: "M", message: "", recipientEmail: "A@B.co" }).recipientEmail, "a@b.co");
  assert.equal(giftDetailsSchema.safeParse({ senderName: " ", message: "", recipientEmail: "" }).success, false);
  assert.equal(giftDetailsSchema.safeParse({ senderName: "M", message: "x".repeat(301), recipientEmail: "" }).success, false);
  assert.equal(giftDetailsSchema.safeParse({ senderName: "M", message: "", recipientEmail: "nope" }).success, false);
  assert.equal(recipientEmailSchema.parse(null), null);
  assert.equal(recipientEmailSchema.parse(" A@B.co "), "a@b.co");
});
