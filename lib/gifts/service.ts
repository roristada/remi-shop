import "server-only";
import { randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma/client";
import type { Prisma } from "@/lib/generated/prisma/client";
import { siteUrl } from "@/lib/auth/redirect";
import { isEmailConfigured, sendEmail } from "@/lib/email/client";
import { serverEnv } from "@/lib/env.server";
import { deliveryLinePrice } from "@/lib/gifts/pricing";
import { giftEmail } from "@/lib/gifts/email-template";
import { canAttemptEmail, giftClaimBlock, type GiftClaimBlock } from "@/lib/gifts/rules";
import { createGiftToken, giftIdFromToken, verifyGiftToken } from "@/lib/gifts/token";
import { localized } from "@/i18n/localize";
import { notifyUser } from "@/lib/notifications/service";
import { getOwnership } from "@/lib/orders/ownership";
import { generateOrderNumber, lineKey } from "@/lib/orders/rules";

const MIN_SECRET_LENGTH = 32;

function giftSecret(): string | null {
  const secret = serverEnv().GIFT_TOKEN_SECRET;
  return secret && secret.length >= MIN_SECRET_LENGTH ? secret : null;
}

/** Without the secret no claim link can be made, so the store does not offer gifts at all. */
export function isGiftEnabled(): boolean {
  return giftSecret() !== null;
}

export function isGiftEmailEnabled(): boolean {
  return isEmailConfigured();
}

/** Server-side only; callers decide who may see it (see buyerSeesLink). */
export function giftClaimUrl(gift: { id: string; tokenVersion: number; locale: string }): string | null {
  const secret = giftSecret();
  if (!secret) return null;
  return `${siteUrl()}/${gift.locale}/gift/${createGiftToken(gift.id, gift.tokenVersion, secret)}`;
}

/** The gift a link is for, or null when the link is malformed, forged or revoked. */
async function findGiftIdForToken(db: Prisma.TransactionClient | typeof prisma, token: string): Promise<{ id: string; tokenVersion: number } | null> {
  const secret = giftSecret();
  const id = giftIdFromToken(token);
  if (!secret || !id) return null;
  const gift = await db.gift.findUnique({ where: { id }, select: { id: true, tokenVersion: true } });
  return gift && verifyGiftToken(token, gift.id, gift.tokenVersion, secret) ? gift : null;
}

/** What the claim page shows. Null for a bad link, exactly like an unpaid or cancelled gift. */
export async function getGiftForClaimPage(token: string, user: { id: string; emailVerified: boolean } | null, now: Date) {
  const found = await findGiftIdForToken(prisma, token);
  if (!found) return null;
  const gift = await prisma.gift.findUnique({
    where: { id: found.id },
    select: {
      senderName: true,
      message: true,
      claimedAt: true,
      claimedById: true,
      deliveryOrder: { select: { orderNumber: true } },
      order: {
        select: {
          userId: true,
          status: true,
          items: {
            take: 1,
            select: {
              productId: true,
              variantId: true,
              productNameTHSnapshot: true,
              productNameENSnapshot: true,
              variantNameTHSnapshot: true,
              variantNameENSnapshot: true,
              product: {
                select: {
                  slug: true,
                  images: {
                    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
                    take: 1,
                    select: { imagePath: true, cardPath: true, altTextTH: true, altTextEN: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
  const item = gift?.order.items[0];
  if (!gift || !item || gift.order.status !== "COMPLETED") return null;

  let block: GiftClaimBlock | null = null;
  if (user) {
    const ownership = await getOwnership(user.id, [item.productId], now);
    const key = lineKey(item.productId, item.variantId);
    block = giftClaimBlock({
      orderStatus: gift.order.status,
      claimedAt: gift.claimedAt,
      claimedById: gift.claimedById,
      buyerId: gift.order.userId,
      userId: user.id,
      emailVerified: user.emailVerified,
      owned: ownership.owned.has(key),
      inOpenOrder: ownership.inOpenOrder.has(key),
    });
  } else if (gift.claimedAt) {
    block = "CLAIMED";
  }
  return {
    senderName: gift.senderName,
    message: gift.message,
    item,
    block,
    // Only the person who claimed it may follow it to their order.
    deliveryOrderNumber: block === "CLAIMED_BY_YOU" ? (gift.deliveryOrder?.orderNumber ?? null) : null,
  };
}

export class GiftClaimError extends Error {
  constructor(readonly code: GiftClaimBlock | "NOT_FOUND") {
    super(code);
  }
}

/**
 * Delivers a paid gift to the signed-in customer as a COMPLETED 0-baht order, which is what grants
 * the files. It is flagged isGiftDelivery: the buyer's GIFT order already counts as the sale, so
 * this one takes no stock, sold count, revenue or cost. Returns the new order's number.
 */
export async function claimGiftTx(tx: Prisma.TransactionClient, token: string, user: { id: string; emailVerified: boolean }, now: Date) {
  // Same per-customer lock as checkout: an order placed at the same moment cannot double-own a line.
  await tx.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`;
  const found = await findGiftIdForToken(tx, token);
  if (!found) throw new GiftClaimError("NOT_FOUND");
  const gift = await tx.gift.findUnique({
    where: { id: found.id },
    select: {
      claimedAt: true,
      claimedById: true,
      order: {
        select: {
          userId: true,
          status: true,
          orderNumber: true,
          items: {
            take: 1,
            select: {
              productId: true,
              variantId: true,
              productNameTHSnapshot: true,
              productNameENSnapshot: true,
              variantNameTHSnapshot: true,
              variantNameENSnapshot: true,
              unitPrice: true,
              product: { select: { versions: { where: { isLatest: true }, take: 1, select: { versionNumber: true } } } },
            },
          },
        },
      },
    },
  });
  const item = gift?.order.items[0];
  if (!gift || !item) throw new GiftClaimError("NOT_FOUND");

  const ownership = await getOwnership(user.id, [item.productId], now, tx);
  const key = lineKey(item.productId, item.variantId);
  const block = giftClaimBlock({
    orderStatus: gift.order.status,
    claimedAt: gift.claimedAt,
    claimedById: gift.claimedById,
    buyerId: gift.order.userId,
    userId: user.id,
    emailVerified: user.emailVerified,
    owned: ownership.owned.has(key),
    inOpenOrder: ownership.inOpenOrder.has(key),
  });
  if (block) throw new GiftClaimError(block);

  const price = deliveryLinePrice(item.unitPrice);
  const delivery = await tx.order.create({
    data: {
      orderNumber: generateOrderNumber(now, randomBytes(6)),
      userId: user.id,
      subtotal: price.unitPrice,
      discount: price.discount,
      total: price.finalPrice,
      status: "COMPLETED",
      isGiftDelivery: true,
      paidAt: now,
      expiresAt: now,
      items: {
        create: {
          productId: item.productId,
          variantId: item.variantId,
          productNameTHSnapshot: item.productNameTHSnapshot,
          productNameENSnapshot: item.productNameENSnapshot,
          variantNameTHSnapshot: item.variantNameTHSnapshot,
          variantNameENSnapshot: item.variantNameENSnapshot,
          productVersionSnapshot: item.product.versions[0]?.versionNumber ?? null,
          ...price,
        },
      },
    },
    select: { id: true, orderNumber: true },
  });
  // Conditional on the same version too: two claimers, or a link revoked mid-claim, cannot both win.
  const { count } = await tx.gift.updateMany({
    where: { id: found.id, tokenVersion: found.tokenVersion, claimedAt: null },
    data: { claimedAt: now, claimedById: user.id, deliveryOrderId: delivery.id },
  });
  if (count !== 1) throw new GiftClaimError("CLAIMED");

  await notifyUser(tx, gift.order.userId, "GIFT_CLAIMED", {
    productNameTH: item.productNameTHSnapshot,
    productNameEN: item.productNameENSnapshot,
    orderNumber: gift.order.orderNumber,
  });
  return delivery.orderNumber;
}

export type GiftEmailResult = "SENT" | "FAILED" | "LIMIT" | "SKIPPED";

/**
 * Sends the claim link to the gift's recipient email, if it has one and is paid for and unclaimed.
 * Each attempt counts against the gift's limit before sending, so concurrent clicks cannot exceed it.
 */
export async function deliverGiftEmail(giftId: string, now: Date): Promise<GiftEmailResult> {
  const gift = await prisma.gift.findUnique({
    where: { id: giftId },
    select: {
      id: true,
      tokenVersion: true,
      locale: true,
      senderName: true,
      message: true,
      recipientEmail: true,
      claimedAt: true,
      emailAttemptAt: true,
      emailSendCount: true,
      order: {
        select: { status: true, items: { take: 1, select: { productNameTHSnapshot: true, productNameENSnapshot: true } } },
      },
    },
  });
  const item = gift?.order.items[0];
  if (!gift || !item || !gift.recipientEmail || gift.claimedAt || gift.order.status !== "COMPLETED") return "SKIPPED";
  if (!canAttemptEmail(gift, now)) return "LIMIT";
  const claimUrl = giftClaimUrl(gift);
  if (!claimUrl) return "FAILED";

  const { count } = await prisma.gift.updateMany({
    where: { id: gift.id, emailSendCount: gift.emailSendCount },
    data: { emailAttemptAt: now, emailSendCount: { increment: 1 } },
  });
  if (count !== 1) return "LIMIT";

  const sent = await sendEmail({
    to: gift.recipientEmail,
    ...giftEmail({
      locale: gift.locale,
      senderName: gift.senderName,
      message: gift.message,
      productName: localized(gift.locale, item.productNameTHSnapshot, item.productNameENSnapshot),
      claimUrl,
    }),
  });
  if (!sent) {
    console.error("Gift email failed", { giftId });
    return "FAILED";
  }
  await prisma.gift.update({ where: { id: gift.id }, data: { emailSentAt: new Date() }, select: { id: true } });
  console.info("Gift email sent", { giftId });
  return "SENT";
}

/**
 * After a payment is approved: sends the gift's email, if the order is a gift. Runs after the commit,
 * and a failure never undoes the approval; the buyer's page shows it was not sent and offers a retry.
 */
export async function sendGiftEmailForPayment(paymentId: string): Promise<void> {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      select: { order: { select: { gift: { select: { id: true } } } } },
    });
    if (payment?.order.gift) await deliverGiftEmail(payment.order.gift.id, new Date());
  } catch (error) {
    console.error("Gift email after approval failed", { paymentId, error });
  }
}
