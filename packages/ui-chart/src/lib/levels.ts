/** How much of the series colour each of the four shades mixes into the surface, palest first. */
export const SHADES = [30, 55, 80, 100] as const;

/**
 * The upper bounds of a heatmap's levels, lowest first: the quartiles (nearest rank) of the
 * counts above 0, each level about a quarter of the days with any, so the busiest day does not
 * push every other into the palest. A bound two quartiles share is one level.
 */
export function levelBounds(counts: readonly (number | null)[]): number[] {
  const active = counts
    .filter((count): count is number => count !== null && count > 0)
    .sort((a, b) => a - b);
  const bounds: number[] = [];
  for (let k = 1; k <= 4; k++) {
    const bound = active[Math.max(0, Math.ceil((active.length * k) / 4) - 1)];
    if (bound !== undefined && bound !== bounds[bounds.length - 1]) {
      bounds.push(bound);
    }
  }
  return bounds;
}

/** A day's level: -1 for a day not known, 0 for none, else 1 up to the number of bounds. */
export function levelOf(
  count: number | null,
  bounds: readonly number[],
): number {
  if (count === null) return -1;
  if (count <= 0) return 0;
  const index = bounds.findIndex((bound) => count <= bound);
  return index === -1 ? bounds.length : index + 1;
}

/** The share of the series colour a level is drawn in: the levels spread over the four shades. */
export function shadeOf(level: number, levels: number): number {
  if (level <= 0) return 0;
  const step =
    levels <= 1
      ? SHADES.length - 1
      : Math.round(((level - 1) * (SHADES.length - 1)) / (levels - 1));
  return SHADES[step] as number;
}

/** What each level covers, for the legend: 0, then each bound's range from the one before. */
export function levelRanges(
  bounds: readonly number[],
): { level: number; from: number; to: number }[] {
  return [
    { level: 0, from: 0, to: 0 },
    ...bounds.map((to, k) => ({
      level: k + 1,
      from: (bounds[k - 1] ?? 0) + 1,
      to,
    })),
  ];
}
