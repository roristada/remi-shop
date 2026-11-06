import { z } from "zod";
import type { OrderStatus } from "@/lib/generated/prisma/enums";

// Pure gift rules (no DB), shared by the claim page, the server actions and the tests.

export const SENDER_NAME_MAX = 60;
export const GIFT_MESSAGE_MAX = 300;
/** Between two sends of one gift's email, and how many one gift may ever trigger (anti-spam). */
export const EMAIL_COOLDOWN_MS = 60_000;
export const EMAIL_SEND_LIMIT = 5;

export const giftDetailsSchema = z.object({
  senderName: z.string().trim().min(1).max(SENDER_NAME_MAX),
  message: z
    .string()
    .trim()
    .max(GIFT_MESSAGE_MAX)
    .transform((v) => v || null),
  recipientEmail: z
    .string()
    .trim()
    .pipe(z.union([z.literal(""), z.email().max(254)]))
    .transform((v) => (v ? v.toLowerCase() : null)),
});

/** null = switch to a link the buyer passes on themselves. */
export const recipientEmailSchema = z.union([z.null(), z.string().trim().pipe(z.email().max(254)).transform((v) => v.toLowerCase())]);

export type GiftClaimBlock = "GONE" | "CLAIMED" | "CLAIMED_BY_YOU" | "SENDER" | "EMAIL_UNVERIFIED" | "OWNED" | "IN_ORDER";

/**
 * Why this signed-in customer cannot claim the gift, or null. Sale status and stock are ignored on
 * purpose: the gift was paid for and already holds its unit, so later sale changes must not void it.
 */
export function giftClaimBlock(input: {
  orderStatus: OrderStatus;
  claimedById: string | null;
  claimedAt: Date | null;
  buyerId: string;
  userId: string;
  emailVerified: boolean;
  owned: boolean;
  inOpenOrder: boolean;
}): GiftClaimBlock | null {
  if (input.orderStatus !== "COMPLETED") return "GONE";
  if (input.claimedAt) return input.claimedById === input.userId ? "CLAIMED_BY_YOU" : "CLAIMED";
  if (input.buyerId === input.userId) return "SENDER";
  if (!input.emailVerified) return "EMAIL_UNVERIFIED";
  if (input.owned) return "OWNED";
  if (input.inOpenOrder) return "IN_ORDER";
  return null;
}

/** The buyer sees the link only when they chose to pass it on themselves, and only once paid for. */
export function buyerSeesLink(gift: { recipientEmail: string | null; claimedAt: Date | null }, orderStatus: OrderStatus): boolean {
  return orderStatus === "COMPLETED" && !gift.recipientEmail && !gift.claimedAt;
}

export function canAttemptEmail(gift: { emailAttemptAt: Date | null; emailSendCount: number }, now: Date): boolean {
  if (gift.emailSendCount >= EMAIL_SEND_LIMIT) return false;
  return !gift.emailAttemptAt || now.getTime() - gift.emailAttemptAt.getTime() >= EMAIL_COOLDOWN_MS;
}
