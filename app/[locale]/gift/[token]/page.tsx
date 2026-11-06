import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Gift, LinkIcon } from "lucide-react";
import { ClaimGiftButton } from "@/components/gifts/claim-gift-button";
import { PreviewImage } from "@/components/shared/preview-image";
import { Button } from "@/components/ui/button";
import { localized } from "@/i18n/localize";
import { Link } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/auth/guards";
import { getGiftForClaimPage } from "@/lib/gifts/service";
import { previewImageSrc } from "@/lib/storage/public-url";

export async function generateMetadata({ params }: PageProps<"/[locale]/gift/[token]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "gifts.claim" });
  // The URL is the claim link: keep it out of search engines and other sites' referrer logs.
  return { title: t("metaTitle"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default async function GiftClaimPage({ params }: PageProps<"/[locale]/gift/[token]">) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  const [t, user] = await Promise.all([getTranslations("gifts.claim"), getCurrentUser()]);
  const gift = await getGiftForClaimPage(
    token,
    user ? { id: user.id, emailVerified: Boolean(user.email_confirmed_at) } : null,
    new Date(),
  );

  if (!gift) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
        <LinkIcon className="size-6 text-muted-foreground" aria-hidden />
        <h1 className="text-xl font-semibold">{t("invalidTitle")}</h1>
        <p className="text-sm text-muted-foreground">{t("invalidBody")}</p>
      </div>
    );
  }

  const { item, block } = gift;
  const name = localized(locale, item.productNameTHSnapshot, item.productNameENSnapshot);
  const variantName =
    item.variantNameTHSnapshot && item.variantNameENSnapshot ? localized(locale, item.variantNameTHSnapshot, item.variantNameENSnapshot) : null;
  const image = item.product.images[0];
  const next = encodeURIComponent(`/${locale}/gift/${token}`);

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <div className="space-y-5 rounded-3xl border bg-background/80 p-5 shadow-sm sm:p-7">
        <h1 className="flex items-start gap-2 text-xl font-semibold break-words">
          <Gift className="mt-1 size-5 shrink-0 text-brand-strong" aria-hidden />
          <span className="min-w-0">{t("title", { name: gift.senderName })}</span>
        </h1>
        <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-secondary/60">
          {image && (
            <PreviewImage
              src={previewImageSrc(image, "card")}
              alt={localized(locale, image.altTextTH, image.altTextEN) || name}
              fill
              sizes="(max-width: 448px) 100vw, 448px"
              className="object-cover"
            />
          )}
        </div>
        <div>
          <p className="font-semibold">{name}</p>
          {variantName && <p className="text-sm text-muted-foreground">{variantName}</p>}
        </div>
        {gift.message && (
          <blockquote className="rounded-2xl bg-secondary/60 px-4 py-3 text-sm">
            <p className="mb-1 text-xs text-muted-foreground">{t("fromMessage")}</p>
            <p className="break-words whitespace-pre-line">{gift.message}</p>
          </blockquote>
        )}

        {!user && !block && (
          <div className="space-y-2">
            <p className="text-center text-sm text-muted-foreground">{t("guestHint")}</p>
            <Button asChild size="lg" className="h-12 w-full rounded-full text-base">
              <Link href={`/login?next=${next}`}>{t("login")}</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="h-12 w-full rounded-full bg-background text-base">
              <Link href={`/register?next=${next}`}>{t("register")}</Link>
            </Button>
          </div>
        )}
        {user && !block && <ClaimGiftButton token={token} />}
        {block && (
          <p role="status" className="rounded-2xl bg-muted px-4 py-3 text-sm">
            {t(`blocks.${block}`)}
          </p>
        )}
        {gift.deliveryOrderNumber && (
          <Button asChild variant="outline" size="lg" className="h-12 w-full rounded-full bg-background text-base">
            <Link href={`/orders/${gift.deliveryOrderNumber}`}>{t("openOrder")}</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
