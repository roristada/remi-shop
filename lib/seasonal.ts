// Seasonal storefront dressing (colours, decorations, favicon). Decoration only: nothing here
// changes prices or what can be bought. Server time decides, so every visitor sees the same theme.

export const SEASONS = ["halloween", "christmas"] as const;
export type Season = (typeof SEASONS)[number];

type SeasonWindow = { season: Season; startsAt: Date; endsAt: Date };

/** Start inclusive, end exclusive, in Thai time. Add next year's dates (or another season) here. */
export const SEASON_WINDOWS: readonly SeasonWindow[] = [
  { season: "halloween", startsAt: new Date("2026-10-20T00:00:00+07:00"), endsAt: new Date("2026-11-01T00:00:00+07:00") },
  // Christmas through New Year's Eve, one theme.
  { season: "christmas", startsAt: new Date("2026-12-10T00:00:00+07:00"), endsAt: new Date("2027-01-01T00:00:00+07:00") },
];

/** `SEASON_PREVIEW=christmas npm run dev` shows a season before its dates. Ignored outside development. */
function previewSeason(): Season | null {
  if (process.env.NODE_ENV !== "development") return null;
  const value = process.env.SEASON_PREVIEW;
  return SEASONS.find((s) => s === value) ?? null;
}

export function activeSeason(now: Date = new Date()): Season | null {
  const preview = previewSeason();
  if (preview) return preview;
  const t = now.getTime();
  return SEASON_WINDOWS.find((w) => t >= w.startsAt.getTime() && t < w.endsAt.getTime())?.season ?? null;
}
