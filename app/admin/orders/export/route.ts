import type { NextRequest } from "next/server";
import { requireAdmin } from "@/lib/auth/guards";
import { formatBangkokDateTime } from "@/lib/datetime";
import { listOrdersForExport, orderLines } from "@/lib/orders/admin-queries";
import { ORDER_DISPLAY_STATUS_LABEL_TH, orderDisplayStatus, parseAdminOrderFilters, toCsv } from "@/lib/orders/export";
import { toSearchParams } from "@/lib/search-params";
import { toHundredths } from "@/lib/pricing/calculate";

const HEADER = [
  "วันเวลาสั่งซื้อ",
  "เลขที่คำสั่งซื้อ",
  "ชื่อผู้ซื้อ",
  "อีเมล",
  "สินค้า",
  "ราคา (บาท)",
  "ต้นทุน (บาท)",
  "กำไร (บาท)",
  "ยอดรวมคำสั่งซื้อ (บาท)",
  "สถานะ",
  "ชำระเงินเมื่อ",
  "ของขวัญ",
  "อีเมลผู้รับที่ผู้ซื้อระบุ",
  "บัญชีผู้รับ (อีเมล)",
  "รับของขวัญเมื่อ",
];

const baht = (v: { toString(): string }) => toHundredths(v) / 100;

/**
 * CSV of the orders matching the admin list filters: one row per product in each order. A gift is
 * its purchase order (buyer, price paid) with the recipient in the gift columns; its 0-baht delivery
 * order is not listed separately, as on the page.
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdmin();
  const sp = toSearchParams(request.nextUrl.searchParams);
  const orders = await listOrdersForExport(parseAdminOrderFilters(sp));

  const rows = orders.flatMap((o) => {
    const lines = orderLines(o);
    const base = [
      formatBangkokDateTime(o.createdAt),
      o.orderNumber,
      o.user.displayName ?? "",
      o.user.email,
    ];
    const g = o.gift;
    const tail = [
      baht(o.total),
      ORDER_DISPLAY_STATUS_LABEL_TH[orderDisplayStatus(o)],
      o.paidAt ? formatBangkokDateTime(o.paidAt) : "",
      g ? (g.claimedAt ? "รับแล้ว" : "ยังไม่มีคนรับ") : "",
      g?.recipientEmail ?? "",
      g?.claimedBy?.email ?? "",
      g?.claimedAt ? formatBangkokDateTime(g.claimedAt) : "",
    ];
    return lines.length > 0
      ? lines.map((l) => {
          // Only completed product lines have a cost; an unrecorded one is said so, never shown as 0.
          const costed = o.status === "COMPLETED" && l.cost !== undefined;
          const cost = !costed ? "" : l.cost == null ? "รอระบุต้นทุน" : baht(l.cost);
          const profit = typeof cost === "number" ? Math.round((baht(l.price) - cost) * 100) / 100 : "";
          return [...base, l.name, baht(l.price), cost, profit, ...tail];
        })
      : [[...base, "", "", "", "", ...tail]];
  });

  console.info("[orders] exported", { adminId: admin.id, orders: orders.length });
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  return new Response(toCsv(HEADER, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
