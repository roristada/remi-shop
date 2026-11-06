import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Gift } from "lucide-react";
import { SentGiftCard } from "@/components/gifts/sent-gift-card";
import { PageHeading } from "@/components/shop/page-heading";
import { ShopPagination } from "@/components/shop/shop-pagination";
import { requireUser } from "@/lib/auth/guards";
import { listSentGifts } from "@/lib/gifts/queries";

export async function generateMetadata({ params }: PageProps<"/[locale]/account/gifts">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "gifts.sent" });
  return { title: t("metaTitle"), robots: { index: false }, referrer: "no-referrer" };
}

export default async function SentGiftsPage({ params, searchParams }: PageProps<"/[locale]/account/gifts">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(`/${locale}/login?next=${encodeURIComponent(`/${locale}/account/gifts`)}`);
  const pageParam = (await searchParams).page;
  const page = Math.max(1, Math.min(10_000, Number.parseInt(typeof pageParam === "string" ? pageParam : "1", 10) || 1));
  const [t, { items, pageCount }] = await Promise.all([getTranslations("gifts.sent"), listSentGifts(user.id, page, locale)]);

  return (
    <div className="space-y-6">
      <PageHeading title={t("title")} />
      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-background/80 px-4 py-16 text-center">
          <Gift className="size-6 text-muted-foreground" aria-hidden />
          <p className="font-medium">{t("empty")}</p>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((gift) => (
            <SentGiftCard key={gift.id} gift={gift} showOrderLink />
          ))}
        </div>
      )}
      <ShopPagination page={page} pageCount={pageCount} params={{}} path="/account/gifts" />
    </div>
  );
}
