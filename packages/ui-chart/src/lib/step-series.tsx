import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import type * as React from "react";
import { partClass } from "../names.ts";
import { UNDRAWN_LINE } from "./color.ts";
import type { RowGeometry } from "./geometry.tsx";

/** A line, an area or a band, as the chart has resolved it. */
export interface PathSeries {
  key: string;
  color: string;
  mark: "line" | "area" | "band";
  /** The value held across each bucket, edge to edge, rather than joined from middle to middle. */
  step: boolean;
  /** One of a stack of areas: opaque, parted from the next by the surface. */
  stacked: boolean;
  /** Each row's run from and to, `null` where the value, or a band's edge, is not known. */
  spans: readonly ([number, number] | null)[];
}

type Point = [number, number];

/** Rows a stretch of a series covers, and whether they are still counting. */
interface Stretch {
  from: number;
  to: number;
  partial: boolean;
}

/**
 * A series' known rows in stretches, a stretch broken where a value is not known and where a
 * bucket still counting begins or ends. Joined middle to middle, a stretch shares its last row
 * with the next, and the piece into a bucket still counting is that bucket's.
 */
export function stretches(
  spans: readonly unknown[],
  partial: readonly boolean[],
  step: boolean,
): Stretch[] {
  const out: Stretch[] = [];
  let i = 0;
  while (i < spans.length) {
    if (spans[i] === null) {
      i++;
      continue;
    }
    let end = i;
    while (end + 1 < spans.length && spans[end + 1] !== null) end++;
    if (step) {
      for (let k = i; k <= end; k++) {
        const last = out[out.length - 1];
        const flag = partial[k] === true;
        if (last && last.to === k - 1 && last.partial === flag && k > i) {
          last.to = k;
        } else out.push({ from: k, to: k, partial: flag });
      }
    } else if (end > i) {
      // A piece joins row k to row k + 1, and is the later row's.
      for (let k = i; k < end; k++) {
        const last = out[out.length - 1];
        const flag = partial[k + 1] === true;
        if (last && last.to === k && last.partial === flag && k > i) {
          last.to = k + 1;
        } else out.push({ from: k, to: k + 1, partial: flag });
      }
    }
    i = end + 1;
  }
  return out;
}

const path = (points: readonly Point[]) =>
  `M${points.map(([x, y]) => `${x},${y}`).join("L")}`;

/**
 * The lines, areas and bands of a chart: joined middle to middle (`linear`), or each bucket's
 * value held edge to edge (`step`), the first and last buckets whole. Broken where a value is
 * not known; the stretch into a bucket still counting dashed, and its area paler. A stack of
 * areas is drawn top first, so each area's edge, drawn in the surface, parts it from the one
 * above. A band is its fill alone, on the lines' own points; where its two edges cross, it still
 * fills what is between them. Given `cut`, an id for it, what lies under the plot's foot is cut
 * off there.
 */
export function SeriesPaths({
  series,
  partial,
  geometry,
  bucketed,
  cut,
}: {
  series: readonly PathSeries[];
  partial: readonly boolean[];
  geometry: RowGeometry | undefined;
  /** Rows of buckets; a sample's value is held to the next sample. */
  bucketed: boolean;
  cut?: string;
}) {
  if (!geometry) return null;
  const { plot, xs, lefts, y } = geometry;
  const rights = bucketed ? geometry.rights : xs.map((x, k) => xs[k + 1] ?? x);
  const ordered = [...series].reverse();
  return (
    <g
      data-slot={slotOf("chart-layer")}
      aria-hidden
      className={partClass("chart-layer")}
      clipPath={cut === undefined ? undefined : `url(#${cut})`}
    >
      {cut !== undefined && (
        <clipPath id={cut}>
          {/* Cut at the foot alone, past the half of a line that runs along it. */}
          <rect
            x={plot.x - plot.width}
            y={plot.y - plot.height}
            width={3 * plot.width}
            height={2 * plot.height + 1}
          />
        </clipPath>
      )}
      {ordered.map((each) => {
        const bound = (row: number, edge: 0 | 1): number =>
          y((each.spans[row] as [number, number])[edge]);
        const points = (from: number, to: number, edge: 0 | 1) => {
          const out: Point[] = [];
          for (let k = from; k <= to; k++) {
            if (each.step) {
              out.push([lefts[k] as number, bound(k, edge)]);
              out.push([rights[k] as number, bound(k, edge)]);
            } else out.push([xs[k] as number, bound(k, edge)]);
          }
          return out;
        };
        const parts = stretches(each.spans, partial, each.step);
        return (
          <g
            key={each.key}
            style={{ "--orz-series": each.color } as React.CSSProperties}
          >
            {parts.map((part, n) => {
              const top = points(part.from, part.to, 1);
              const next = parts[n + 1];
              // A held value steps up or down to the next stretch's, as one line.
              const riser =
                each.step && next !== undefined && next.from === part.to + 1
                  ? ([
                      [lefts[next.from] as number, bound(next.from, 1)],
                    ] as Point[])
                  : [];
              const area =
                each.mark !== "line"
                  ? `${path([...top, ...points(part.from, part.to, 0).reverse()])}Z`
                  : undefined;
              return (
                <g key={part.from}>
                  {area !== undefined && (
                    <path
                      data-slot={slotOf("chart-area")}
                      d={area}
                      data-stacked={each.stacked ? "" : undefined}
                      data-partial={part.partial ? "" : undefined}
                      className={partClass("chart-area", {
                        mark: each.mark === "band" ? "band" : "area",
                      })}
                    />
                  )}
                  {!each.stacked && each.mark !== "band" && (
                    <path
                      data-slot={slotOf("chart-line")}
                      d={path([...top, ...riser])}
                      {...UNDRAWN_LINE}
                      data-partial={part.partial ? "" : undefined}
                      className={partClass("chart-line")}
                    />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
