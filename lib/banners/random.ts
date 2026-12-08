// Random product picks for the home banner carousel and the home "discover" row (pure parts).

export const RANDOM_BANNER_MAX = 8;
/** Candidates read before picking; a shop larger than this still gets a fair pick of recent stock. */
export const RANDOM_BANNER_POOL = 500;

/** `n` distinct items in random order (Fisher–Yates on a copy). `rand` is injectable for tests. */
export function pickRandom<T>(items: readonly T[], n: number, rand: () => number = Math.random): T[] {
  const copy = [...items];
  const count = Math.max(0, Math.min(n, copy.length));
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rand() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count);
}

/**
 * `n` distinct items in random order, taken first from those not in `avoid` (already shown elsewhere
 * on the page) and topped up from the avoided ones only when there are too few fresh items.
 */
export function pickRandomPreferring<T>(
  items: readonly T[],
  avoid: ReadonlySet<T>,
  n: number,
  rand: () => number = Math.random,
): T[] {
  const fresh = pickRandom(items.filter((i) => !avoid.has(i)), n, rand);
  if (fresh.length >= n) return fresh;
  return [...fresh, ...pickRandom(items.filter((i) => avoid.has(i)), n - fresh.length, rand)];
}
