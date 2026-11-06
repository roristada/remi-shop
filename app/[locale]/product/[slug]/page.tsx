import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { localized } from "@/i18n/localize";
import { publicEnv } from "@/lib/env";
import { getCurrentProfile, getCurrentUser } from "@/lib/auth/guards";
import { getPurchaseOptions } from "@/lib/cart/queries";
import { calculateProductPrice, fromHundredths } from "@/lib/pricing/calculate";
import { getProductStatus } from "@/lib/products/status";
import { isSoldOut } from "@/lib/products/stock";
import { schemaAvailability } from "@/lib/products/storefront";
import {
  getShopProduct,
  listRelatedProducts,
  listVariantImages,
  releasedVersions,
  type ShopProduct,
} from "@/lib/products/storefront-queries";
import { Skeleton } from "@/components/ui/skeleton";
import { previewImageSrc, previewImageUrl } from "@/lib/storage/public-url";
import { ProductGallery } from "@/components/shop/product-gallery";
import { PurchasePanel } from "@/components/shop/purchase-panel";
import { isGiftEmailEnabled, isGiftEnabled } from "@/lib/gifts/service";
import { SelectedVariantProvider, VariantFileList } from "@/components/shop/selected-variant";
import { defaultVariantId } from "@/lib/cart/selection";
import { ProductGrid } from "@/components/shop/product-grid";
import { LicenseOfferPanel } from "@/components/shop/license-offer";
import { AddonPicker, AddonSelectionProvider } from "@/components/shop/addon-picker";
import { listAddonMains, listStorefrontAddons } from "@/lib/addons/queries";
import { AddonOnlyPanel } from "@/components/shop/addon-only-panel";
import { getLicenseOffers } from "@/lib/licenses/queries";
import { StarRating } from "@/components/shop/star-rating";
import { ReviewSection } from "@/components/reviews/review-section";
import { ratingAverage } from "@/lib/reviews/rules";
import { WishlistButton } from "@/components/shop/wishlist-button";
import { isWishlisted } from "@/lib/wishlist/queries";
import { countWaitlist, isOnWaitlist } from "@/lib/waitlist/queries";
import { richTextToPlain } from "@/lib/rich-text";
import { sanitizeRichText } from "@/lib/rich-text-sanitize";

/** Published product in a visible category, or null. Admins also see drafts and hidden products. */
const loadProduct = cache(async (slug: string): Promise<ShopProduct | null> => {
  const product = await getShopProduct(slug);
  if (product?.category.status === "ACTIVE") return product;
  // Only now look up the role, so customers never wait on it.
  const isAdmin = (await getCurrentProfile())?.role === "ADMIN";
  return isAdmin ? getShopProduct(slug, true) : null;
});

/** Streamed after the main content, so it never holds up the purchase panel. */
async function RelatedProducts({ product, locale, now, userId }: { product: ShopProduct; locale: string; now: Date; userId: string | null }) {
  const t = await getTranslations("shop.product");
  const related = await listRelatedProducts(product.categoryId, product.id, locale, now, 4, userId);
  if (related.length === 0) return null;
  return (
    <section aria-labelledby="related-heading" className="space-y-4">
      <h2 id="related-heading" className="text-xl">
        {t("related")}
      </h2>
      <ProductGrid products={related} />
    </section>
  );
}

function plainExcerpt(text: string, max = 160) {
  const flat = richTextToPlain(text).replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

export async function generateMetadata({ params }: PageProps<"/[locale]/product/[slug]">): Promise<Metadata> {
  const { locale, slug } = await params;
  const product = await loadProduct(slug);
  if (!product) notFound();

  const name = localized(locale, product.nameTH, product.nameEN);
  const title = localized(locale, product.seoTitleTH, product.seoTitleEN) || name;
  const description =
    localized(locale, product.metaDescriptionTH, product.metaDescriptionEN) ||
    plainExcerpt(localized(locale, product.descriptionTH, product.descriptionEN)) ||
    undefined;
  const path = `/product/${product.slug}`;
  const image = product.images[0];

  return {
    title,
    description,
    alternates: { canonical: `/${locale}${path}`, languages: { th: `/th${path}`, en: `/en${path}` } },
    openGraph: {
      type: "website",
      title,
      description,
      url: `/${locale}${path}`,
      locale: locale === "en" ? "en_US" : "th_TH",
      images: image
        ? [{ url: previewImageUrl(image.imagePath), alt: localized(locale, image.altTextTH, image.altTextEN) || name }]
        : undefined,
    },
  };
}

export default async function ProductPage({ params }: PageProps<"/[locale]/product/[slug]">) {
  const { locale, slug } = await params;
  setRequestLocale(locale);
  await connection(); // Price, discount and sale state depend on the current time.

  // Started together: the product usually comes from the cache, the user from Supabase Auth.
  const [product, user] = await Promise.all([loadProduct(slug), getCurrentUser()]);
  if (!product) notFound();

  const t = await getTranslations("shop.product");
  const now = new Date();
  const price = calculateProductPrice(product, now);
  const status = getProductStatus(product, now);
  const versions = releasedVersions(product.versions);
  const latest = versions.find((v) => v.isLatest);

  const name = localized(locale, product.nameTH, product.nameEN);
  const description = localized(locale, product.descriptionTH, product.descriptionEN);
  const requirements = localized(locale, product.requirementsTH, product.requirementsEN);
  const categoryName = localized(locale, product.category.nameTH, product.category.nameEN);
  const images = product.images.map((img) => ({
    id: img.id,
    url: previewImageSrc(img, "detail"),
    fullUrl: previewImageUrl(img.imagePath),
    alt: localized(locale, img.altTextTH, img.altTextEN) || name,
  }));

  const userId = user?.id ?? null;
  const [licenseOffers, purchaseOptions, variantImagePaths, wishlisted, waitlisted, waitlistCount, addons, addonMains] = await Promise.all([
    // A license can be requested only while the product is on sale.
    status === "ACTIVE" ? getLicenseOffers(product.id) : Promise.resolve([]),
    getPurchaseOptions(userId, product.id, locale, now),
    listVariantImages(product.id),
    userId ? isWishlisted(userId, product.id) : false,
    userId && status === "SCHEDULED" ? isOnWaitlist(userId, product.id) : false,
    // Real count shown to everyone while the product waits to open (social proof).
    status === "SCHEDULED" ? countWaitlist(product.id) : 0,
    // Add-ons are only offered while the product itself is on sale.
    status === "ACTIVE" && !product.addonOnly ? listStorefrontAddons(product.id, userId, locale, now) : Promise.resolve([]),
    // An add-on-only product is bought from the page of a product that offers it.
    product.addonOnly ? listAddonMains(product.id, locale) : Promise.resolve([]),
  ]);
  const variantImages = Object.fromEntries(
    purchaseOptions.flatMap((o) => {
      const path = o.variantId ? variantImagePaths.get(o.variantId) : undefined;
      return path && o.variantId ? [[o.variantId, { id: `variant-${o.variantId}`, url: previewImageUrl(path), alt: `${name} — ${o.name ?? ""}` }]] : [];
    }),
  );
  // Same start as the variant picker, so the file list matches it before any click.
  const pickerShown = status === "ACTIVE" && purchaseOptions.length > 0 && purchaseOptions[0].variantId !== null;
  const initialVariantId = pickerShown ? defaultVariantId(purchaseOptions) : null;
  const singleOption = purchaseOptions.length === 1 && purchaseOptions[0].variantId === null ? purchaseOptions[0] : null;
  // Whether the main buy button will still add the product (then it carries the ticked add-ons).
  const mainAddable = pickerShown || singleOption?.state === "available" || singleOption?.state === "guest";

  const details = [
    { label: t("software"), value: product.softwareTags.map((st) => st.softwareTag.name).join(", ") || null },
    { label: t("supportedVersion"), value: product.supportedVersion },
    { label: t("fileFormat"), value: product.fileFormat },
    { label: t("license"), value: product.license },
    {
      label: t("downloadLimit"),
      value: product.downloadLimit === null ? t("unlimited") : t("times", { count: product.downloadLimit }),
    },
  ].filter((d): d is { label: string; value: string } => Boolean(d.value));

  const siteUrl = publicEnv.NEXT_PUBLIC_SITE_URL;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description: plainExcerpt(description, 500) || undefined,
    image: images.map((i) => i.url),
    sku: product.id,
    category: categoryName,
    url: `${siteUrl}/${locale}/product/${product.slug}`,
    offers: {
      "@type": "Offer",
      price: fromHundredths(price.finalPrice),
      priceCurrency: "THB",
      availability: schemaAvailability(status, purchaseOptions.length > 0 && purchaseOptions.every((o) => isSoldOut(o.stock))),
      url: `${siteUrl}/${locale}/product/${product.slug}`,
      ...(price.discountEndsAt ? { priceValidUntil: price.discountEndsAt.toISOString().slice(0, 10) } : {}),
    },
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 sm:py-10">
      <script
        type="application/ld+json"
        // JSON.stringify does not escape "<"; replace it so product text cannot close the script tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {product.publishStatus !== "PUBLISHED" && (
        <p role="status" className="rounded-2xl bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
          {product.publishStatus === "DRAFT" ? "ฉบับร่าง" : "ซ่อนอยู่"} — ลูกค้าเปิดหน้านี้ไม่ได้ เห็นเฉพาะแอดมิน
        </p>
      )}

      <nav aria-label={t("breadcrumb")}>
        <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
          <li>
            <Link href="/" className="hover:text-foreground hover:underline">
              {t("home")}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li>
            <Link href={`/category/${product.category.slug}`} className="hover:text-foreground hover:underline">
              {categoryName}
            </Link>
          </li>
          <li aria-hidden>
            <ChevronRight className="size-3.5" />
          </li>
          <li aria-current="page" className="max-w-[16rem] truncate text-foreground">
            {name}
          </li>
        </ol>
      </nav>

      {/* Desktop: gallery and description share the left column, so a tall buy column leaves no gap under
          the pictures; the description row takes the leftover height. Phones keep gallery → buy → description. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-16">
        <SelectedVariantProvider initialId={initialVariantId}>
          <div className="lg:col-start-1 lg:row-start-1">
            <ProductGallery images={images} variantImages={variantImages} />
          </div>

          <div className="space-y-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            <div className="space-y-2">
              <Link
                href={`/category/${product.category.slug}`}
                className="text-sm font-medium text-brand-strong hover:underline"
              >
                {categoryName}
              </Link>
              <div className="flex items-start justify-between gap-3">
                <h1 className="font-sans text-2xl leading-snug font-semibold text-balance sm:text-[2rem]">{name}</h1>
                <WishlistButton productId={product.id} productSlug={product.slug} initialWishlisted={wishlisted} />
              </div>
              {/* Real units sold (Product.soldCount); the catalog cache can trail a fresh sale by a few minutes. */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <StarRating average={ratingAverage(product.ratingSum, product.ratingCount)} count={product.ratingCount} />
                {product.soldCount > 0 && (
                  <span className="text-xs text-muted-foreground tabular-nums">
                    · {t("sold", { count: product.soldCount })}
                  </span>
                )}
              </div>
            </div>

            {product.addonOnly ? (
              <AddonOnlyPanel price={price} status={status} mains={addonMains} />
            ) : (
              <AddonSelectionProvider>
                <PurchasePanel
                  price={price}
                  status={status}
                  saleStartAt={product.saleStartAt}
                  saleEndAt={product.saleEndAt}
                  now={now}
                  product={{ id: product.id, slug: product.slug }}
                  options={purchaseOptions}
                  variantImages={Object.fromEntries(Object.entries(variantImages).map(([k, v]) => [k, v.url]))}
                  emailDelivery={!latest || latest.files.length === 0}
                  waitlisted={waitlisted}
                  waitlistCount={waitlistCount}
                  gift={isGiftEnabled() ? { emailEnabled: isGiftEmailEnabled(), signedIn: Boolean(userId) } : null}
                />
                <AddonPicker
                  productId={product.id}
                  productSlug={product.slug}
                  addons={addons}
                  mainPrice={singleOption ? singleOption.price.finalPrice : null}
                  mainAddable={mainAddable}
                />
              </AddonSelectionProvider>
            )}

            {details.length > 0 && (
              <section aria-labelledby="details-heading" className="space-y-3">
                <h2 id="details-heading" className="text-lg">
                  {t("details")}
                </h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  {details.map((d) => (
                    <div key={d.label} className="contents">
                      <dt className="text-muted-foreground">{d.label}</dt>
                      <dd className="font-medium break-words">{d.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {latest && latest.files.length > 0 && (
              <VariantFileList
                files={latest.files.map((f) => ({
                  id: f.id,
                  fileName: f.fileName,
                  fileSize: f.fileSize,
                  variantId: f.variantId,
                  variantName: f.variant ? localized(locale, f.variant.nameTH, f.variant.nameEN) : null,
                }))}
              />
            )}

            {licenseOffers.length > 0 && <LicenseOfferPanel offers={licenseOffers} productSlug={product.slug} />}
          </div>

            <section aria-labelledby="description-heading" className="space-y-3 self-start lg:col-start-1 lg:row-start-2">
              <h2 id="description-heading" className="text-xl">
                {t("description")}
              </h2>
              {description ? (
                // Sanitized here as well as on save: only editor formatting and safe links survive.
                <div className="rich-text text-base leading-relaxed" dangerouslySetInnerHTML={{ __html: sanitizeRichText(description) }} />
              ) : (
                <p className="text-muted-foreground">{t("noDescription")}</p>
              )}
              {requirements && (
                <div className="space-y-1 pt-2">
                  <h3>{t("requirements")}</h3>
                  <p className="text-sm whitespace-pre-line text-muted-foreground">{requirements}</p>
                </div>
              )}
            </section>
        </SelectedVariantProvider>
      </div>


      <Suspense fallback={<Skeleton className="h-48 rounded-2xl" />}>
        <ReviewSection productId={product.id} productName={name} productSlug={product.slug} />
      </Suspense>

      <Suspense fallback={<Skeleton className="h-72 rounded-2xl" />}>
        <RelatedProducts product={product} locale={locale} now={now} userId={userId} />
      </Suspense>
    </div>
  );
}
