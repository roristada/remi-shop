"use client";

import { useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Gift, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { claimGift } from "@/lib/gifts/actions";

/** Claims the gift behind this page's link. The server re-checks everything on click. */
export function ClaimGiftButton({ token }: { token: string }) {
  const t = useTranslations("gifts.claim");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function onClaim() {
    startTransition(async () => {
      const result = await claimGift(token, locale);
      // Success redirects; only failures come back.
      if (!result || result.ok) return;
      const { code } = result;
      if (code === "NOT_FOUND" || code === "LOGIN_REQUIRED" || code === "ERROR") toast.error(t(`errors.${code}`));
      else toast.error(t(`blocks.${code}`));
      router.refresh();
    });
  }

  return (
    <Button size="lg" className="h-12 w-full rounded-full text-base" onClick={onClaim} disabled={pending} aria-busy={pending}>
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Gift aria-hidden />}
      {t("button")}
    </Button>
  );
}
