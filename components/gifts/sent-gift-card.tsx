"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Gift, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { CopyButton } from "@/components/shared/copy-button";
import { Link } from "@/i18n/navigation";
import { intlLocale } from "@/i18n/localize";
import { formatBangkokDateTime } from "@/lib/datetime";
import { rotateGiftLink, updateGiftRecipient, type ManageGiftResult } from "@/lib/gifts/actions";
import type { SentGift } from "@/lib/gifts/queries";

/** The buyer's view of one gift: its state, and the link or the email it goes out by. */
export function SentGiftCard({ gift, showOrderLink = false }: { gift: SentGift; showOrderLink?: boolean }) {
  const t = useTranslations("gifts.sent");
  const locale = useLocale();
  const [pending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const open = gift.status === "UNPAID" || gift.status === "WAITING_CLAIM";

  async function act(action: () => Promise<ManageGiftResult>, success: string, then?: () => void): Promise<boolean> {
    const result = await action();
    if (result.ok) {
      toast.success(success);
      then?.();
    } else {
      toast.error(t(`errors.${result.code}`));
    }
    return result.ok;
  }

  function run(action: () => Promise<ManageGiftResult>, success: string, then?: () => void) {
    startTransition(async () => {
      await act(action, success, then);
    });
  }

  function onSaveEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email") ?? "");
    run(() => updateGiftRecipient(gift.id, email), t("saved"), () => setEditing(false));
  }

  return (
    <section aria-label={gift.productName} className="space-y-3 rounded-3xl border bg-background/80 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 gap-3">
          <Gift className="mt-0.5 size-5 shrink-0 text-brand-strong" aria-hidden />
          <div className="min-w-0">
            <p className="font-semibold break-words">{gift.productName}</p>
            {gift.variantName && <p className="text-sm text-muted-foreground">{gift.variantName}</p>}
            {showOrderLink && (
              <Link href={`/orders/${gift.orderNumber}`} className="text-sm text-brand-strong tabular-nums underline-offset-4 hover:underline">
                {t("viewOrder", { orderNumber: gift.orderNumber })}
              </Link>
            )}
          </div>
        </div>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium">{t(`status.${gift.status}`)}</span>
      </div>

      {gift.message && <p className="rounded-2xl bg-muted px-3 py-2 text-sm break-words whitespace-pre-line">{gift.message}</p>}
      {gift.claimedAt && <p className="text-sm text-muted-foreground">{t("claimedAt", { date: formatBangkokDateTime(gift.claimedAt, intlLocale(locale).date) })}</p>}

      {gift.link && !editing && (
        <div className="space-y-2">
          <Label htmlFor={`gift-link-${gift.id}`}>{t("link")}</Label>
          <div className="flex items-center gap-1">
            <Input id={`gift-link-${gift.id}`} readOnly value={gift.link} className="min-w-0 flex-1 text-xs" onFocus={(e) => e.currentTarget.select()} />
            <CopyButton value={gift.link} label={t("copy")} copiedLabel={t("copied")} />
          </div>
          <p className="text-xs text-muted-foreground">{t("linkHint")}</p>
          <div className="flex flex-wrap gap-2">
            <ConfirmDialog
              trigger={
                <Button type="button" variant="outline" size="sm" className="rounded-full" disabled={pending}>
                  {t("rotate")}
                </Button>
              }
              title={t("rotateTitle")}
              description={t("rotateBody")}
              confirmLabel={t("rotate")}
              cancelLabel={t("cancel")}
              onConfirm={() => act(() => rotateGiftLink(gift.id), t("rotated"))}
            />
            {gift.emailEnabled && (
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setEditing(true)}>
                {t("addEmail")}
              </Button>
            )}
          </div>
        </div>
      )}

      {open && gift.recipientEmail && !editing && (
        <div className="space-y-2 text-sm">
          <p className="break-all">
            <span className="text-muted-foreground">{t("email")}: </span>
            {gift.recipientEmail}
          </p>
          <p className="text-muted-foreground" role="status">
            {gift.status === "UNPAID" ? t("emailPending") : gift.emailSent ? t("emailSent") : t("emailFailed")}
          </p>
          <div className="flex flex-wrap gap-2">
            {gift.status === "WAITING_CLAIM" && gift.emailEnabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full"
                disabled={pending}
                onClick={() => run(() => updateGiftRecipient(gift.id, gift.recipientEmail), t("saved"))}
              >
                {pending && <Loader2 className="animate-spin" aria-hidden />}
                {t("resend")}
              </Button>
            )}
            {gift.emailEnabled && (
              <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setEditing(true)}>
                {t("editEmail")}
              </Button>
            )}
            <ConfirmDialog
              trigger={
                <Button type="button" variant="ghost" size="sm" className="rounded-full" disabled={pending}>
                  {t("useLink")}
                </Button>
              }
              title={t("useLink")}
              description={t("useLinkHint")}
              confirmLabel={t("useLink")}
              cancelLabel={t("cancel")}
              onConfirm={() => act(() => updateGiftRecipient(gift.id, null), t("saved"))}
            />
          </div>
        </div>
      )}

      {open && editing && (
        <form onSubmit={onSaveEmail} className="space-y-2">
          <Label htmlFor={`gift-email-${gift.id}`}>{t("email")}</Label>
          <Input id={`gift-email-${gift.id}`} name="email" type="email" required maxLength={254} defaultValue={gift.recipientEmail ?? ""} autoComplete="off" />
          <div className="flex gap-2">
            <Button type="submit" size="sm" className="rounded-full" disabled={pending} aria-busy={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden />}
              {t("save")}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => setEditing(false)}>
              {t("cancel")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
