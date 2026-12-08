import "server-only";
import { prisma } from "@/lib/prisma/client";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { AdminOrderFilters } from "@/lib/orders/export";
import { lineWithoutFilesWhere } from "@/lib/products/delivery";

export const ADMIN_ORDERS_PAGE_SIZE = 20;
/** Hard cap for one CSV download; narrow the date range for more. */
export const ORDER_EXPORT_LIMIT = 5000;

/** Orders with a line (or a license) for a product in any of the folders; "none" = a product in no folder. */
function folderWhere(folders: string[]): Prisma.OrderWhereInput {
  const ids = folders.filter((f) => f !== "none");
  const product: Prisma.ProductWhereInput = {
    OR: [...(ids.length > 0 ? [{ folderId: { in: ids } }] : []), ...(folders.includes("none") ? [{ folderId: null }] : [])],
  };
  return { OR: [{ items: { some: { product } } }, { licenseRequest: { product } }] };
}

/** A paid gift nobody has claimed yet (shown as "รอดำเนินการ"). */
const unclaimedGiftWhere: Prisma.OrderWhereInput = { kind: "GIFT", status: "COMPLETED", gift: { is: { claimedAt: null } } };

/** Display statuses (see orderDisplayStatus) as a condition: COMPLETED leaves unclaimed gifts out. */
function statusWhere(statuses: AdminOrderFilters["statuses"]): Prisma.OrderWhereInput {
  const plain = statuses.filter((s) => s !== "GIFT_UNCLAIMED" && s !== "COMPLETED");
  const or: Prisma.OrderWhereInput[] = [];
  if (plain.length > 0) or.push({ status: { in: plain } });
  if (statuses.includes("COMPLETED")) or.push({ status: "COMPLETED", NOT: unclaimedGiftWhere });
  if (statuses.includes("GIFT_UNCLAIMED")) or.push(unclaimedGiftWhere);
  return { OR: or };
}

/**
 * Lines the store emails. A gift's files go to whoever claimed it, so its "emailed" mark lives on
 * the recipient's delivery order; an unclaimed gift has nothing to send yet.
 */
function deliveryWhere(delivery: NonNullable<AdminOrderFilters["delivery"]>): Prisma.OrderWhereInput {
  const lines: Prisma.OrderWhereInput = { items: { some: lineWithoutFilesWhere() } };
  if (delivery === "email") return { AND: [lines, { kind: { in: ["PRODUCT", "GIFT"] } }] };
  const sent = delivery === "emailSent" ? { not: null } : null;
  return {
    AND: [
      lines,
      {
        OR: [
          { kind: "PRODUCT", ...(sent ? {} : { status: "COMPLETED" as const }), filesEmailedAt: sent },
          { kind: "GIFT", gift: { is: { deliveryOrder: { is: { filesEmailedAt: sent } } } } },
        ],
      },
    ],
  };
}

function typeWhere(type: NonNullable<AdminOrderFilters["type"]>): Prisma.OrderWhereInput {
  switch (type) {
    case "product":
      return { kind: "PRODUCT" };
    case "gift":
      return { kind: "GIFT" };
    case "giftUnclaimed":
      return { kind: "GIFT", gift: { is: { claimedAt: null } } };
    case "giftClaimed":
      return { kind: "GIFT", gift: { is: { claimedAt: { not: null } } } };
    case "license":
      return { kind: "LICENSE" };
  }
}

function orderWhere(f: AdminOrderFilters): Prisma.OrderWhereInput {
  // A claimed gift's 0-baht delivery order is shown inside its gift's row, never as a row of its own.
  const and: Prisma.OrderWhereInput[] = [{ isGiftDelivery: false }];
  if (f.statuses.length > 0) and.push(statusWhere(f.statuses));
  if (f.delivery) and.push(deliveryWhere(f.delivery));
  if (f.type) and.push(typeWhere(f.type));
  if (f.folders.length > 0) and.push(folderWhere(f.folders));
  if (f.from || f.to) and.push({ createdAt: { ...(f.from ? { gte: f.from } : {}), ...(f.to ? { lte: f.to } : {}) } });
  if (f.q) {
    const q = { contains: f.q, mode: "insensitive" as const };
    and.push({
      OR: [
        { orderNumber: q },
        { user: { email: q } },
        { items: { some: { productNameTHSnapshot: q } } },
        { items: { some: { productNameENSnapshot: q } } },
        { licenseRequest: { productNameTHSnapshot: q } },
        { licenseRequest: { productNameENSnapshot: q } },
        // A gift is found by the address the buyer typed, the account that claimed it, or its delivery order number.
        { gift: { is: { recipientEmail: q } } },
        { gift: { is: { claimedBy: { is: { email: q } } } } },
        { gift: { is: { deliveryOrder: { is: { orderNumber: q } } } } },
      ],
    });
  }
  return { AND: and };
}

const ORDER_ROW_SELECT = {
  id: true,
  orderNumber: true,
  kind: true,
  isGiftDelivery: true,
  status: true,
  total: true,
  createdAt: true,
  paidAt: true,
  filesEmailedAt: true,
  user: { select: { email: true, displayName: true } },
  gift: {
    select: {
      senderName: true,
      message: true,
      recipientEmail: true,
      emailSentAt: true,
      claimedAt: true,
      claimedBy: { select: { email: true, displayName: true } },
      deliveryOrder: { select: { id: true, orderNumber: true, filesEmailedAt: true } },
    },
  },
  adminNote: { select: { body: true } },
  items: { orderBy: { id: "asc" }, select: { productNameTHSnapshot: true, variantNameTHSnapshot: true, finalPrice: true, cost: true } },
  // LICENSE orders have no items; the request's usage types are what was paid for.
  licenseRequest: {
    select: {
      productNameTHSnapshot: true,
      items: { orderBy: { id: "asc" }, select: { nameTHSnapshot: true, price: true } },
    },
  },
} satisfies Prisma.OrderSelect;

export type AdminOrderRow = Prisma.OrderGetPayload<{ select: typeof ORDER_ROW_SELECT }>;

const THUMB_SELECT = {
  orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
  take: 1,
  select: { imagePath: true, cardPath: true },
} satisfies Prisma.Product$imagesArgs;

/** The list row plus what the order summary popup shows; the CSV export keeps the lean select. */
const ORDER_LIST_SELECT = {
  ...ORDER_ROW_SELECT,
  subtotal: true,
  discount: true,
  items: {
    orderBy: { id: "asc" },
    select: {
      id: true,
      productId: true,
      addedWithProductId: true,
      productNameTHSnapshot: true,
      variantNameTHSnapshot: true,
      unitPrice: true,
      discount: true,
      finalPrice: true,
      cost: true,
      variantId: true,
      product: {
        select: {
          images: THUMB_SELECT,
          // Whether the line has a file yet; without one the store emails it.
          versions: { where: { isLatest: true }, take: 1, select: { files: { select: { variantId: true } } } },
        },
      },
    },
  },
  licenseRequest: {
    select: {
      productNameTHSnapshot: true,
      product: { select: { images: THUMB_SELECT } },
      items: { orderBy: { id: "asc" }, select: { id: true, nameTHSnapshot: true, price: true } },
    },
  },
} satisfies Prisma.OrderSelect;

export type AdminOrderListRow = Prisma.OrderGetPayload<{ select: typeof ORDER_LIST_SELECT }>;

export async function listAdminOrders(f: AdminOrderFilters) {
  const where = orderWhere(f);
  const [total, rows] = await prisma.$transaction([
    prisma.order.count({ where }),
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * ADMIN_ORDERS_PAGE_SIZE,
      take: ADMIN_ORDERS_PAGE_SIZE,
      select: ORDER_LIST_SELECT,
    }),
  ]);
  return { rows, total, pageCount: Math.max(1, Math.ceil(total / ADMIN_ORDERS_PAGE_SIZE)) };
}

/** Newest first, at most ORDER_EXPORT_LIMIT orders. */
export async function listOrdersForExport(f: AdminOrderFilters) {
  return prisma.order.findMany({
    where: orderWhere(f),
    orderBy: { createdAt: "desc" },
    take: ORDER_EXPORT_LIMIT,
    select: ORDER_ROW_SELECT,
  });
}

/** What an order is for, one line per product (or per license usage type). */
/** `cost`: recorded cost of a product line (null = not recorded yet); license lines have none (undefined). */
export function orderLines(o: AdminOrderRow): { name: string; price: Prisma.Decimal; cost?: Prisma.Decimal | null }[] {
  if (o.licenseRequest) {
    const product = o.licenseRequest.productNameTHSnapshot;
    return o.licenseRequest.items.map((i) => ({ name: `${product} — License: ${i.nameTHSnapshot}`, price: i.price }));
  }
  return o.items.map((i) => ({
    name: i.variantNameTHSnapshot ? `${i.productNameTHSnapshot} (${i.variantNameTHSnapshot})` : i.productNameTHSnapshot,
    price: i.finalPrice,
    cost: i.cost,
  }));
}
