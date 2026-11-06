import type { Prisma } from "@/lib/generated/prisma/client";

/**
 * Orders whose lines are sales, for revenue, cost and "sold" figures: normal purchases and gifts,
 * but not the 0-baht order a gift's recipient gets (the buyer's GIFT order already counts).
 */
export const salesOrderWhere = {
  kind: { in: ["PRODUCT", "GIFT"] },
  isGiftDelivery: false,
} satisfies Prisma.OrderWhereInput;
