import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { localized } from "@/i18n/localize";
import { getCurrentUser } from "@/lib/auth/guards";
import { Button } from "@/components/ui/button";
import { ProductGrid } from "@/components/shop/product-grid";
import { ProductCard } from "@/components/shop/product-card";
import { ProductRail } from "@/components/shop/product-rail";
import { SwatchStack } from "@/components/shop/swatch-stack";
import { TrustBar } from "@/components/shop/trust-bar";
import { BannerSlot } from "@/components/shop/banner-slot";
import { BannerCarousel, type CarouselBanner } from "@/components/shop/banner-carousel";
import { AnnouncementBar } from "@/components/shop/announcement-bar";
import { CategoryIcon } from "@/components/shop/category-icon";
import { GiveawaySpotlight } from "@/components/giveaways/giveaway-spotlight";
import { getHomeGiveaway } from "@/lib/giveaways/queries";
import { activeSeason } from "@/lib/seasonal";
import { getAnnouncementBar, getRandomBannerSettings, listLiveBanners } from "@/lib/banners/queries";
import type { BannerTheme } from "@/lib/generated/prisma/enums";
import { resolveLink } from "@/lib/banners/display";
import type { FadeDirection } from "@/lib/banners/look";
import { previewImageUrl } from "@/lib/storage/public-url";
import {
  listComingSoonProducts,
  listLiveHomeSections,
  listRandomBannerProducts,
  listLimitedTimeProducts,
  listNewestProducts,
  listOnSaleProducts,
  listTrendingProducts,
  TRENDING_WINDOW_DAYS,
  listShopCategories,
  type ProductCardData,
} from "@/lib/products/storefront-queries";

/** Cards fetched for a sliding shelf; four show at a time on desktop. */
const RAIL_SIZE = 12;

const RANDOM_THEMES: BannerTheme[] = ["PINK", "SKY", "LILAC", "MINT", "BUTTER"];

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await connection(); // Prices and sale state depend on the current time.
  const now = new Date();
  const user = await getCurrentUser();
  const [t, products, trending, onSale, limitedTime, comingSoon, categories, liveBanners, notice, homeSections, giveaway] = await Promise.all([
    getTranslations("home"),
    listNewestProducts(locale, 8, now, user?.id ?? null),
    listTrendingProducts(locale, RAIL_SIZE, now, user?.id ?? null),
    listOnSaleProducts(locale, 4, now, user?.id ?? null),
    listLimitedTimeProducts(locale, RAIL_SIZE, now, user?.id ?? null),
    listComingSoonProducts(locale, RAIL_SIZE, now, user?.id ?? null),
    listShopCategories(now),
    listLiveBanners(now),
    getAnnouncementBar(),
    listLiveHomeSections(locale, now, user?.id ?? null),
    getHomeGiveaway(locale, user?.id ?? null, now),
  ]);
  const randomSettings = await getRandomBannerSettings();
  // A new pick on every visit (the page is rendered per request).
  const randomProducts = randomSettings.enabled
    ? await listRandomBannerProducts(locale, randomSettings.count, randomSettings.folderId, now)
    : [];
  const tBanner = await getTranslations("home.banner");
  const banners: CarouselBanner[] = liveBanners.map((b) => {
    const link = resolveLink(b.link);
    return {
      id: b.id,
      title: localized(locale, b.titleTH, b.titleEN),
      tag: localized(locale, b.descriptionTH, b.descriptionEN) || null,
      cta: link ? localized(locale, b.ctaTH, b.ctaEN) || null : null,
      theme: b.theme,
      imageUrl: b.imagePath ? previewImageUrl(b.imagePath) : null,
      focusX: b.imageFocusX,
      focusY: b.imageFocusY,
      zoom: b.imageZoom,
      bgColor: b.bgColor,
      fadeDirection: b.fadeDirection as FadeDirection,
      fadeStrength: b.fadeStrength,
      tintImage: b.tintImage,
      textBlur: b.textBlur,
      fullBlur: b.fullBlur,
      href: link?.href ?? null,
      external: link?.external ?? false,
    };
  });
  // Product cards follow the admin's banners: no price (admin request); a discount tag only for a live discount.
  for (const [i, { card, imageUrl }] of randomProducts.entries()) {
    const p = card.price;
    banners.push({
      id: `product-${card.id}`,
      title: card.name,
      tag: p.isDiscounted ? tBanner("discountTag", { percent: p.discountPercent / 100 }) : card.categoryName,
      cta: tBanner("productCta"),
      theme: RANDOM_THEMES[i % RANDOM_THEMES.length],
      imageUrl,
      focusX: 50,
      focusY: 50,
      zoom: 100,
      bgColor: null,
      fadeDirection: randomSettings.fade ? "LEFT" : "NONE",
      fadeStrength: 60,
      // Product art shows in its own colours.
      tintImage: false,
      textBlur: 60,
      fullBlur: randomSettings.fullBlur,
      href: `/product/${card.slug}`,
      external: false,
    });
  }
  const noticeLink = notice ? resolveLink(notice.link) : null;

  return (
    <>
      {notice && (
        <AnnouncementBar
          text={localized(locale, notice.textTH, notice.textEN) ?? notice.textTH}
          href={noticeLink?.href ?? null}
          external={noticeLink?.external ?? false}
          scroll={notice.scroll}
        />
      )}
      {banners.length > 0 ? (
        // Live banners take the hero's place (client request: a centre-card carousel, not a full-width hero).
        <div className="pt-6 pb-8 sm:pt-8">
          <h1 className="sr-only">{t("hero.title")}</h1>
          <BannerCarousel banners={banners} />
        </div>
      ) : (
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-12 sm:pt-14 md:grid-cols-[1.05fr_1fr] md:gap-12">
        <div className="space-y-6">
          <h1 className="text-[2rem] leading-[1.25] text-balance sm:text-5xl sm:leading-[1.2]">{t("hero.title")}</h1>
          <p className="max-w-md text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
            {t("hero.subtitle")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild size="lg" className="h-12 rounded-full px-7 text-base">
              <Link href="/shop">{t("hero.cta")}</Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="h-12 rounded-full px-5 text-base">
              <a href="#categories">{t("hero.secondary")}</a>
            </Button>
          </div>
        </div>
        <SwatchStack products={products} caption={t("hero.caption")} />
      </section>
      )}

      {giveaway && <GiveawaySpotlight giveaway={giveaway} now={now} halloween={activeSeason(now) === "halloween"} />}

      <section aria-label={t("trust.label")} className="border-y bg-muted/30">
        <div className="mx-auto max-w-6xl px-4 py-5">
          <TrustBar />
        </div>
      </section>

      {categories.length > 0 && (
        <nav id="categories" aria-label={t("browseByType")} className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-10">
          {/* Centred while it fits; w-max + auto margins fall back to scrolling from the start when it overflows. */}
          <div className="-mx-4 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
            <ul className="mx-auto flex w-max gap-1 sm:gap-3">
              {categories.map((c) => (
                <li key={c.id} className="shrink-0">
                  <Link
                    href={`/category/${c.slug}`}
                    className="group flex w-20 flex-col items-center gap-2 rounded-2xl py-1 text-center focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:w-24"
                  >
                    <CategoryIcon
                      slug={c.slug}
                      iconKey={c.iconKey}
                      imageUrl={c.imagePath ? previewImageUrl(c.imagePath) : null}
                      className="size-16 rounded-[1.25rem] transition duration-200 group-hover:-translate-y-0.5 group-hover:shadow-soft motion-reduce:transition-none motion-reduce:group-hover:translate-y-0 sm:size-[4.5rem]"
                    />
                    <span className="line-clamp-2 text-xs leading-snug font-medium sm:text-sm">
                      {localized(locale, c.nameTH, c.nameEN)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      )}

      {/* Admin-made rows (e.g. a seasonal pick) lead the shelves. */}
      {homeSections.map((s) => (
        <Shelf key={s.id} id={`section-${s.id}`} title={s.title} hint={s.subtitle ?? undefined} products={s.items} />
      ))}

      {/* Rows exist only while something qualifies, so the page never shows an empty shelf. */}
      <Shelf id="on-sale" title={t("onSale")} products={onSale} viewAll={{ href: "/shop?sale=1", label: t("viewAll") }} />
      <Shelf
        id="coming-soon"
        title={t("comingSoon")}
        hint={t("comingSoonHint")}
        products={comingSoon}
        viewAll={{ href: "/shop?soon=1", label: t("viewAll") }}
        rail
      />
      <Shelf
        id="trending"
        title={t("trending")}
        hint={t("trendingHint", { days: TRENDING_WINDOW_DAYS })}
        products={trending}
        rail
      />
      <Shelf id="limited-time" title={t("limitedTime")} hint={t("limitedTimeHint")} products={limitedTime} rail />
      <Shelf
        id="new-arrivals"
        title={t("newArrivals")}
        products={products}
        always
        viewAll={products.length > 0 ? { href: "/shop", label: t("viewAll") } : undefined}
      />

      {banners.length === 0 && (
        <section className="motion-reveal mx-auto max-w-6xl px-4 pt-14 pb-20">
          <BannerSlot fallbackProducts={products} />
        </section>
      )}
      {banners.length > 0 && <div className="pb-20" />}
    </>
  );
}

/**
 * One product row: heading, optional hint and "view all", then the cards. Hidden when empty unless
 * `always`. A `rail` shelf slides sideways a page of cards at a time instead of wrapping.
 */
function Shelf({
  id,
  title,
  hint,
  products,
  viewAll,
  always = false,
  rail = false,
}: {
  id: string;
  title: string;
  hint?: string;
  products: ProductCardData[];
  viewAll?: { href: string; label: string };
  always?: boolean;
  rail?: boolean;
}) {
  if (products.length === 0 && !always) return null;
  const heading = (
    <div className="space-y-1">
      <h2 id={id} className="text-2xl sm:text-[1.75rem]">
        {title}
      </h2>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
    </div>
  );
  const viewAllLink = viewAll && (
    <Link href={viewAll.href} className="shrink-0 text-sm font-medium text-brand-strong underline-offset-4 hover:underline">
      {viewAll.label}
    </Link>
  );

  if (rail && products.length > 0) {
    return (
      <section aria-labelledby={id} className="motion-reveal mx-auto max-w-6xl px-4 pt-14">
        <ProductRail label={title} heading={heading} actions={viewAllLink}>
          {products.map((p) => (
            <li key={p.id}>
              <ProductCard product={p} />
            </li>
          ))}
        </ProductRail>
      </section>
    );
  }
  return (
    <section aria-labelledby={id} className="motion-reveal mx-auto max-w-6xl space-y-5 px-4 pt-14">
      <div className="flex items-end justify-between gap-3">
        {heading}
        {viewAllLink}
      </div>
      <ProductGrid products={products} priority={false} />
    </section>
  );
}
