import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { Season } from "@/lib/seasonal";

// Seasonal dressing (see lib/seasonal.ts). Every piece is decorative: hidden from screen readers
// and never in the way of a click. Pages use the Seasonal* components and pass the active season,
// so adding a season means adding a case here, not editing every page.

const INK = "#3b2f45";
const CHEEK = "#f5bfd4";

/* ───────────── Halloween ───────────── */

/** Cute ghost for empty states and the 404 page. Floats gently unless motion is reduced. */
function HalloweenGhost({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("seasonal-float size-20", className)}>
      <path
        d="M10 30C10 17 18 6 32 6s22 11 22 24v26l-5.5-5-5.5 5-5.5-5-5.5 5-5.5-5-5.5 5-5.5-5-5.5 5Z"
        fill="#ffffff"
        stroke={INK}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <ellipse cx="25" cy="28" rx="3" ry="4" fill={INK} />
      <ellipse cx="39" cy="28" rx="3" ry="4" fill={INK} />
      <circle cx="20.5" cy="35" r="2.5" fill={CHEEK} />
      <circle cx="43.5" cy="35" r="2.5" fill={CHEEK} />
      <ellipse cx="32" cy="37" rx="2.5" ry="3" fill={INK} />
    </svg>
  );
}

function Pumpkin({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <path d="M15 8c0-3 1.5-5 4.5-5.5L18 8Z" fill="#5f8a3c" />
      <ellipse cx="11" cy="19" rx="7" ry="9" fill="#f4a259" stroke="#c96a1f" strokeWidth="1.2" />
      <ellipse cx="21" cy="19" rx="7" ry="9" fill="#f4a259" stroke="#c96a1f" strokeWidth="1.2" />
      <ellipse cx="16" cy="19" rx="5.5" ry="9.5" fill="#f7b26f" stroke="#c96a1f" strokeWidth="1.2" />
      <path d="M10 17l2.5-3 2.5 3ZM17 17l2.5-3 2.5 3Z" fill={INK} />
      <path d="M11 22q5 3.5 10 0q-5 1.5-10 0Z" fill={INK} />
    </svg>
  );
}

function Bat({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 24" aria-hidden className={className}>
      <path
        d="M24 8c-1.2 0-2.2.6-2.7 1.5L20.6 6l-.3 3.6C17 7.4 12.5 6.3 7 7c3 1.5 4 4 3 6.5 2-1.5 5-1.2 6 .5 1-1.6 3-2 5-1 .5 2.5 1.8 4 3 4s2.5-1.5 3-4c2-1 4-.6 5 1 1-1.7 4-2 6-.5-1-2.5 0-5 3-6.5-5.5-.7-10 .4-13.3 2.6L27.4 6l-.7 3.5C26.2 8.6 25.2 8 24 8Z"
        fill="currentColor"
      />
      <circle cx="22.6" cy="11.2" r=".9" fill="#f7b26f" />
      <circle cx="25.4" cy="11.2" r=".9" fill="#f7b26f" />
    </svg>
  );
}

/* ───────────── Christmas ───────────── */

/**
 * Snowman in a pink Santa hat (the brand colour) and a mint scarf. He sways, blinks now and then,
 * and waves his right arm; all of it stops when the visitor asks for reduced motion.
 */
function Snowman({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("seasonal-sway size-20 overflow-visible", className)}>
      {/* Arms (the right one waves from the shoulder). */}
      <path d="M19 41 10 34m4 3.2-3.5.3" stroke="#8a6a4f" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path
        className="seasonal-wave"
        d="M45 41 54 33m-4 3.4 3.4.6"
        stroke="#8a6a4f"
        strokeWidth="2"
        strokeLinecap="round"
        fill="none"
      />
      {/* Body and head. */}
      <circle cx="32" cy="47" r="14.5" fill="#ffffff" stroke={INK} strokeWidth="2.2" />
      <circle cx="32" cy="24.5" r="11" fill="#ffffff" stroke={INK} strokeWidth="2.2" />
      <circle cx="32" cy="44" r="1.6" fill={INK} />
      <circle cx="32" cy="51" r="1.6" fill={INK} />
      {/* Scarf. */}
      <path d="M22 33.5q10 4 20 0l.8 3.2q-10.8 4.3-21.6 0Z" fill="#8cc7a1" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M37 36.5l1.5 7.5 3.6-.8-1.4-7.6Z" fill="#8cc7a1" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      {/* Face. */}
      <g className="seasonal-blink">
        <ellipse cx="28" cy="23.5" rx="1.7" ry="2.2" fill={INK} />
        <ellipse cx="36" cy="23.5" rx="1.7" ry="2.2" fill={INK} />
      </g>
      <circle cx="24.5" cy="28" r="2" fill={CHEEK} />
      <circle cx="39.5" cy="28" r="2" fill={CHEEK} />
      <path d="M32 26.3l6 1.6-6 1.4Z" fill="#f4a259" stroke="#c96a1f" strokeWidth=".8" strokeLinejoin="round" />
      {/* Santa hat. */}
      <path d="M22.5 15.5Q27 2 43 3.5q-2.6 5-2.2 12Z" fill={CHEEK} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="20.5" y="13.5" width="23" height="5" rx="2.5" fill="#ffffff" stroke={INK} strokeWidth="1.8" />
      <circle cx="44" cy="4" r="3" fill="#ffffff" stroke={INK} strokeWidth="1.6" />
    </svg>
  );
}

/** Small tree with a gold star, beside the logo (same drawing as the Christmas favicon). */
function ChristmasTree({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect x="14" y="25" width="4" height="5" rx="1" fill="#a7795a" />
      <path d="M16 7 7 19h4.5L6 26h20l-5.5-7H25Z" fill="#6fb38a" stroke="#3f7d58" strokeWidth="1.2" strokeLinejoin="round" />
      <circle cx="12.5" cy="22" r="1.3" fill={CHEEK} />
      <circle cx="19.5" cy="18" r="1.3" fill="#ffffff" />
      <circle cx="18" cy="23.5" r="1.3" fill="#f6c453" />
      <path d="m16 1.5 1.5 3.1 3.4.5-2.5 2.4.6 3.4-3-1.6-3 1.6.6-3.4-2.5-2.4 3.4-.5Z" fill="#f6c453" stroke="#d69d1f" strokeWidth=".8" strokeLinejoin="round" />
    </svg>
  );
}

function Snowflake({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} style={style} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7" />
      <path d="m9.5 3.5 2.5 2 2.5-2M9.5 20.5l2.5-2 2.5 2M3.6 10l3.1-.6L5.6 6.4M18.4 17.6l-1.1-3 3.1-.6M3.6 14l3.1.6-1.1 3M18.4 6.4l-1.1 3 3.1.6" />
    </svg>
  );
}

function GiftBox({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={className}>
      <rect x="5" y="13" width="22" height="16" rx="2.5" fill="#8cc7a1" stroke={INK} strokeWidth="1.4" />
      <rect x="3.5" y="9" width="25" height="6" rx="2" fill="#a9d8b9" stroke={INK} strokeWidth="1.4" />
      <path d="M14 9h4v20h-4Z" fill={CHEEK} stroke={INK} strokeWidth="1.2" />
      <path d="M16 9c-2-5-8-6-8-2.5S13 9 16 9Zm0 0c2-5 8-6 8-2.5S19 9 16 9Z" fill={CHEEK} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Fixed flake layout so server and client markup match: left %, size px, fall seconds, delay seconds,
 * and whether it is a drawn snowflake (larger, turns as it falls) or a soft dot.
 */
const FLAKES: readonly [number, number, number, number, boolean][] = [
  [3, 8, 11, -2, false], [8, 16, 14, -9, true], [13, 6, 9, -7, false], [19, 10, 12, -4, false],
  [25, 7, 10, -1, false], [30, 14, 13, -6, true], [36, 9, 11.5, -10, false], [42, 6, 9.5, -3, false],
  [47, 18, 15, -12, true], [52, 8, 10.5, -5, false], [58, 11, 12.5, -8, false], [63, 6, 9, -2.5, false],
  [68, 15, 13.5, -4.5, true], [73, 9, 11, -11, false], [78, 7, 10, -6.5, false], [83, 12, 12, -1.5, false],
  [88, 16, 14.5, -7.5, true], [92, 6, 9.5, -9.5, false], [97, 9, 11.5, -3.5, false],
];

/**
 * Snowfall over the home page's hero. CSS only (no client JS), behind nothing interactive. White
 * with an icy edge so it shows on the white page and on banner photos. Hidden entirely when the
 * visitor asks for reduced motion.
 */
export function Snowfall() {
  return (
    <div aria-hidden className="seasonal-snowfall pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {FLAKES.map(([left, size, duration, delay, drawn]) => {
        const style = { left: `${left}%`, width: size, height: size, animationDuration: `${duration}s`, animationDelay: `${delay}s` };
        return drawn ? (
          <span key={left} className="seasonal-flake seasonal-flake-spin absolute -top-5 text-white drop-shadow-[0_0_1.5px_#7fb6cf]" style={style}>
            <Snowflake className="size-full" />
          </span>
        ) : (
          <span
            key={left}
            className="seasonal-flake absolute -top-4 rounded-full bg-white shadow-[0_0_0_1px_rgb(127_182_207/0.55),0_1px_3px_rgb(127_182_207/0.4)]"
            style={style}
          />
        );
      })}
    </div>
  );
}

/** Bulb colours along the garland, repeating: brand pink, mint, gold, icy blue. */
const BULBS = ["#f5a3c4", "#8cd3a8", "#f6c453", "#8fc8e8"] as const;
const GARLAND_TILES = 64; // 64 × 40 px covers a 2560 px-wide screen; the strip clips the rest.

/**
 * String of fairy lights hanging just below the header, on every page and every screen size. The
 * bulbs twinkle in a staggered wave. It hangs over the top of the page (pointer-events: none).
 */
export function ChristmasGarland() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-full flex h-4 overflow-hidden">
      {Array.from({ length: GARLAND_TILES }, (_, i) => (
        <svg key={i} viewBox="0 0 40 16" className="h-4 w-10 shrink-0">
          <path d="M0 1.5Q20 9 40 1.5" fill="none" stroke="#7d8f85" strokeWidth="1" />
          <rect x="18.3" y="4.4" width="3.4" height="2.6" rx=".6" fill="#9aa1ab" />
          <ellipse
            className="seasonal-twinkle"
            style={{ animationDelay: `${(i % 4) * -0.55}s` }}
            cx="20"
            cy="10.4"
            rx="2.7"
            ry="4"
            fill={BULBS[i % BULBS.length]}
          />
        </svg>
      ))}
    </div>
  );
}

/**
 * Waving snowman on the home page, sitting on the line between the hero and the trust bar, with a
 * greeting bubble on wider screens. `greeting` is the translated text.
 */
export function HomeSnowman({ greeting }: { greeting: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute right-4 bottom-full flex items-end gap-1 sm:right-8">
      <span className="mb-10 hidden rounded-2xl rounded-br-sm bg-card px-3 py-1.5 text-sm font-medium whitespace-nowrap shadow-soft ring-1 ring-foreground/10 sm:block">
        {greeting}
      </span>
      <Snowman className="size-14 sm:size-20" />
    </div>
  );
}

/* ───────────── What each page uses ───────────── */

/** Mascot for empty states, the 404 page and the giveaway card. */
export function SeasonalMascot({ season, className }: { season: Season; className?: string }) {
  return season === "halloween" ? <HalloweenGhost className={className} /> : <Snowman className={className} />;
}

/** Small mark beside the logo (wide enough screens only). */
export function SeasonalLogoBadge({ season }: { season: Season }) {
  return season === "halloween" ? (
    <Pumpkin className="hidden size-5 -rotate-12 sm:block" />
  ) : (
    <ChristmasTree className="hidden size-6 -translate-y-0.5 sm:block" />
  );
}

/**
 * Decoration floating in the header's empty middle (wide screens only, where there is room). It stays
 * inside the header so it never covers the announcement bar or page content below it.
 */
export function SeasonalHeaderDecor({ season }: { season: Season }) {
  return (
    <div aria-hidden className="pointer-events-none hidden flex-1 items-center justify-center gap-10 md:flex">
      {season === "halloween" ? (
        <>
          <Bat className="seasonal-float w-11 -rotate-6 text-[#3b2f45] dark:text-[#c9a7e0]" />
          <Bat className="seasonal-float w-8 translate-y-1 rotate-6 text-[#3b2f45] [animation-delay:-1.6s] dark:text-[#c9a7e0]" />
        </>
      ) : (
        <>
          <Snowflake className="seasonal-float w-5 -translate-y-1 text-[#8fc1d8] dark:text-[#cfe6f2]" />
          <Snowflake className="seasonal-float w-7 translate-y-1 text-[#8fc1d8] [animation-delay:-1.2s] dark:text-[#cfe6f2]" />
          <Snowflake className="seasonal-float w-4 -translate-y-0.5 text-[#8fc1d8] [animation-delay:-2.3s] dark:text-[#cfe6f2]" />
        </>
      )}
    </div>
  );
}

/** Corner pieces on the home page's giveaway card. */
export function SeasonalGiveawayDecor({ season }: { season: Season }) {
  return (
    <>
      <SeasonalMascot season={season} className="pointer-events-none absolute top-4 right-4 size-14 opacity-90 sm:size-16" />
      {season === "halloween" ? (
        <Pumpkin className="pointer-events-none absolute right-6 bottom-4 hidden size-10 rotate-12 md:block" />
      ) : (
        <GiftBox className="pointer-events-none absolute right-6 bottom-4 hidden size-10 -rotate-6 md:block" />
      )}
    </>
  );
}

/** Tab icon for each season. */
export const SEASON_FAVICON: Record<Season, string> = {
  halloween: "/seasonal/halloween-icon.svg",
  christmas: "/seasonal/christmas-icon.svg",
};
