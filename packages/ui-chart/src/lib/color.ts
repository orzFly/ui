import { tagInk } from "@orz/ui/lib/tag-color";
import type { SeriesColor } from "./types.ts";

/** A theme picks five series colours for a chart. The three after them are for a diagram's source. */
export const SERIES_COLORS = 5;

// Only what is read here: the package builds without Node's types.
declare const process: { env: { NODE_ENV?: string } };

/** A bundler writes NODE_ENV in; a page loaded with none gets no warnings rather than an error. */
const dev = () => {
  try {
    return process.env.NODE_ENV !== "production";
  } catch {
    return false;
  }
};

const warned = new Set<string>();

/**
 * The CSS colour the series at `index` is drawn in: `chart-1` to `chart-5` by number, the
 * theme's tag colour for a tag name or any other colour value, and by its place when it has
 * none or one that does not parse. Past the fifth, places repeat the five.
 */
export function seriesColor(
  color: SeriesColor | undefined,
  index: number,
): string {
  if (typeof color === "number") return `var(--orz-chart-${color})`;
  const ink = tagInk(color);
  if (ink !== undefined) return ink;
  return `var(--orz-chart-${(index % SERIES_COLORS) + 1})`;
}

/**
 * The colours of a chart's series, in order. A series past the fifth with no colour of its own
 * takes a colour another series has, so a development build says so, once per chart's series.
 */
export function seriesColors(
  series: readonly { label: string; color?: SeriesColor }[],
): string[] {
  const unnamed = series
    .slice(SERIES_COLORS)
    .filter((each) => each.color === undefined)
    .map((each) => each.label);
  if (unnamed.length > 0 && dev()) {
    const message = `@orz/ui-chart: a chart has ${SERIES_COLORS} series colours of its theme's, so ${unnamed
      .map((label) => JSON.stringify(label))
      .join(
        ", ",
      )} repeat${unnamed.length === 1 ? "s" : ""} one of the first ${SERIES_COLORS}. Give each series past the fifth a \`color\`.`;
    if (!warned.has(message)) {
      warned.add(message);
      console.error(message);
    }
  }
  return series.map((each, index) => seriesColor(each.color, index));
}

/**
 * A line as it is with its look turned off: one in the ink, where SVG would fill what it goes
 * round. Attributes, the weakest there is, so any rule for the part is over them.
 */
export const UNDRAWN_LINE = { fill: "none", stroke: "currentColor" } as const;
