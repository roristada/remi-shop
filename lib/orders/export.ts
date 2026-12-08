import type { OrderStatus } from "@/lib/generated/prisma/enums";
import { isUuid, manyParam, oneParam as one, type SearchParams } from "@/lib/search-params";

// Pure helpers for the admin order list and its CSV export (no DB).

export const ORDER_STATUSES = [
  "PENDING_PAYMENT",
  "WAITING_REVIEW",
  "PAYMENT_REJECTED",
  "COMPLETED",
  "CANCELLED",
] as const satisfies readonly OrderStatus[];

export const ORDER_STATUS_LABEL_TH: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "รอชำระเงิน",
  WAITING_REVIEW: "รอตรวจสลิป",
  PAYMENT_REJECTED: "สลิปไม่ผ่าน",
  COMPLETED: "สำเร็จ",
  CANCELLED: "ยกเลิก",
};

/**
 * What the admin list shows and filters by. A paid gift nobody has claimed yet is stored as
 * COMPLETED (the sale is done) but shown as GIFT_UNCLAIMED, "waiting", until the recipient claims it.
 */
export type OrderDisplayStatus = OrderStatus | "GIFT_UNCLAIMED";

export const ORDER_DISPLAY_STATUSES = [
  "PENDING_PAYMENT",
  "WAITING_REVIEW",
  "PAYMENT_REJECTED",
  "GIFT_UNCLAIMED",
  "COMPLETED",
  "CANCELLED",
] as const satisfies readonly OrderDisplayStatus[];

export const ORDER_DISPLAY_STATUS_LABEL_TH: Record<OrderDisplayStatus, string> = {
  ...ORDER_STATUS_LABEL_TH,
  GIFT_UNCLAIMED: "รอดำเนินการ",
};

export function orderDisplayStatus(o: {
  status: OrderStatus;
  kind: string;
  gift: { claimedAt: Date | null } | null;
}): OrderDisplayStatus {
  return o.status === "COMPLETED" && o.kind === "GIFT" && o.gift && !o.gift.claimedAt ? "GIFT_UNCLAIMED" : o.status;
}

/** Order type filter: ordinary purchases, gifts (any / not yet claimed / claimed) or licenses. */
export const TYPE_FILTERS = ["product", "gift", "giftUnclaimed", "giftClaimed", "license"] as const;
export type TypeFilter = (typeof TYPE_FILTERS)[number];

export const TYPE_FILTER_LABEL_TH: Record<TypeFilter, string> = {
  product: "สินค้าทั่วไป",
  gift: "ของขวัญ (ทั้งหมด)",
  giftUnclaimed: "ของขวัญ · ยังไม่มีคนรับ",
  giftClaimed: "ของขวัญ · รับแล้ว",
  license: "License",
};

export const DELIVERY_FILTERS = ["email", "emailPending", "emailSent"] as const;
export type DeliveryFilter = (typeof DELIVERY_FILTERS)[number];

export type AdminOrderFilters = {
  /** Any of these (display) statuses; empty = all. */
  statuses: OrderDisplayStatus[];
  /** Order number, customer or gift recipient email, or product name (contains, case-insensitive). */
  q?: string;
  /** Inclusive bounds of the Bangkok calendar days picked in the form. */
  from?: Date;
  to?: Date;
  /**
   * "email": product orders with a line that has no file yet, so the store emails it.
   * "emailPending" / "emailSent": of those, paid ones not yet / already marked as emailed.
   */
  delivery?: DeliveryFilter;
  type?: TypeFilter;
  /** Folder ids: orders with a product currently filed in any of them ("none": a product in no folder). Empty = all. */
  folders: string[];
  page: number;
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const isOrderStatus = (v: string): v is OrderDisplayStatus => (ORDER_DISPLAY_STATUSES as readonly string[]).includes(v);
const isFolderFilter = (v: string): v is string => v === "none" || isUuid(v);

/** `<input type="date">` value as the start or end of that day in Asia/Bangkok. */
function bangkokDay(value: string | undefined, edge: "start" | "end"): Date | undefined {
  if (!value || !DATE.test(value)) return undefined;
  const d = new Date(`${value}T${edge === "start" ? "00:00:00.000" : "23:59:59.999"}+07:00`);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

export function parseAdminOrderFilters(sp: SearchParams): AdminOrderFilters {
  const statuses = manyParam(sp.status, isOrderStatus);
  const q = one(sp.q)?.trim().slice(0, 100) || undefined;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(one(sp.page) ?? "1", 10) || 1));
  const delivery = DELIVERY_FILTERS.find((d) => d === one(sp.delivery));
  const type = TYPE_FILTERS.find((t) => t === one(sp.type));
  const folders = manyParam(sp.folder, isFolderFilter);
  return { statuses, q, from: bangkokDay(one(sp.from), "start"), to: bangkokDay(one(sp.to), "end"), delivery, type, folders, page };
}

/** Filters as query params (for pagination and the export link). */
export function adminOrderParams(sp: SearchParams): Record<string, string | string[] | undefined> {
  const keep = (k: string) => one(sp[k]) || undefined;
  return {
    status: manyParam(sp.status, isOrderStatus),
    q: keep("q"),
    from: keep("from"),
    to: keep("to"),
    delivery: keep("delivery"),
    type: keep("type"),
    folder: manyParam(sp.folder, isFolderFilter),
  };
}

const FORMULA_START = /^[=+\-@\t\r]/;

/**
 * One CSV field. Text starting with a formula character is prefixed with `'` so Excel or Sheets
 * never evaluates customer-supplied values (CSV injection).
 */
export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** UTF-8 BOM so Excel opens Thai text correctly; CRLF line endings per RFC 4180. */
export function toCsv(header: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [header, ...rows].map((r) => r.map(csvCell).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}
