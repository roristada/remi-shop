"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AddToCartButton } from "@/components/cart/add-to-cart-button";
import type { PurchaseOption } from "@/lib/cart/queries";
import { intlLocale } from "@/i18n/localize";
import { formatTHB } from "@/lib/pricing/calculate";
import { cn } from "@/lib/utils";
import { ProductPrice } from "./product-price";
import { DiscountBadge } from "./discount-badge";
import { DeadlineNotice } from "./deadline-notice";
import { PreviewImage } from "@/components/shared/preview-image";
import { useSelectedVariant } from "./selected-variant";
import { defaultVariantId } from "@/lib/cart/selection";
import { isSoldOut } from "@/lib/products/stock";
import { GiftPurchaseButton, type GiftOffer } from "@/components/gifts/gift-purchase-button";

type Props = {
  productId: string;
  productSlug: string;
  /** Every option has a variantId; prices and states come from the server. */
  options: PurchaseOption[];
  serverNow: string;
  /** Product sale end; shown instead of the variant's discount end when it comes first. */
  saleEndAt: string | null;
  /** Option id → picture URL. */
  images: Record<string, string>;
  emailDelivery?: boolean;
  gift?: GiftOffer | null;
};

/**
 * Pick one variant, then add it. Each variant is its own cart line, so buying two means adding
 * them one at a time. Choosing only changes what is shown; the server re-checks on add.
 */
export function VariantPurchase({ productId, productSlug, options, serverNow, saleEndAt, images, emailDelivery = false, gift = null }: Props) {
  const t = useTranslations("shop.product");
  const tBadge = useTranslations("shop.badge");
  const number = intlLocale(useLocale()).number;
  // The page-wide selection (file list follows it) when there is one, otherwise local.
  const shared = useSelectedVariant();
  const [localId, setLocalId] = useState(() => defaultVariantId(options));
  const selectedId = shared ? shared.selectedId : localId;
  const select = shared ? shared.select : setLocalId;
  const selected = options.find((o) => o.variantId === selectedId) ?? options[0];

  function stateLabel(o: PurchaseOption): string | null {
    if (o.state === "owned") return t("variantOwned");
    if (o.state === "inOrder") return t("variantInOrder");
    if (o.state === "inCart") return t("variantInCart");
    if (o.state === "soldOut") return tBadge("soldOut");
    return o.stock ? tBadge("stock", { left: o.stock.left, limit: o.stock.limit }) : null;
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t("chooseVariant")}</legend>
        {options.map((o) => {
          const checked = o.variantId === selected.variantId;
          const label = stateLabel(o);
          return (
            <label
              key={o.variantId}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-2xl border bg-background px-4 py-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                checked ? "border-brand-strong ring-1 ring-brand-strong" : "hover:border-foreground/30",
              )}
            >
              <input
                type="radio"
                name={`variant-${productId}`}
                value={o.variantId ?? ""}
                checked={checked}
                onChange={() => select(o.variantId)}
                className="size-4 accent-[var(--color-brand-strong)]"
              />
              {o.variantId && images[o.variantId] && (
                <span className="relative size-11 shrink-0 overflow-hidden rounded-lg bg-muted">
                  <PreviewImage src={images[o.variantId]} alt="" fill sizes="44px" className="object-cover" />
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{o.name}</span>
                {label && <span className="block text-xs text-muted-foreground">{label}</span>}
              </span>
              <span className="text-right tabular-nums">
                <span className={cn("block font-semibold", o.price.isDiscounted && "text-brand-strong")}>
                  {formatTHB(o.price.finalPrice, number)}
                </span>
                {o.price.isDiscounted && (
                  <s className="block text-xs text-muted-foreground">{formatTHB(o.price.unitPrice, number)}</s>
                )}
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <ProductPrice price={selected.price} size="lg" />
        {selected.price.isDiscounted && <DiscountBadge percent={selected.price.discountPercent} />}
      </div>
      <SelectedDeadline
        key={`deadline-${selected.variantId}`}
        discountEndsAt={selected.price.isDiscounted ? selected.price.discountEndsAt : null}
        saleEndAt={saleEndAt}
        serverNow={serverNow}
      />

      {/* Keyed by variant so each choice starts from its own server-computed state. */}
      <AddToCartButton
        key={`cart-${selected.variantId}`}
        productId={productId}
        variantId={selected.variantId}
        productSlug={productSlug}
        initialState={selected.state}
        emailDelivery={emailDelivery}
      />
      {gift && !isSoldOut(selected.stock) && selected.price.finalPrice > 0 && (
        <GiftPurchaseButton
          key={`gift-${selected.variantId}`}
          offer={gift}
          productId={productId}
          productSlug={productSlug}
          variantId={selected.variantId}
          price={selected.price.finalPrice}
        />
      )}
    </div>
  );
}

/** One deadline for the chosen option: its discount end or the product's sale end, whichever is first. */
function SelectedDeadline({
  discountEndsAt,
  saleEndAt,
  serverNow,
}: {
  discountEndsAt: Date | string | null;
  saleEndAt: string | null;
  serverNow: string;
}) {
  const discount = discountEndsAt ? new Date(discountEndsAt) : null;
  const sale = saleEndAt ? new Date(saleEndAt) : null;
  const deadline =
    discount && (!sale || discount <= sale)
      ? { kind: "discountEnds" as const, at: discount }
      : sale
        ? { kind: "saleEnds" as const, at: sale }
        : null;
  if (!deadline) return null;
  return <DeadlineNotice kind={deadline.kind} at={deadline.at.toISOString()} serverNow={serverNow} />;
}
