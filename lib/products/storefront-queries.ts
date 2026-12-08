import "server-only";
import { salesOrderWhere } from "@/lib/orders/sales";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { pickRandom, pickRandomPreferring, RANDOM_BANNER_POOL } from "@/lib/banners/random";
import { prisma } from "@/lib/prisma/client";
import { CATALOG_CACHE_SECONDS, CATALOG_CACHE_TAG } from "@/lib/products/revalidate";
import type { Prisma } from "@/lib/generated/prisma/client";
import { localized } from "@/i18n/localize";
import { calculateProductPrice, type ProductPrice } from "@/lib/pricing/calculate";
import { getProductStatus, type ProductStatus } from "@/lib/products/status";
import {
  isSoldOut,
  stockTakenCountSelect,
  stockTakingOrderWhere,
  toStockInfo,
  variantStockTakenCountSelect,
  type StockInfo,
} from "@/lib/products/stock";
import { previewImageSrc } from "@/lib/storage/public-url";
import { listActiveSoftwareTags } from "@/lib/software-tags/queries";
import { ratingAverage } from "@/lib/reviews/rules";
import { HOME_SECTION_ORDER, liveHomeSectionWhere } from "@/lib/home-sections/queries";
import { getAnnouncementBar, getRandomBannerSettings, listLiveBanners } from "@/lib/banners/queries";
import {
  activeDiscountWhere,
  browsableProductWhere,
  COMING_SOON_ORDER,
  comingSoonWhere,
  facetBaseWhere,
  type FacetFilters,
  listedProductWhere,
  PRICE_BUCKETS,
  priceBucketWhere,
  SHOP_PAGE_SIZE,
  shopOrderBy,
  shopSearchWhere,
  type PriceBucketKey,
  type ShopFilters,
} from "@/lib/products/storefront";

// Storefront reads only. Never select storage paths of digital files here.

/** Never a real user id (Supabase Auth never issues the nil UUID) — a guest-safe "matches nothing". */
const NO_USER = "00000000-0000-0000-0000-000000000000";

/**
 * `userId` folds in this viewer's wishlist membership in the same query (the nil-UUID sentinel
 * for guests matches no row, so the shape stays identical either way).
 */
function cardSelect(userId: string | null, now: Date) {
  return {
    id: true,
    slug: true,
    nameTH: true,
    nameEN: true,
    price: true,
    discountPercent: true,
    discountStartAt: true,
    discountEndAt: true,
    publishStatus: true,
    saleStartAt: true,
    saleEndAt: true,
    ratingCount: true,
    ratingSum: true,
    soldCount: true,
    addonOnly: true,
    category: { select: { slug: true, nameTH: true, nameEN: true } },
    images: {
      orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
      take: 1,
      select: { imagePath: true, cardPath: true, detailPath: true, altTextTH: true, altTextEN: true },
    },
    wishlist: { where: { userId: userId ?? NO_USER }, select: { userId: true }, take: 1 },
    stockLimit: true,
    _count: { select: { ...stockTakenCountSelect(now), variants: true } },
    variants: {
      where: { isActive: true },
      select: {
        price: true,
        discountPercent: true,
        discountStartAt: true,
        discountEndAt: true,
        stockLimit: true,
        _count: { select: variantStockTakenCountSelect(now) },
      },
    },
  } satisfies Prisma.ProductSelect;
}

type CardRow = Prisma.ProductGetPayload<{ select: ReturnType<typeof cardSelect> }>;

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
  image: { url: string; alt: string } | null;
  price: ProductPrice;
  status: ProductStatus;
  wishlisted: boolean;
  rating: { average: number; count: number };
  /** Units sold: lines of completed product orders (all variants), all time (Product.soldCount). */
  soldCount: number;
  /** null = unlimited (no stock shown). Always null for a product with variants. */
  stock: StockInfo;
  /** Price is the cheapest active variant's ("from"). */
  priceFrom: boolean;
  /** Every active variant is sold out (products with variants only). */
  variantsSoldOut: boolean;
  /** ISO sale start while the product is SCHEDULED (card countdown); null otherwise. */
  opensAt: string | null;
  /** Server time at render, so the card countdown can correct a wrong browser clock. */
  serverNow: string;
  /** Sold only with a product that offers it (card shows an "Add-on" tag). */
  addonOnly: boolean;
};

/** Card price and stock: the product's own, or for a product with variants the cheapest active one. */
function cardPricing(row: CardRow, now: Date): Pick<ProductCardData, "price" | "stock" | "priceFrom" | "variantsSoldOut"> {
  if (row._count.variants === 0) {
    return {
      price: calculateProductPrice(row, now),
      stock: toStockInfo(row.stockLimit, row._count.orderItems),
      priceFrom: false,
      variantsSoldOut: false,
    };
  }
  const prices = row.variants.map((v) => calculateProductPrice(v, now));
  const cheapest = prices.reduce<ReturnType<typeof calculateProductPrice> | null>(
    (min, p) => (min === null || p.finalPrice < min.finalPrice ? p : min),
    null,
  );
  return {
    // No active variant: the product's own price, only for display (it cannot be bought).
    price: cheapest ?? calculateProductPrice(row, now),
    stock: null,
    priceFrom: row.variants.length > 1,
    variantsSoldOut: allVariantsSoldOut(row.variants),
  };
}

type StockVariant = { stockLimit: number | null; _count: { orderItems: number } };

/** Every active variant is sold out (false when there are none). */
function allVariantsSoldOut(variants: StockVariant[]): boolean {
  return variants.length > 0 && variants.every((v) => isSoldOut(toStockInfo(v.stockLimit, v._count.orderItems)));
}

/**
 * Sold-out products right now, by the same rule as the card badge. Stock comes from order counts,
 * which Prisma can't sort or filter on, so this reads only the stock-limited products (a small set).
 */
async function soldOutProductIds(now: Date): Promise<string[]> {
  const rows = await prisma.product.findMany({
    where: {
      AND: [
        browsableProductWhere(),
        { OR: [{ stockLimit: { not: null } }, { variants: { some: { isActive: true, stockLimit: { not: null } } } }] },
      ],
    },
    select: {
      id: true,
      stockLimit: true,
      _count: { select: { ...stockTakenCountSelect(now), variants: true } },
      variants: {
        where: { isActive: true },
        select: { stockLimit: true, _count: { select: variantStockTakenCountSelect(now) } },
      },
    },
  });
  return rows
    .filter((r) =>
      r._count.variants === 0 ? isSoldOut(toStockInfo(r.stockLimit, r._count.orderItems)) : allVariantsSoldOut(r.variants),
    )
    .map((r) => r.id);
}

/** Buyable now or coming soon. Everything else browsable (closed, ended, sold out) sorts after it. */
async function buyableWhere(now: Date): Promise<Prisma.ProductWhereInput> {
  const soldOut = await soldOutProductIds(now);
  return { AND: [listedProductWhere(now), ...(soldOut.length > 0 ? [{ id: { notIn: soldOut } }] : [])] };
}

type Tier<T> = { count: () => Promise<number>; find: (skip: number, take: number) => Promise<T[]> };

/**
 * One page over two tiers, rows matching `buyable` first and then the rest, each in the caller's
 * own order, so unavailable products always sit at the end of a listing.
 */
async function tieredPage<T>(
  tier: (where: Prisma.ProductWhereInput) => Tier<T>,
  buyable: Prisma.ProductWhereInput,
  skip: number,
  take: number,
): Promise<{ total: number; rows: T[] }> {
  const first = tier(buyable);
  const rest = tier({ NOT: buyable });
  const [firstTotal, restTotal] = await Promise.all([first.count(), rest.count()]);
  const fromFirst = Math.max(0, Math.min(take, firstTotal - skip));
  const fromRest = take - fromFirst;
  const [a, b] = await Promise.all([
    fromFirst > 0 ? first.find(skip, fromFirst) : Promise.resolve([]),
    fromRest > 0 ? rest.find(Math.max(0, skip - firstTotal), fromRest) : Promise.resolve([]),
  ]);
  return { total: firstTotal + restTotal, rows: [...a, ...b] };
}

function toCard(row: CardRow, locale: string, now: Date): ProductCardData {
  const name = localized(locale, row.nameTH, row.nameEN);
  const image = row.images[0];
  return {
    id: row.id,
    slug: row.slug,
    name,
    categoryName: localized(locale, row.category.nameTH, row.category.nameEN),
    image: image
      ? { url: previewImageSrc(image, "card"), alt: localized(locale, image.altTextTH, image.altTextEN) || name }
      : null,
    ...cardPricing(row, now),
    status: getProductStatus(row, now),
    opensAt: getProductStatus(row, now) === "SCHEDULED" && row.saleStartAt ? row.saleStartAt.toISOString() : null,
    serverNow: now.toISOString(),
    wishlisted: row.wishlist.length > 0,
    rating: { average: ratingAverage(row.ratingSum, row.ratingCount), count: row.ratingCount },
    soldCount: row.soldCount,
    addonOnly: row.addonOnly,
  };
}

export async function listShopProducts(
  filters: ShopFilters & { categoryId?: string; folderId?: string },
  locale: string,
  now: Date = new Date(),
  userId: string | null = null,
) {
  // Both lookups at once: each is a round trip to the database.
  const lookupCategories = !filters.categoryId && filters.category.length > 0;
  const [matched, buyable] = await Promise.all([
    lookupCategories
      ? prisma.category.findMany({ where: { slug: { in: filters.category }, status: "ACTIVE" }, select: { id: true } })
      : [],
    buyableWhere(now),
  ]);
  const and: Prisma.ProductWhereInput[] = [browsableProductWhere()];
  // A fixed route category (category/folder page) wins over the sidebar's multi-select.
  if (filters.categoryId) and.push({ categoryId: filters.categoryId });
  else if (lookupCategories) and.push({ categoryId: { in: matched.map((c) => c.id) } });
  if (filters.folderId) and.push({ folderId: filters.folderId });
  if (filters.software.length > 0) and.push({ softwareTags: { some: { softwareTagId: { in: filters.software } } } });
  if (filters.price) and.push(priceBucketWhere(filters.price));
  if (filters.q) and.push(shopSearchWhere(filters.q));
  if (filters.sale) and.push(listedProductWhere(now), activeDiscountWhere(now));
  if (filters.soon) and.push(comingSoonWhere(now));
  // Coming soon reads best by opening date; an explicit price/name sort still wins.
  const orderBy = filters.soon && filters.sort === "newest" ? COMING_SOON_ORDER : shopOrderBy(filters.sort, locale);

  const { total, rows } = await tieredPage(
    (tier) => {
      const where: Prisma.ProductWhereInput = { AND: [...and, tier] };
      return {
        count: () => prisma.product.count({ where }),
        find: (skip, take) => prisma.product.findMany({ where, orderBy, skip, take, select: cardSelect(userId, now) }),
      };
    },
    buyable,
    (filters.page - 1) * SHOP_PAGE_SIZE,
    SHOP_PAGE_SIZE,
  );

  return {
    items: rows.map((r) => toCard(r, locale, now)),
    total,
    pageCount: Math.max(1, Math.ceil(total / SHOP_PAGE_SIZE)),
  };
}

export async function listNewestProducts(locale: string, take = 8, now: Date = new Date(), userId: string | null = null) {
  const rows = await prisma.product.findMany({
    where: listedProductWhere(now),
    orderBy: shopOrderBy("newest", locale),
    take,
    select: cardSelect(userId, now),
  });
  return rows.map((r) => toCard(r, locale, now));
}

/**
 * Home banner carousel: `take` products picked at random on every call from what can be bought right
 * now (listed, open, not sold out) and has a picture, optionally within one folder. Returns each
 * card with a larger picture for the banner.
 */
export async function listRandomBannerProducts(locale: string, take: number, folderId: string | null, now: Date = new Date()) {
  const buyable = await buyableWhere(now);
  const pool = await prisma.product.findMany({
    where: { AND: [buyable, openNowWhere(now), { images: { some: {} } }, ...(folderId ? [{ folderId }] : [])] },
    orderBy: { publishedAt: "desc" },
    take: RANDOM_BANNER_POOL,
    select: { id: true },
  });
  const ids = pickRandom(pool.map((p) => p.id), take);
  if (ids.length === 0) return [];
  const rows = await prisma.product.findMany({ where: { id: { in: ids } }, select: cardSelect(null, now) });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return [];
    const card = toCard(row, locale, now);
    // Variant-only products whose options are all off or sold out are skipped like on the shelves.
    if (card.status !== "ACTIVE" || card.variantsSoldOut || !row.images[0]) return [];
    return [{ card, imageUrl: previewImageSrc(row.images[0], "detail") }];
  });
}

/** Home "discover" row size. */
export const DISCOVER_SIZE = 8;

/**
 * Ids of everything a visitor could buy right now (listed, open, not sold out, has a picture),
 * newest first and capped like the banner pool. Ids only, so it is cheap to keep in the home cache.
 */
async function listDiscoverPool(now: Date): Promise<string[]> {
  const buyable = await buyableWhere(now);
  const rows = await prisma.product.findMany({
    where: { AND: [buyable, openNowWhere(now), { images: { some: {} } }] },
    orderBy: { publishedAt: "desc" },
    take: RANDOM_BANNER_POOL,
    select: { id: true },
  });
  return rows.map((r) => r.id);
}

/**
 * Home "discover" row: a fresh random pick from `pool` on every visit, preferring products not
 * already on another shelf (`shownIds`), so customers come across things they would otherwise miss.
 * Cards are read live (with this viewer's wishlist), and anything that stopped being buyable since
 * the pool was cached is dropped.
 */
export async function listDiscoverProducts(
  locale: string,
  pool: readonly string[],
  shownIds: ReadonlySet<string>,
  userId: string | null,
  now: Date,
): Promise<ProductCardData[]> {
  const ids = pickRandomPreferring(pool, shownIds, DISCOVER_SIZE);
  if (ids.length === 0) return [];
  const rows = await prisma.product.findMany({ where: { id: { in: ids } }, select: cardSelect(userId, now) });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const row = byId.get(id);
    if (!row) return [];
    const card = toCard(row, locale, now);
    return card.status === "ACTIVE" && !card.variantsSoldOut ? [card] : [];
  });
}

/** Selling right now: sale window already open (or not set). `listedProductWhere` excludes ended ones. */
const openNowWhere = (now: Date): Prisma.ProductWhereInput => ({
  OR: [{ saleStartAt: null }, { saleStartAt: { lte: now } }],
});

/** Homepage "on sale" row: an active discount, biggest discount first. Empty when nothing qualifies. */
export async function listOnSaleProducts(locale: string, take = 4, now: Date = new Date(), userId: string | null = null) {
  const rows = await prisma.product.findMany({
    where: { AND: [listedProductWhere(now), openNowWhere(now), activeDiscountWhere(now)] },
    orderBy: [{ discountPercent: "desc" }, { publishedAt: "desc" }],
    take,
    select: cardSelect(userId, now),
  });
  return rows.map((r) => toCard(r, locale, now));
}

/** How far back "trending" looks at paid orders. */
export const TRENDING_WINDOW_DAYS = 30;

/**
 * Homepage "trending" row: products with the most paid orders in the last TRENDING_WINDOW_DAYS,
 * among those buyable right now. Counts order lines, so two variants in one order count twice.
 * Empty when nothing sold in the window.
 */
export async function listTrendingProducts(locale: string, take = 4, now: Date = new Date(), userId: string | null = null) {
  const since = new Date(now.getTime() - TRENDING_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const top = await prisma.orderItem.groupBy({
    by: ["productId"],
    where: {
      order: { status: "COMPLETED", ...salesOrderWhere, paidAt: { gte: since } },
      product: { AND: [listedProductWhere(now), openNowWhere(now)] },
    },
    _count: { productId: true },
    orderBy: [{ _count: { productId: "desc" } }, { productId: "asc" }],
    take,
  });
  if (top.length === 0) return [];

  const rows = await prisma.product.findMany({
    where: { id: { in: top.map((t) => t.productId) } },
    select: cardSelect(userId, now),
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return top.flatMap((t) => {
    const row = byId.get(t.productId);
    return row ? [toCard(row, locale, now)] : [];
  });
}

/** Homepage "limited time" row: on sale now with an end date, ending soonest first. */
export async function listLimitedTimeProducts(
  locale: string,
  take = 4,
  now: Date = new Date(),
  userId: string | null = null,
) {
  const rows = await prisma.product.findMany({
    where: { AND: [listedProductWhere(now), openNowWhere(now), { saleEndAt: { gt: now } }] },
    orderBy: { saleEndAt: "asc" },
    take,
    select: cardSelect(userId, now),
  });
  return rows.map((r) => toCard(r, locale, now));
}

/**
 * Homepage "coming soon" row: published with an opening date still ahead, opening soonest first.
 * Customers can open the page and see previews; buying waits for the opening (server-checked).
 */
export async function listComingSoonProducts(locale: string, take = 4, now: Date = new Date(), userId: string | null = null) {
  const rows = await prisma.product.findMany({
    where: comingSoonWhere(now),
    orderBy: COMING_SOON_ORDER,
    take,
    select: cardSelect(userId, now),
  });
  return rows.map((r) => toCard(r, locale, now));
}

/** Most admin-made sections the home page shows at once, and cards in each. */
export const MAX_LIVE_HOME_SECTIONS = 6;
export const HOME_SECTION_SIZE = 8;

export type HomeSectionRow = { id: string; title: string; subtitle: string | null; items: ProductCardData[] };

/**
 * Admin-made home rows running now, each with its products in admin order. Unpublished and
 * ended products drop out on their own; sections left empty are skipped.
 */
export async function listLiveHomeSections(
  locale: string,
  now: Date = new Date(),
  userId: string | null = null,
): Promise<HomeSectionRow[]> {
  const sections = await prisma.homeSection.findMany({
    where: liveHomeSectionWhere(now),
    orderBy: HOME_SECTION_ORDER,
    take: MAX_LIVE_HOME_SECTIONS,
    select: { id: true, titleTH: true, titleEN: true, subtitleTH: true, subtitleEN: true },
  });
  // One lookup per section; live sections are few (capped above).
  const items = await Promise.all(
    sections.map((s) =>
      prisma.homeSectionItem.findMany({
        where: { sectionId: s.id, product: listedProductWhere(now) },
        orderBy: { sortOrder: "asc" },
        take: HOME_SECTION_SIZE,
        select: { product: { select: cardSelect(userId, now) } },
      }),
    ),
  );
  return sections
    .map((s, i) => ({
      id: s.id,
      title: localized(locale, s.titleTH, s.titleEN),
      subtitle: localized(locale, s.subtitleTH, s.subtitleEN) || null,
      items: items[i].map((it) => toCard(it.product, locale, now)),
    }))
    .filter((s) => s.items.length > 0);
}

/** Home page data may be this stale; admin edits to products, sections and banners expire it at once. */
const HOME_CACHE_SECONDS = 60;

export type HomeShelfSizes = { newest: number; rail: number; onSale: number };

/**
 * Everything on the home page that is the same for every visitor, read as a guest (no wishlist).
 * Shared across requests so a visit costs no database round trips on a cache hit. Prices and
 * sale states are computed at fill time, so they can lag up to HOME_CACHE_SECONDS behind a sale
 * or discount boundary on this page only; product pages, cart and checkout always recompute.
 */
const cachedHomeCatalog = unstable_cache(
  async (locale: string, sizes: HomeShelfSizes) => {
    const now = new Date();
    const [newest, trending, onSale, limitedTime, comingSoon, sections, categories, banners, notice, randomSettings, discoverPool] =
      await Promise.all([
        listNewestProducts(locale, sizes.newest, now),
        listTrendingProducts(locale, sizes.rail, now),
        listOnSaleProducts(locale, sizes.onSale, now),
        listLimitedTimeProducts(locale, sizes.rail, now),
        listComingSoonProducts(locale, sizes.rail, now),
        listLiveHomeSections(locale, now),
        listShopCategories(now),
        listLiveBanners(now),
        getAnnouncementBar(),
        getRandomBannerSettings(),
        listDiscoverPool(now),
      ]);
    return { newest, trending, onSale, limitedTime, comingSoon, sections, categories, banners, notice, randomSettings, discoverPool };
  },
  ["home-catalog"],
  { tags: [CATALOG_CACHE_TAG], revalidate: HOME_CACHE_SECONDS },
);

/** A cache hit comes back as JSON: restore the date, this viewer's heart and the render time. */
function reviveCard(card: ProductCardData, wished: ReadonlySet<string>, now: Date): ProductCardData {
  const endsAt = card.price.discountEndsAt;
  return {
    ...card,
    price: { ...card.price, discountEndsAt: endsAt === null ? null : new Date(endsAt) },
    wishlisted: wished.has(card.id),
    serverNow: now.toISOString(),
  };
}

/**
 * Home page catalog for one viewer: the shared cached data plus, for a signed-in viewer, one
 * wishlist lookup over the products shown.
 */
export async function getHomeCatalog(locale: string, sizes: HomeShelfSizes, userId: string | null, now: Date) {
  const data = await cachedHomeCatalog(locale, sizes);
  const shelves = [data.newest, data.trending, data.onSale, data.limitedTime, data.comingSoon, ...data.sections.map((s) => s.items)];
  let wished: ReadonlySet<string> = new Set();
  if (userId) {
    const ids = [...new Set(shelves.flat().map((c) => c.id))];
    const rows =
      ids.length > 0
        ? await prisma.wishlist.findMany({ where: { userId, productId: { in: ids } }, select: { productId: true } })
        : [];
    wished = new Set(rows.map((r) => r.productId));
  }
  const revive = (cards: ProductCardData[]) => cards.map((c) => reviveCard(c, wished, now));
  return {
    ...data,
    newest: revive(data.newest),
    trending: revive(data.trending),
    onSale: revive(data.onSale),
    limitedTime: revive(data.limitedTime),
    comingSoon: revive(data.comingSoon),
    sections: data.sections.map((s) => ({ ...s, items: revive(s.items) })),
  };
}

/** Pictures of a product's active options (option id → picture path). */
export async function listVariantImages(productId: string): Promise<Map<string, string>> {
  const rows = await prisma.productVariant.findMany({
    where: { productId, isActive: true, imagePath: { not: null } },
    select: { id: true, imagePath: true },
  });
  return new Map(rows.map((r) => [r.id, r.imagePath as string]));
}

export const WISHLIST_PAGE_SIZE = 12;

/**
 * A customer's saved products, most recently saved first. Closed or ended products stay with their
 * card badge; one moved back to draft or into a hidden category silently drops off.
 */
export async function listWishlistProducts(userId: string, locale: string, page: number, now: Date = new Date()) {
  const { total, rows } = await tieredPage(
    (tier) => {
      const where: Prisma.WishlistWhereInput = { userId, product: { AND: [browsableProductWhere(), tier] } };
      return {
        count: () => prisma.wishlist.count({ where }),
        find: (skip, take) =>
          prisma.wishlist.findMany({
            where,
            orderBy: { createdAt: "desc" },
            skip,
            take,
            select: { product: { select: cardSelect(userId, now) } },
          }),
      };
    },
    await buyableWhere(now),
    (page - 1) * WISHLIST_PAGE_SIZE,
    WISHLIST_PAGE_SIZE,
  );
  return {
    items: rows.map((r) => toCard(r.product, locale, now)),
    total,
    pageCount: Math.max(1, Math.ceil(total / WISHLIST_PAGE_SIZE)),
  };
}

export async function listRelatedProducts(
  categoryId: string,
  excludeId: string,
  locale: string,
  now: Date = new Date(),
  take = 4,
  userId: string | null = null,
) {
  const rows = await prisma.product.findMany({
    where: { AND: [listedProductWhere(now), { categoryId, id: { not: excludeId } }] },
    orderBy: shopOrderBy("newest", locale),
    take,
    select: cardSelect(userId, now),
  });
  return rows.map((r) => toCard(r, locale, now));
}

/**
 * Visible categories with a product count. `facetFilters` folds in search/on-sale/coming-soon so the
 * sidebar's counts stay honest under those, independent of the other facet groups — see
 * `facetBaseWhere`.
 */
export function listShopCategories(now: Date = new Date(), facetFilters: FacetFilters = { sale: false, soon: false }) {
  return prisma.category.findMany({
    where: { status: "ACTIVE" },
    orderBy: [{ sortOrder: "asc" }, { nameTH: "asc" }],
    select: {
      id: true,
      slug: true,
      nameTH: true,
      nameEN: true,
      descriptionTH: true,
      descriptionEN: true,
      iconKey: true,
      imagePath: true,
      _count: { select: { products: { where: facetBaseWhere(now, facetFilters) } } },
    },
  });
}

/** Price-bucket counts for the sidebar, under the same independent-facet rule as categories. */
export async function listPriceBucketCounts(
  now: Date,
  facetFilters: FacetFilters,
): Promise<{ key: PriceBucketKey; count: number }[]> {
  const base = facetBaseWhere(now, facetFilters);
  const counts = await Promise.all(
    PRICE_BUCKETS.map((b) => prisma.product.count({ where: { AND: [base, priceBucketWhere(b.key)] } })),
  );
  return PRICE_BUCKETS.map((b, i) => ({ key: b.key, count: counts[i] }));
}

/** Facet counts move only with catalog edits and sale/discount windows, so a minute stale is fine. */
const SHOP_FACETS_CACHE_SECONDS = 60;

const cachedShopFacets = unstable_cache(
  async (sale: boolean, soon: boolean) => {
    const now = new Date();
    const facetFilters = { sale, soon };
    const [folders, categories, softwareTags, priceCounts] = await Promise.all([
      listShopFolders(),
      listShopCategories(now, facetFilters),
      listActiveSoftwareTags(now, facetFilters),
      listPriceBucketCounts(now, facetFilters),
    ]);
    return { folders, categories, softwareTags, priceCounts };
  },
  ["shop-facets"],
  { tags: [CATALOG_CACHE_TAG], revalidate: SHOP_FACETS_CACHE_SECONDS },
);

/**
 * /shop sidebar data: folder chips and the category, software and price counts. Shared across
 * requests except for searches, whose free-text keys would only fill the cache.
 */
export async function listShopFacets(facetFilters: FacetFilters, now: Date = new Date()) {
  if (!facetFilters.q) return cachedShopFacets(facetFilters.sale, facetFilters.soon);
  const [folders, categories, softwareTags, priceCounts] = await Promise.all([
    listShopFolders(),
    listShopCategories(now, facetFilters),
    listActiveSoftwareTags(now, facetFilters),
    listPriceBucketCounts(now, facetFilters),
  ]);
  return { folders, categories, softwareTags, priceCounts };
}

export const getShopCategory = cache((slug: string) =>
  prisma.category.findFirst({
    where: { slug, status: "ACTIVE" },
    select: { id: true, slug: true, nameTH: true, nameEN: true, descriptionTH: true, descriptionEN: true },
  }),
);

export const getShopFolder = cache((slug: string) =>
  prisma.folder.findFirst({
    where: { slug, status: "ACTIVE" },
    select: { id: true, slug: true, nameTH: true, nameEN: true },
  }),
);

/** Active folders that currently list at least one product (chips in the "All" view). */
export async function listShopFolders() {
  const folders = await prisma.folder.findMany({
    where: { status: "ACTIVE", products: { some: browsableProductWhere() } },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { slug: true, nameTH: true, nameEN: true },
  });
  return folders;
}

/** Cards per folder section on /shop; the rest is behind "view all" (?folder=slug). */
export const FOLDER_SECTION_SIZE = 8;

const FOLDER_ORDER = [{ folderSortOrder: "asc" }, { id: "desc" }] satisfies Prisma.ProductOrderByWithRelationInput[];

export type FolderSection = {
  /** null = products without a folder ("Other"), always last. */
  slug: string | null;
  name: string | null;
  total: number;
  items: ProductCardData[];
};

/**
 * /shop "By folder" view: active folders in admin order, each with its first listed products
 * in admin drag order, then unfiled products. Empty sections are dropped. Products in archived
 * folders appear only in the flat "All" view.
 */
export async function listShopFolderSections(
  locale: string,
  now: Date = new Date(),
  userId: string | null = null,
): Promise<FolderSection[]> {
  const [folders, buyable] = await Promise.all([
    prisma.folder.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, slug: true, nameTH: true, nameEN: true },
    }),
    buyableWhere(now),
  ]);

  // First cards of one section, buyable first. One lookup per folder; folders are few (admin-made).
  const section = (folderId: string | null, orderBy: Prisma.ProductOrderByWithRelationInput[]) =>
    tieredPage(
      (tier) => {
        const where: Prisma.ProductWhereInput = { AND: [browsableProductWhere(), { folderId }, tier] };
        return {
          count: () => prisma.product.count({ where }),
          find: (skip, take) => prisma.product.findMany({ where, orderBy, skip, take, select: cardSelect(userId, now) }),
        };
      },
      buyable,
      0,
      FOLDER_SECTION_SIZE,
    );

  const heads = [
    ...folders.map((f) => ({ slug: f.slug, name: localized(locale, f.nameTH, f.nameEN), folderId: f.id })),
    { slug: null, name: null, folderId: null },
  ];
  const pages = await Promise.all(
    heads.map((h) => section(h.folderId, h.folderId ? FOLDER_ORDER : shopOrderBy("newest", locale))),
  );
  return heads
    .map((h, i): FolderSection => ({
      slug: h.slug,
      name: h.name,
      total: pages[i].total,
      items: pages[i].rows.map((r) => toCard(r, locale, now)),
    }))
    .filter((s) => s.total > 0);
}

function queryShopProduct(slug: string, includeHidden: boolean) {
  return prisma.product.findFirst({
    where: { slug, ...(includeHidden ? {} : { publishStatus: "PUBLISHED" as const }) },
    select: {
      id: true,
      slug: true,
      addonOnly: true,
      nameTH: true,
      nameEN: true,
      descriptionTH: true,
      descriptionEN: true,
      price: true,
      discountPercent: true,
      discountStartAt: true,
      discountEndAt: true,
      publishStatus: true,
      saleStartAt: true,
      saleEndAt: true,
      softwareTags: {
        select: { softwareTag: { select: { name: true } } },
        orderBy: { softwareTag: { sortOrder: "asc" } },
      },
      supportedVersion: true,
      fileFormat: true,
      license: true,
      requirementsTH: true,
      requirementsEN: true,
      downloadLimit: true,
      stockLimit: true,
      seoTitleTH: true,
      seoTitleEN: true,
      metaDescriptionTH: true,
      metaDescriptionEN: true,
      updatedAt: true,
      ratingCount: true,
      ratingSum: true,
      soldCount: true,
      categoryId: true,
      category: { select: { slug: true, nameTH: true, nameEN: true, status: true } },
      images: {
        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
        select: { id: true, imagePath: true, detailPath: true, altTextTH: true, altTextEN: true },
      },
      versions: {
        orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          versionNumber: true,
          releaseDate: true,
          releaseNotesTH: true,
          releaseNotesEN: true,
          isLatest: true,
          createdAt: true,
          // Display metadata only — storagePath stays server-side.
          files: {
            orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
            select: {
              id: true,
              fileName: true,
              fileSize: true,
              fileType: true,
              variantId: true,
              variant: { select: { nameTH: true, nameEN: true } },
            },
          },
        },
      },
    },
  });
}

type ShopProductRow = NonNullable<Awaited<ReturnType<typeof queryShopProduct>>>;

/** Money as plain decimal strings, so the row survives the data cache's JSON round trip. */
export type ShopProduct = Omit<ShopProductRow, "price" | "discountPercent"> & {
  price: string;
  discountPercent: string | null;
};

async function loadShopProduct(slug: string, includeHidden: boolean): Promise<ShopProduct | null> {
  const row = await queryShopProduct(slug, includeHidden);
  if (!row) return null;
  return { ...row, price: row.price.toString(), discountPercent: row.discountPercent?.toString() ?? null };
}

/**
 * Published products, shared across requests: the server runs far from the database, so a cache
 * hit saves a slow round trip. Holds catalog data only — prices are still calculated per request
 * from these fields and the current time, and checkout always reads the database.
 */
const cachedPublishedProduct = unstable_cache(
  (slug: string) => loadShopProduct(slug, false),
  ["shop-product"],
  { tags: [CATALOG_CACHE_TAG], revalidate: CATALOG_CACHE_SECONDS },
);

const asDate = (value: Date | string) => new Date(value);
const asDateOrNull = (value: Date | string | null) => (value === null ? null : new Date(value));

/** A cache hit comes back as JSON: dates are strings again. */
function reviveShopProduct(p: ShopProduct): ShopProduct {
  return {
    ...p,
    saleStartAt: asDateOrNull(p.saleStartAt),
    saleEndAt: asDateOrNull(p.saleEndAt),
    discountStartAt: asDateOrNull(p.discountStartAt),
    discountEndAt: asDateOrNull(p.discountEndAt),
    updatedAt: asDate(p.updatedAt),
    versions: p.versions.map((v) => ({ ...v, releaseDate: asDate(v.releaseDate), createdAt: asDate(v.createdAt) })),
  };
}

/**
 * Published product for the detail page (any sale state, so ended products still resolve).
 * `includeHidden` (admins only) also finds drafts and hidden products, for previewing them, and
 * always reads the database. Deduped per request so generateMetadata and the page share it.
 */
export const getShopProduct = cache(async (slug: string, includeHidden = false): Promise<ShopProduct | null> => {
  if (includeHidden) return loadShopProduct(slug, true);
  const product = await cachedPublishedProduct(slug);
  return product ? reviveShopProduct(product) : null;
});

/**
 * Versions customers can see: the latest and anything created before it. A newer version
 * that the admin has not yet set as latest is still being prepared and stays hidden.
 */
export function releasedVersions(versions: ShopProduct["versions"]) {
  const latest = versions.find((v) => v.isLatest);
  if (!latest) return [];
  return versions.filter((v) => v.isLatest || v.createdAt <= latest.createdAt);
}

export function listSitemapProducts() {
  return prisma.product.findMany({
    where: { publishStatus: "PUBLISHED", category: { status: "ACTIVE" } },
    orderBy: { id: "asc" },
    take: 5000,
    select: { slug: true, updatedAt: true },
  });
}

/** Units held by open or completed orders (also shown to the admin next to the stock field). */
export function countStockTaken(productId: string, now: Date): Promise<number> {
  return prisma.orderItem.count({ where: { productId, variantId: null, order: stockTakingOrderWhere(now) } });
}
