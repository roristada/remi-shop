import { addonNoteTH } from "@/lib/addons/rules";
import Link from "next/link";
import { Download, Gift, Mail, Search } from "lucide-react";
import { requireAdmin } from "@/lib/auth/guards";
import { formatBangkokDateTime } from "@/lib/datetime";
import { formatTHB, toHundredths } from "@/lib/pricing/calculate";
import { listFolderOptions } from "@/lib/products/admin-queries";
import { listAdminOrders, orderLines, ORDER_EXPORT_LIMIT, type AdminOrderListRow } from "@/lib/orders/admin-queries";
import {
  adminOrderParams,
  ORDER_DISPLAY_STATUSES,
  ORDER_DISPLAY_STATUS_LABEL_TH,
  orderDisplayStatus,
  parseAdminOrderFilters,
  TYPE_FILTERS,
  TYPE_FILTER_LABEL_TH,
} from "@/lib/orders/export";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { previewImageSrc } from "@/lib/storage/public-url";
import { Pagination } from "@/components/shared/pagination";
import { SelectInput } from "@/components/admin/form-controls";
import { MultiSelectFilter } from "@/components/admin/multi-select-filter";
import { toQueryString } from "@/lib/search-params";
import { ORDER_DISPLAY_STATUS_STYLES } from "@/components/cart/order-status-badge";
import { cn } from "@/lib/utils";
import { lineHasFiles } from "@/lib/downloads/rules";
import { OrderSummaryRow, OrderSummaryTrigger, type OrderSummary } from "@/components/admin/order-summary-dialog";

/** Product lines with no file yet: the store sends those by email. */
function emailLineIds(o: AdminOrderListRow): Set<string> {
  return new Set(o.items.filter((i) => !lineHasFiles(i.product.versions[0]?.files ?? [], i.variantId)).map((i) => i.id));
}

function money(v: AdminOrderListRow["total"]): string {
  return formatTHB(toHundredths(v));
}

/**
 * Who a row is about. A gift is one row for both of its orders: before anyone claims it, the buyer
 * (and the address they typed, if any); after, the recipient's account, with the buyer underneath.
 */
function rowPeople(o: AdminOrderListRow): { name: string; email: string; note: string | null } {
  const buyer = { name: o.user.displayName ?? "—", email: o.user.email };
  const g = o.gift;
  if (!g) return { ...buyer, note: null };
  if (g.claimedAt) {
    return g.claimedBy
      ? { name: g.claimedBy.displayName ?? "—", email: g.claimedBy.email, note: `ซื้อโดย: ${buyer.email}` }
      : { name: "ผู้รับ (บัญชีถูกลบแล้ว)", email: "—", note: `ซื้อโดย: ${buyer.email}` };
  }
  return { ...buyer, note: g.recipientEmail ? `ส่งลิงก์ให้: ${g.recipientEmail}` : "ผู้ซื้อส่งลิงก์ให้ผู้รับเอง" };
}

/**
 * State of the lines the store emails. A gift's files go to whoever claims it, so they wait for the
 * claim and are marked on the recipient's delivery order.
 */
function filesEmailState(o: AdminOrderListRow): { label: string; className: string; orderId: string | null; sentAt: Date | null } | null {
  if (o.status !== "COMPLETED" || (o.kind !== "PRODUCT" && o.kind !== "GIFT")) return null;
  const delivery = o.kind === "GIFT" ? o.gift?.deliveryOrder : null;
  if (o.kind === "GIFT" && !delivery) {
    return { label: "ส่งทางอีเมล · รอผู้รับกดรับ", className: "bg-secondary text-secondary-foreground", orderId: null, sentAt: null };
  }
  const sentAt = delivery ? delivery.filesEmailedAt : o.filesEmailedAt;
  return {
    label: sentAt ? "ส่งไฟล์ทางอีเมลแล้ว" : "รอส่งไฟล์ทางอีเมล",
    className: sentAt ? "bg-success/10 text-success" : "bg-warning/15 text-warning",
    orderId: delivery ? delivery.id : o.id,
    sentAt,
  };
}

/** Everything the summary popup shows, formatted here so the client gets plain strings. */
function toSummary(o: AdminOrderListRow): OrderSummary {
  const license = o.licenseRequest;
  const licenseImage = license?.product.images[0];
  const discount = toHundredths(o.discount);
  const emailed = emailLineIds(o);
  const status = orderDisplayStatus(o);
  const files = emailed.size > 0 ? filesEmailState(o) : null;
  const g = o.gift;
  return {
    orderId: o.id,
    orderNumber: o.orderNumber,
    createdAt: formatBangkokDateTime(o.createdAt),
    paidAt: o.paidAt ? formatBangkokDateTime(o.paidAt) : null,
    statusLabel: ORDER_DISPLAY_STATUS_LABEL_TH[status],
    statusClassName: ORDER_DISPLAY_STATUS_STYLES[status],
    isLicense: o.kind === "LICENSE",
    buyerName: o.user.displayName ?? "—",
    buyerEmail: o.user.email,
    lines: license
      ? license.items.map((i) => ({
          id: i.id,
          name: license.productNameTHSnapshot,
          detail: `License: ${i.nameTHSnapshot}`,
          emailDelivery: false,
          price: money(i.price),
          originalPrice: null,
          imageSrc: licenseImage ? previewImageSrc(licenseImage, "card") : null,
        }))
      : o.items.map((i) => {
          const image = i.product.images[0];
          return {
            id: i.id,
            name: i.productNameTHSnapshot,
            detail: [i.variantNameTHSnapshot, addonNoteTH(i, o.items)].filter(Boolean).join(" · ") || null,
            emailDelivery: emailed.has(i.id),
            price: money(i.finalPrice),
            originalPrice: toHundredths(i.discount) > 0 ? money(i.unitPrice) : null,
            imageSrc: image ? previewImageSrc(image, "card") : null,
          };
        }),
    subtotal: money(o.subtotal),
    discount: discount > 0 ? money(o.discount) : null,
    total: money(o.total),
    note: o.adminNote?.body ?? null,
    filesEmail:
      files?.orderId
        ? {
            orderId: files.orderId,
            sentAt: files.sentAt ? formatBangkokDateTime(files.sentAt) : null,
            to: g?.claimedBy?.email ?? null,
          }
        : undefined,
    gift: g
      ? {
          paid: o.status === "COMPLETED",
          senderName: g.senderName,
          message: g.message,
          recipientEmail: g.recipientEmail,
          linkEmailedAt: g.emailSentAt ? formatBangkokDateTime(g.emailSentAt) : null,
          claimed: g.claimedAt
            ? {
                at: formatBangkokDateTime(g.claimedAt),
                name: g.claimedBy?.displayName ?? (g.claimedBy ? "—" : "บัญชีถูกลบแล้ว"),
                email: g.claimedBy?.email ?? null,
                deliveryOrderNumber: g.deliveryOrder?.orderNumber ?? null,
              }
            : null,
          filesWaitForClaim: Boolean(files && !files.orderId),
        }
      : undefined,
  };
}

export default async function AdminOrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await requireAdmin();
  const sp = await searchParams;
  const filters = parseAdminOrderFilters(sp);
  const params = adminOrderParams(sp);
  const [{ rows, total, pageCount }, folders] = await Promise.all([listAdminOrders(filters), listFolderOptions()]);
  const exportQuery = toQueryString(params);
  const filtered = Boolean(
    filters.statuses.length > 0 ||
      filters.q ||
      filters.from ||
      filters.to ||
      filters.delivery ||
      filters.type ||
      filters.folders.length > 0,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">คำสั่งซื้อ</h1>
          <p className="text-sm text-muted-foreground">
            {filtered ? "ตรงเงื่อนไข" : "ทั้งหมด"} {total.toLocaleString("th-TH")} รายการ
          </p>
        </div>
        {/* A plain link: the route re-checks admin rights and applies the same filters. */}
        <Button asChild variant="outline" className="h-10 rounded-full px-5">
          <a href={`/admin/orders/export${exportQuery ? `?${exportQuery}` : ""}`}>
            <Download aria-hidden /> ดาวน์โหลด CSV
          </a>
        </Button>
      </div>

      <form className="flex flex-wrap items-end gap-2 rounded-2xl border bg-card p-3 shadow-soft" role="search">
        <label className="relative min-w-48 flex-1">
          <span className="sr-only">ค้นหา</span>
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={params.q} placeholder="เลขที่คำสั่งซื้อ อีเมล (รวมผู้รับของขวัญ) หรือชื่อสินค้า" className="h-10 rounded-xl pl-9" />
        </label>
        {/* "all" is a sentinel: it fails validation, i.e. "no filter". */}
        <MultiSelectFilter
          label="สถานะ"
          allLabel="ทุกสถานะ"
          name="status"
          defaultValue={filters.statuses}
          options={ORDER_DISPLAY_STATUSES.map((s) => ({ value: s, label: ORDER_DISPLAY_STATUS_LABEL_TH[s] }))}
          className="w-44"
        />
        <SelectInput
          label="ประเภท"
          hideLabel
          name="type"
          defaultValue={filters.type ?? "all"}
          options={[{ value: "all", label: "ทุกประเภท" }, ...TYPE_FILTERS.map((t) => ({ value: t, label: TYPE_FILTER_LABEL_TH[t] }))]}
          wrapperClassName="w-52 space-y-0"
        />
        <SelectInput
          label="การส่งไฟล์"
          hideLabel
          name="delivery"
          defaultValue={filters.delivery ?? "all"}
          options={[
            { value: "all", label: "ทุกการส่งไฟล์" },
            { value: "email", label: "ออเดอร์ส่งไฟล์ทางอีเมล (ทั้งหมด)" },
            { value: "emailPending", label: "ชำระแล้ว · รอส่งไฟล์ทางอีเมล" },
            { value: "emailSent", label: "ส่งไฟล์ทางอีเมลแล้ว" },
          ]}
          wrapperClassName="w-60 space-y-0"
        />
        <MultiSelectFilter
          label="โฟลเดอร์"
          allLabel="ทุกโฟลเดอร์"
          name="folder"
          defaultValue={filters.folders}
          options={[...folders.map((f) => ({ value: f.id, label: f.nameTH })), { value: "none", label: "ไม่มีโฟลเดอร์" }]}
          className="w-48"
        />
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          ตั้งแต่วันที่
          <Input type="date" name="from" defaultValue={params.from} className="h-10 w-40 rounded-xl" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          ถึงวันที่
          <Input type="date" name="to" defaultValue={params.to} className="h-10 w-40 rounded-xl" />
        </label>
        <Button type="submit" variant="secondary" className="h-10 rounded-xl px-4">
          กรอง
        </Button>
        {filtered && (
          <Button asChild variant="ghost" className="h-10 rounded-xl px-3">
            <Link href="/admin/orders">ล้าง</Link>
          </Button>
        )}
      </form>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card p-12 text-center">
          <p className="font-medium">ไม่พบคำสั่งซื้อ</p>
          {filtered && <p className="mt-1 text-sm text-muted-foreground">ลองเปลี่ยนตัวกรอง</p>}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border bg-card shadow-soft">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="hover:bg-transparent [&>th]:h-11 [&>th]:text-xs [&>th]:font-medium [&>th]:text-muted-foreground">
                <TableHead className="w-48 pl-4">คำสั่งซื้อ</TableHead>
                <TableHead className="w-56">ลูกค้า</TableHead>
                <TableHead className="hidden md:table-cell">สินค้า</TableHead>
                <TableHead className="w-28 pr-6 text-right">ยอดรวม</TableHead>
                <TableHead className="w-32 pr-4">สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((o) => {
                const lines = orderLines(o);
                const emailCount = emailLineIds(o).size;
                const files = emailCount > 0 ? filesEmailState(o) : null;
                const people = rowPeople(o);
                const g = o.gift;
                return (
                  <OrderSummaryRow key={o.id} summary={toSummary(o)}>
                    <TableCell className="pl-4 whitespace-nowrap">
                      <OrderSummaryTrigger>{o.orderNumber}</OrderSummaryTrigger>
                      <p className="text-xs text-muted-foreground">{formatBangkokDateTime(o.createdAt)}</p>
                      {/* Badges sit here, not in the products column, so phones see them too. */}
                      {g && (
                        <Badge className="mt-1 flex w-fit bg-primary/40 text-foreground">
                          <Gift aria-hidden />
                          {g.claimedAt
                            ? `ของขวัญ · รับแล้ว ${formatBangkokDateTime(g.claimedAt)}`
                            : o.status === "COMPLETED"
                              ? "ของขวัญ · ยังไม่มีคนรับ"
                              : "ของขวัญ"}
                        </Badge>
                      )}
                      {emailCount > 0 && (
                        <Badge className={cn("mt-1 flex w-fit", files ? files.className : "bg-secondary text-secondary-foreground")}>
                          <Mail aria-hidden />
                          {files ? files.label : `ส่งทางอีเมล ${emailCount === lines.length ? "ทั้งหมด" : `${emailCount} รายการ`}`}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="max-w-56">
                      <p className="truncate">{people.name}</p>
                      <p className="truncate text-xs text-muted-foreground">{people.email}</p>
                      {people.note && <p className="truncate text-xs text-muted-foreground">{people.note}</p>}
                    </TableCell>
                    <TableCell className="hidden max-w-0 md:table-cell">
                      <p className="flex items-center gap-1.5">
                        {o.kind === "LICENSE" && (
                          <Badge className="shrink-0 bg-secondary text-secondary-foreground">License</Badge>
                        )}
                        <span className="truncate" title={lines[0]?.name}>
                          {lines[0]?.name ?? "—"}
                        </span>
                      </p>
                      {lines.length > 1 && (
                        <p className="text-xs text-muted-foreground">และอีก {lines.length - 1} รายการ · คลิกเพื่อดูทั้งหมด</p>
                      )}
                    </TableCell>
                    <TableCell className="pr-6 text-right font-medium whitespace-nowrap tabular-nums">
                      {money(o.total)}
                    </TableCell>
                    <TableCell className="pr-4">
                      <Badge className={cn("whitespace-nowrap", ORDER_DISPLAY_STATUS_STYLES[orderDisplayStatus(o)])}>
                        {ORDER_DISPLAY_STATUS_LABEL_TH[orderDisplayStatus(o)]}
                      </Badge>
                      {orderDisplayStatus(o) === "GIFT_UNCLAIMED" && (
                        <p className="mt-1 text-xs text-muted-foreground">รอผู้รับกดรับของขวัญ</p>
                      )}
                    </TableCell>
                  </OrderSummaryRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Pagination page={filters.page} pageCount={pageCount} params={params} basePath="/admin/orders" />
      <p className="text-xs text-muted-foreground">
        CSV มี 1 แถวต่อสินค้า ตามตัวกรองที่เลือก (สูงสุด {ORDER_EXPORT_LIMIT.toLocaleString("th-TH")} คำสั่งซื้อล่าสุด)
      </p>
    </div>
  );
}
