"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Gift, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "@/i18n/navigation";
import { intlLocale } from "@/i18n/localize";
import { createGiftOrder } from "@/lib/gifts/actions";
import { GIFT_MESSAGE_MAX, SENDER_NAME_MAX } from "@/lib/gifts/rules";
import { formatTHB } from "@/lib/pricing/calculate";

export type GiftOffer = {
  /** Email can be sent on this deployment; otherwise the buyer always gets a link. */
  emailEnabled: boolean;
  signedIn: boolean;
};

type Props = {
  offer: GiftOffer;
  productId: string;
  productSlug: string;
  variantId: string | null;
  /** Satang, from the server. The server prices the order again and only compares this. */
  price: number;
};

/** "Buy as a gift": collects who it is from, then opens a GIFT order for payment. */
export function GiftPurchaseButton({ offer, productId, productSlug, variantId, price }: Props) {
  const t = useTranslations("gifts.buy");
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const loginPath = `/login?next=${encodeURIComponent(`/${locale}/product/${productSlug}`)}`;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await createGiftOrder(
        {
          productId,
          variantId,
          senderName: String(form.get("senderName") ?? ""),
          message: String(form.get("message") ?? ""),
          recipientEmail: String(form.get("recipientEmail") ?? ""),
          expectedTotal: price,
        },
        locale,
      );
      // Success redirects; only failures come back.
      if (result && !result.ok) {
        if (result.code === "LOGIN_REQUIRED") {
          router.push(loginPath);
          return;
        }
        toast.error(t(`errors.${result.code}`));
        if (result.code === "PRICE_CHANGED" || result.code === "SOLD_OUT" || result.code === "UNAVAILABLE") router.refresh();
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-12 w-full rounded-full bg-background text-base"
        onClick={() => (offer.signedIn ? setOpen(true) : router.push(loginPath))}
      >
        <Gift aria-hidden /> {t("button")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>{t("description")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="gift-sender">{t("senderName")}</Label>
              <Input id="gift-sender" name="senderName" required maxLength={SENDER_NAME_MAX} autoComplete="name" aria-describedby="gift-sender-hint" />
              <p id="gift-sender-hint" className="text-xs text-muted-foreground">
                {t("senderNameHint")}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="gift-message">{t("message")}</Label>
              <Textarea id="gift-message" name="message" rows={3} maxLength={GIFT_MESSAGE_MAX} />
            </div>
            {offer.emailEnabled ? (
              <div className="space-y-1.5">
                <Label htmlFor="gift-email">{t("recipientEmail")}</Label>
                <Input id="gift-email" name="recipientEmail" type="email" maxLength={254} autoComplete="off" aria-describedby="gift-email-hint" />
                <p id="gift-email-hint" className="text-xs text-muted-foreground">
                  {t("recipientEmailHint")}
                </p>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("linkHint")}</p>
            )}
            <div className="flex items-center justify-between border-t pt-3 text-sm">
              <span>{t("total")}</span>
              <span className="text-base font-semibold tabular-nums">{formatTHB(price, intlLocale(locale).number)}</span>
            </div>
            <DialogFooter>
              <Button type="submit" className="w-full rounded-full" disabled={pending} aria-busy={pending}>
                {pending && <Loader2 className="animate-spin" aria-hidden />}
                {t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
