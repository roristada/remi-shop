import { createHmac, timingSafeEqual } from "node:crypto";

// Claim link token: "<giftId>.<HMAC(giftId:version)>". Derived, never stored, so the buyer's page
// can show the same link again, a database leak alone cannot forge one, and bumping the version
// revokes every earlier link. Pure (the secret is passed in) so it can be tested without env.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mac(giftId: string, version: number, secret: string): string {
  return createHmac("sha256", secret).update(`gift:${giftId}:${version}`).digest("base64url");
}

export function createGiftToken(giftId: string, version: number, secret: string): string {
  return `${giftId}.${mac(giftId, version, secret)}`;
}

/** The gift id a token claims to be for. Not proof of anything until verifyGiftToken passes. */
export function giftIdFromToken(token: unknown): string | null {
  if (typeof token !== "string" || token.length > 128) return null;
  const id = token.split(".", 1)[0];
  return UUID.test(id) ? id.toLowerCase() : null;
}

export function verifyGiftToken(token: string, giftId: string, version: number, secret: string): boolean {
  const expected = Buffer.from(createGiftToken(giftId, version, secret));
  const actual = Buffer.from(token);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
