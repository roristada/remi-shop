import { requireAdmin } from "@/lib/auth/guards";
import { listAdminHomeSections } from "@/lib/home-sections/queries";
import { getProductStatus } from "@/lib/products/status";
import { formatTHB, toHundredths } from "@/lib/pricing/calculate";
import { formatBangkokDateTime, toBangkokDateTimeLocal } from "@/lib/datetime";
import { previewImageSrc } from "@/lib/storage/public-url";
import {
  HomeSectionManager,
  type ManagedHomeSection,
  type ManagedSectionProduct,
  type SectionState,
} from "@/components/admin/home-section-manager";

function sectionState(s: { isActive: boolean; startAt: Date | null; endAt: Date | null }, now: Date): SectionState {
  if (!s.isActive) return "OFF";
  if (s.endAt && s.endAt <= now) return "ENDED";
  if (s.startAt && s.startAt > now) return "SCHEDULED";
  return "LIVE";
}

function windowLabel(startAt: Date | null, endAt: Date | null): string {
  if (!startAt && !endAt) return "แสดงตลอด";
  if (!endAt) return `ตั้งแต่ ${formatBangkokDateTime(startAt)}`;
  if (!startAt) return `ถึง ${formatBangkokDateTime(endAt)}`;
  return `${formatBangkokDateTime(startAt)} – ${formatBangkokDateTime(endAt)}`;
}

export default async function AdminHomeSectionsPage() {
  await requireAdmin();
  const { sections, products } = await listAdminHomeSections();
  const now = new Date();

  const allProducts: ManagedSectionProduct[] = products.map((p) => ({
    id: p.id,
    name: p.nameTH,
    price: formatTHB(toHundredths(p.price)),
    status: getProductStatus(p, now),
    imageUrl: p.images[0] ? previewImageSrc(p.images[0], "card") : null,
  }));
  const byId = new Map(allProducts.map((p) => [p.id, p]));

  const managed: ManagedHomeSection[] = sections.map((s) => ({
    id: s.id,
    titleTH: s.titleTH,
    titleEN: s.titleEN,
    subtitleTH: s.subtitleTH,
    subtitleEN: s.subtitleEN,
    startAt: toBangkokDateTimeLocal(s.startAt),
    endAt: toBangkokDateTimeLocal(s.endAt),
    windowLabel: windowLabel(s.startAt, s.endAt),
    isActive: s.isActive,
    state: sectionState(s, now),
    products: s.items.flatMap((i) => byId.get(i.productId) ?? []),
  }));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">ส่วนแสดงสินค้าหน้าแรก</h1>
        <p className="text-sm text-muted-foreground">
          สร้างแถวสินค้าพิเศษ เช่น ฮาโลวีน หรือคริสต์มาส แสดงบนหน้าแรกตามช่วงเวลาที่ตั้งไว้
        </p>
      </div>
      <HomeSectionManager sections={managed} allProducts={allProducts} />
    </div>
  );
}
