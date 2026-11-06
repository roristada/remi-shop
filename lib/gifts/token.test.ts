import test from "node:test";
import assert from "node:assert/strict";
import { createGiftToken, giftIdFromToken, verifyGiftToken } from "./token";

const id = "0194f1d2-7a3b-7c11-9e2f-1234567890ab";

test("a token verifies for its own gift, version and secret only", () => {
  const token = createGiftToken(id, 1, "secret");
  assert.equal(verifyGiftToken(token, id, 1, "secret"), true);
  assert.equal(verifyGiftToken(token, id, 2, "secret"), false, "bumping the version revokes it");
  assert.equal(verifyGiftToken(token, id, 1, "other"), false);
  assert.equal(verifyGiftToken(token, "0194f1d2-7a3b-7c11-9e2f-1234567890ac", 1, "secret"), false);
});

test("a token is stable, so the buyer can be shown the same link again", () => {
  assert.equal(createGiftToken(id, 3, "secret"), createGiftToken(id, 3, "secret"));
});

test("tampered or malformed tokens never verify and never throw", () => {
  const token = createGiftToken(id, 1, "secret");
  assert.equal(verifyGiftToken(`${token}x`, id, 1, "secret"), false);
  assert.equal(verifyGiftToken(`${id}.`, id, 1, "secret"), false);
  assert.equal(giftIdFromToken("not-a-token"), null);
  assert.equal(giftIdFromToken(42), null);
  assert.equal(giftIdFromToken(`${id}.${"a".repeat(200)}`), null);
  assert.equal(giftIdFromToken(token), id);
});
