import "server-only";
import { prisma } from "@/lib/prisma/client";
import type { Prisma } from "@/lib/generated/prisma/client";

/** Admin list cap — sections are hand-made, so a single page is plenty. */
const MAX_ADMIN_SECTIONS = 50;
/** Upper bound for the product picker; the catalog of a single seller stays well below it. */
const ADMIN_PRODUCT_LIMIT = 1000;

/** Sections showing right now: switched on and inside their window (server time). */
export const liveHomeSectionWhere = (now: Date): Prisma.HomeSectionWhereInput => ({
  isActive: true,
  OR: [{ startAt: null }, { startAt: { lte: now } }],
  AND: [{ OR: [{ endAt: null }, { endAt: { gt: now } }] }],
});

export const HOME_SECTION_ORDER = [
  { sortOrder: "asc" },
  { createdAt: "asc" },
] satisfies Prisma.HomeSectionOrderByWithRelationInput[];

const ADMIN_PRODUCT_SELECT = {
  id: true,
  nameTH: true,
  price: true,
  publishStatus: true,
  saleStartAt: true,
  saleEndAt: true,
  images: {
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    take: 1,
    select: { imagePath: true, cardPath: true },
  },
} satisfies Prisma.ProductSelect;

/** Sections in display order with their product ids, plus every product for the picker. */
export async function listAdminHomeSections() {
  const [sections, products] = await prisma.$transaction([
    prisma.homeSection.findMany({
      orderBy: HOME_SECTION_ORDER,
      take: MAX_ADMIN_SECTIONS,
      select: {
        id: true,
        titleTH: true,
        titleEN: true,
        subtitleTH: true,
        subtitleEN: true,
        startAt: true,
        endAt: true,
        isActive: true,
        items: { orderBy: { sortOrder: "asc" }, select: { productId: true } },
      },
    }),
    prisma.product.findMany({
      orderBy: { createdAt: "desc" },
      take: ADMIN_PRODUCT_LIMIT,
      select: ADMIN_PRODUCT_SELECT,
    }),
  ]);
  return { sections, products };
}
