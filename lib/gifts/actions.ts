"use server";

import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/guards";
import { toLocale } from "@/lib/auth/redirect";
import { checkoutProductSelect, checkoutVariantSelect, toCheckoutProduct } from "@/lib/cart/queries";
import { lineHasFiles } from "@/lib/downloads/rules";
import { canAttemptEmail, giftDetailsSchema, recipientEmailSchema } from "@/lib/gifts/rules";
import { claimGiftTx, deliverGiftEmail, GiftClaimError, isGiftEmailEnabled, isGiftEnabled } from "@/lib/gifts/service";
import { cancelExpiredOrders } from "@/lib/orders/ownership";
import { evaluateLine, generateOrderNumber } from "@/lib/orders/rules";
import { fromHundredths } from "@/lib/pricing/calculate";
import { prisma } from "@/lib/prisma/client";
import { idSchema } from "@/lib/validation/product";

export type CreateGiftErrorCode = "LOGIN_REQUIRED" | "INVALID" | "UNAVAILABLE" | "SOLD_OUT" | "NOT_GIFTABLE" | "PRICE_CHANGED" | "ERROR";

class CreateGiftError extends Error {
  constructor(readonly code: CreateGiftErrorCode) {
    super(code);
  }
}

export type CreateGiftInput = {
  productId: string;
  variantId: string | null;
  senderName: string;
  message: string;
  recipientEmail: string;
  /** Satang the buyer saw; only compared, never charged. */
  expectedTotal: number;
};

/**
 * Creates a GIFT order for one line and opens it for payment. The buyer's own ownership does not
 * matter (they may already have the product, or be buying several gifts), but everything else a
 * normal checkout checks does. Price comes from the catalog, inside the transaction.
 */
export async function createGiftOrder(input: CreateGiftInput, localeInput: string): Promise<{ ok: false; code: CreateGiftErrorCode }> {
  const locale = toLocale(localeInput);
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: "LOGIN_REQUIRED" };
  if (!isGiftEnabled()) return { ok: false, code: "NOT_GIFTABLE" };

  const details = giftDetailsSchema.safeParse(input);
  const validLine = idSchema.safeParse(input?.productId).success && (input.variantId === null || idSchema.safeParse(input.variantId).success);
  if (!details.success || !validLine || !Number.isSafeInteger(input.expectedTotal) || input.expectedTotal <= 0) {
    return { ok: false, code: "INVALID" };
  }
  if (details.data.recipientEmail && !isGiftEmailEnabled()) return { ok: false, code: "INVALID" };

  const now = new Date();
  let orderNumber: string;
  try {
    orderNumber = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${user.id}, 0))`;
      await cancelExpiredOrders(user.id, now, tx);
      // Limited stock: queue behind checkouts of the same line, so the last unit sells once.
      await tx.$queryRaw`select id from products where id = ${input.productId}::uuid and stock_limit is not null for update`;
      if (input.variantId) await tx.$queryRaw`select id from product_variants where id = ${input.variantId}::uuid and stock_limit is not null for update`;

      const product = await tx.product.findUnique({ where: { id: input.productId }, select: checkoutProductSelect(now) });
      const variant = input.variantId ? await tx.productVariant.findUnique({ where: { id: input.variantId }, select: checkoutVariantSelect(now) }) : null;
      if (!product || (input.variantId && variant?.productId !== product.id)) throw new CreateGiftError("UNAVAILABLE");
      if (product.addonOnly) throw new CreateGiftError("NOT_GIFTABLE");

      // Empty ownership: what the buyer has does not limit what they can give.
      const line = evaluateLine(toCheckoutProduct(product, variant), { owned: new Set(), inOpenOrder: new Set() }, now);
      if (line.problem === "SOLD_OUT") throw new CreateGiftError("SOLD_OUT");
      if (line.problem) throw new CreateGiftError("UNAVAILABLE");
      if (line.price.finalPrice <= 0) throw new CreateGiftError("NOT_GIFTABLE");
      if (line.price.finalPrice !== input.expectedTotal) throw new CreateGiftError("PRICE_CHANGED");

      const settings = await tx.storeSetting.findUnique({ where: { id: 1 }, select: { orderExpiryMinutes: true } });
      const order = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(now, randomBytes(6)),
          userId: user.id,
          kind: "GIFT",
          subtotal: fromHundredths(line.price.unitPrice),
          discount: fromHundredths(line.price.discount),
          total: fromHundredths(line.price.finalPrice),
          expiresAt: new Date(now.getTime() + (settings?.orderExpiryMinutes ?? 60) * 60_000),
          items: {
            create: {
              productId: product.id,
              variantId: variant?.id ?? null,
              productNameTHSnapshot: product.nameTH,
              productNameENSnapshot: product.nameEN,
              variantNameTHSnapshot: variant?.nameTH ?? null,
              variantNameENSnapshot: variant?.nameEN ?? null,
              productVersionSnapshot: product.versions[0]?.versionNumber ?? null,
              unitPrice: fromHundredths(line.price.unitPrice),
              discount: fromHundredths(line.price.discount),
              finalPrice: fromHundredths(line.price.finalPrice),
            },
          },
          gift: { create: { ...details.data, locale } },
        },
        select: { id: true, orderNumber: true },
      });
      console.info("Gift order created", { orderId: order.id, userId: user.id });
      return order.orderNumber;
    });
  } catch (error) {
    if (error instanceof CreateGiftError) return { ok: false, code: error.code };
    console.error("Gift order failed", { userId: user.id, error });
    return { ok: false, code: "ERROR" };
  }
  redirect(`/${locale}/orders/${orderNumber}`);
}

export type ClaimGiftErrorCode = GiftClaimError["code"] | "LOGIN_REQUIRED" | "ERROR";

/** Claims the gift behind a link for the signed-in customer, then opens their downloads or order. */
export async function claimGift(token: string, localeInput: string): Promise<{ ok: false; code: ClaimGiftErrorCode }> {
  const locale = toLocale(localeInput);
  const user = await getCurrentUser();
  if (!user) return { ok: false, code: "LOGIN_REQUIRED" };
  if (typeof token !== "string") return { ok: false, code: "NOT_FOUND" };

  let orderNumber: string;
  try {
    orderNumber = await prisma.$transaction((tx) =>
      claimGiftTx(tx, token, { id: user.id, emailVerified: Boolean(user.email_confirmed_at) }, new Date()),
    );
  } catch (error) {
    if (error instanceof GiftClaimError) return { ok: false, code: error.code };
    console.error("Gift claim failed", { userId: user.id, error });
    return { ok: false, code: "ERROR" };
  }
  console.info("Gift claimed", { userId: user.id, orderNumber });
  revalidatePath("/[locale]/account/gifts", "page");

  const items = await prisma.orderItem.findMany({
    where: { order: { orderNumber } },
    select: { variantId: true, product: { select: { versions: { where: { isLatest: true }, select: { files: { select: { variantId: true } } }, take: 1 } } } },
  });
  const hasFiles = items.some((i) => lineHasFiles(i.product.versions[0]?.files ?? [], i.variantId));
  redirect(hasFiles ? `/${locale}/downloads` : `/${locale}/orders/${orderNumber}`);
}

export type ManageGiftResult = { ok: true } | { ok: false; code: "NOT_ALLOWED" | "RESEND_LIMIT" | "SEND_FAILED" | "INVALID_EMAIL" };

/** The caller's own gift, while it can still change hands. Ownership is part of the query. */
function findOwnUnclaimedGift(giftId: string, userId: string) {
  return prisma.gift.findFirst({
    where: { id: giftId, claimedAt: null, order: { userId, kind: "GIFT", status: { notIn: ["CANCELLED", "PAYMENT_REJECTED"] } } },
    select: { id: true, recipientEmail: true, emailAttemptAt: true, emailSendCount: true, order: { select: { status: true } } },
  });
}

function revalidateGift() {
  revalidatePath("/[locale]/account/gifts", "page");
  revalidatePath("/[locale]/orders/[orderNumber]", "page");
}

/**
 * Sets, changes or (null) removes the recipient email. A changed address revokes the old link, so a
 * typo's email stops working; once paid, the new address gets the link right away. Sending to the
 * same address again keeps the link. Removing the email hands the link to the buyer instead.
 */
export async function updateGiftRecipient(giftId: string, emailInput: string | null): Promise<ManageGiftResult> {
  const user = await getCurrentUser();
  if (!user || !idSchema.safeParse(giftId).success) return { ok: false, code: "NOT_ALLOWED" };
  const parsed = recipientEmailSchema.safeParse(emailInput);
  if (!parsed.success || (parsed.data && !isGiftEmailEnabled())) return { ok: false, code: "INVALID_EMAIL" };
  const email = parsed.data;

  const now = new Date();
  const gift = await findOwnUnclaimedGift(giftId, user.id);
  if (!gift) return { ok: false, code: "NOT_ALLOWED" };
  const paid = gift.order.status === "COMPLETED";
  // Checked before anything changes, so a refused send does not revoke the link that is out there.
  if (email && paid && !canAttemptEmail(gift, now)) return { ok: false, code: "RESEND_LIMIT" };

  if (email !== gift.recipientEmail) {
    const { count } = await prisma.gift.updateMany({
      where: { id: gift.id, claimedAt: null },
      data: { recipientEmail: email, emailSentAt: null, tokenVersion: { increment: 1 } },
    });
    if (count !== 1) return { ok: false, code: "NOT_ALLOWED" };
    console.info("Gift recipient changed", { giftId, userId: user.id, hasEmail: email !== null });
  }
  const result = email && paid ? await deliverGiftEmail(gift.id, now) : "SKIPPED";
  revalidateGift();
  if (result === "LIMIT") return { ok: false, code: "RESEND_LIMIT" };
  return result === "FAILED" ? { ok: false, code: "SEND_FAILED" } : { ok: true };
}

/** Replaces a leaked link: the old one stops working at once. Only for a link the buyer holds. */
export async function rotateGiftLink(giftId: string): Promise<ManageGiftResult> {
  const user = await getCurrentUser();
  if (!user || !idSchema.safeParse(giftId).success) return { ok: false, code: "NOT_ALLOWED" };
  const gift = await findOwnUnclaimedGift(giftId, user.id);
  if (!gift || gift.recipientEmail || gift.order.status !== "COMPLETED") return { ok: false, code: "NOT_ALLOWED" };
  const { count } = await prisma.gift.updateMany({
    where: { id: gift.id, claimedAt: null },
    data: { tokenVersion: { increment: 1 } },
  });
  if (count !== 1) return { ok: false, code: "NOT_ALLOWED" };
  console.info("Gift link rotated", { giftId, userId: user.id });
  revalidateGift();
  return { ok: true };
}
