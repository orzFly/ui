import type * as React from "react";

/**
 * The 45° hatch inside a bucket still counting: the series colour at 45% by default, and solid
 * under raymond, as GDI's diagonal brush. Its colour is `--series`, set on it.
 */
export function Hatch({ id, color }: { id: string; color: string }) {
  return (
    <pattern
      id={id}
      width={4}
      height={4}
      patternUnits="userSpaceOnUse"
      patternTransform="rotate(45)"
      style={{ "--series": color } as React.CSSProperties}
    >
      <rect
        width={1.5}
        height={4}
        className="fill-(--series) opacity-45 forced-color-adjust-none raymond:opacity-100 raymond:[shape-rendering:crispEdges]"
      />
    </pattern>
  );
}
