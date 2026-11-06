import "server-only";
import { localized } from "@/i18n/localize";
import type { Prisma } from "@/lib/generated/prisma/client";
import { buyerSeesLink } from "@/lib/gifts/rules";
import { giftClaimUrl, isGiftEmailEnabled } from "@/lib/gifts/service";
import { cancelExpiredOrders } from "@/lib/orders/ownership";
import { prisma } from "@/lib/prisma/client";

export const SENT_GIFTS_PAGE_SIZE = 10;

const SENT_GIFT_SELECT = {
  id: true,
  tokenVersion: true,
  locale: true,
  senderName: true,
  message: true,
  recipientEmail: true,
  emailSentAt: true,
  claimedAt: true,
  order: {
    select: {
      orderNumber: true,
      status: true,
      items: {
        take: 1,
        select: {
          productNameTHSnapshot: true,
          productNameENSnapshot: true,
          variantNameTHSnapshot: true,
          variantNameENSnapshot: true,
        },
      },
    },
  },
} satisfies Prisma.GiftSelect;

type SentGiftRow = Prisma.GiftGetPayload<{ select: typeof SENT_GIFT_SELECT }>;

export type SentGiftStatus = "UNPAID" | "WAITING_CLAIM" | "CLAIMED" | "ENDED";

/** What the buyer sees. Never says who claimed the gift, and carries the link only per buyerSeesLink. */
export type SentGift = {
  id: string;
  orderNumber: string;
  productName: string;
  variantName: string | null;
  senderName: string;
  message: string | null;
  recipientEmail: string | null;
  emailSent: boolean;
  /** Email can be sent at all on this deployment. */
  emailEnabled: boolean;
  link: string | null;
  status: SentGiftStatus;
  claimedAt: Date | null;
};

function toSentGift(row: SentGiftRow, locale: string): SentGift {
  const item = row.order.items[0];
  const { status } = row.order;
  let shown: SentGiftStatus = "UNPAID";
  if (row.claimedAt) shown = "CLAIMED";
  else if (status === "COMPLETED") shown = "WAITING_CLAIM";
  else if (status === "CANCELLED" || status === "PAYMENT_REJECTED") shown = "ENDED";
  return {
    id: row.id,
    orderNumber: row.order.orderNumber,
    productName: item ? localized(locale, item.productNameTHSnapshot, item.productNameENSnapshot) : "",
    variantName:
      item?.variantNameTHSnapshot && item.variantNameENSnapshot ? localized(locale, item.variantNameTHSnapshot, item.variantNameENSnapshot) : null,
    senderName: row.senderName,
    message: row.message,
    recipientEmail: row.recipientEmail,
    emailSent: row.emailSentAt !== null,
    emailEnabled: isGiftEmailEnabled(),
    link: buyerSeesLink(row, status) ? giftClaimUrl(row) : null,
    status: shown,
    claimedAt: row.claimedAt,
  };
}

/** The caller's own gift on one of their orders, or null. */
export async function getSentGiftForOrder(userId: string, orderId: string, locale: string): Promise<SentGift | null> {
  const row = await prisma.gift.findFirst({ where: { orderId, order: { userId } }, select: SENT_GIFT_SELECT });
  return row ? toSentGift(row, locale) : null;
}

export async function listSentGifts(userId: string, page: number, locale: string, now: Date = new Date()) {
  await cancelExpiredOrders(userId, now);
  const where = { order: { userId, kind: "GIFT" as const } };
  const [total, rows] = await Promise.all([
    prisma.gift.count({ where }),
    prisma.gift.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * SENT_GIFTS_PAGE_SIZE,
      take: SENT_GIFTS_PAGE_SIZE,
      select: SENT_GIFT_SELECT,
    }),
  ]);
  return { items: rows.map((r) => toSentGift(r, locale)), pageCount: Math.max(1, Math.ceil(total / SENT_GIFTS_PAGE_SIZE)) };
}
