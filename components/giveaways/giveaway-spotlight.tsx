import { getTranslations } from "next-intl/server";
import { Check, Gift, PartyPopper, Users } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { PreviewImage } from "@/components/shared/preview-image";
import { CountdownTimer } from "@/components/shop/countdown-timer";
import { PHASE_CHIP } from "@/components/giveaways/giveaway-card";
import { HalloweenGhost, Pumpkin } from "@/components/layout/seasonal-decor";
import type { HomeGiveaway } from "@/lib/giveaways/queries";
import { cn } from "@/lib/utils";

/** Home-page card for the giveaway running now (or about to, or just drawn). Links to its page to enter. */
export async function GiveawaySpotlight({
  giveaway: g,
  now,
  halloween,
}: {
  giveaway: HomeGiveaway;
  now: Date;
  halloween: boolean;
}) {
  const t = await getTranslations("giveaways");
  const tHome = await getTranslations("home.giveaway");
  const phase = g.phase === "DRAFT" ? "UPCOMING" : g.phase;
  const href = `/giveaways/${g.slug}`;
  const cta = g.entered
    ? tHome("ctaEntered")
    : phase === "OPEN"
      ? tHome("ctaEnter")
      : phase === "DRAWN"
        ? tHome("ctaResults")
        : tHome("ctaDetails");

  return (
    <section aria-labelledby="giveaway-spotlight" className="motion-reveal mx-auto max-w-6xl px-4 pb-10">
      <div className="relative overflow-hidden rounded-[2rem] bg-linear-to-br from-secondary via-card to-accent shadow-soft ring-1 ring-foreground/5">
        {halloween && (
          <>
            <HalloweenGhost className="pointer-events-none absolute top-4 right-4 size-14 opacity-90 sm:size-16" />
            <Pumpkin className="pointer-events-none absolute right-6 bottom-4 hidden size-10 rotate-12 md:block" />
          </>
        )}
        <div className="grid gap-5 p-4 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:items-center md:gap-8 md:p-8">
          <Link
            href={href}
            tabIndex={-1}
            aria-hidden
            className="group relative grid aspect-[4/3] place-items-center overflow-hidden rounded-3xl bg-secondary/60"
          >
            {g.imageUrl ? (
              <PreviewImage
                src={g.imageUrl}
                alt=""
                fill
                sizes="(min-width: 1152px) 520px, (min-width: 768px) 45vw, 100vw"
                className="object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none"
              />
            ) : (
              <Gift className="size-12 text-brand-strong/60" />
            )}
          </Link>

          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-strong">
                <PartyPopper className="size-4" aria-hidden /> {tHome("eyebrow")}
              </span>
              <span className={cn("rounded-full px-2.5 py-1 text-xs font-medium", PHASE_CHIP[phase])}>
                {t(`phase.${phase}`)}
              </span>
            </div>

            <h2 id="giveaway-spotlight" className="pr-14 text-2xl text-balance sm:text-3xl">
              {g.title}
            </h2>

            {(phase === "OPEN" || phase === "UPCOMING") && (
              <CountdownTimer
                endsAt={(phase === "OPEN" ? g.endsAt : g.startsAt).toISOString()}
                serverNow={now.toISOString()}
                label={phase === "OPEN" ? t("countdownOpen") : t("countdownUpcoming")}
                endedLabel={t("countdownEnded")}
              />
            )}

            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-4" aria-hidden /> {t("entries", { count: g.entries })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Gift className="size-4" aria-hidden /> {t("winnersCount", { count: g.winners })}
              </span>
            </p>

            {g.prizes.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">{t("prizes")}</p>
                <ul className="flex flex-wrap items-center gap-2">
                  {g.prizes.map((p, i) => (
                    <li
                      key={i}
                      title={p.name}
                      className="relative size-14 overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10 sm:size-16"
                    >
                      {p.imageUrl ? (
                        <PreviewImage src={p.imageUrl} alt={p.name} fill sizes="64px" className="object-cover" />
                      ) : (
                        <Gift className="absolute inset-0 m-auto size-5 text-muted-foreground" aria-label={p.name} />
                      )}
                    </li>
                  ))}
                  {g.morePrizes > 0 && (
                    <li className="grid size-14 place-items-center rounded-2xl bg-card text-sm font-medium text-muted-foreground ring-1 ring-foreground/10 sm:size-16">
                      +{g.morePrizes}
                    </li>
                  )}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button asChild size="lg" variant={g.entered ? "outline" : "default"} className="h-12 rounded-full px-7 text-base">
                <Link href={href}>
                  {g.entered && <Check aria-hidden />}
                  {cta}
                </Link>
              </Button>
              {phase === "OPEN" && !g.entered && <span className="text-xs text-muted-foreground">{tHome("free")}</span>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
