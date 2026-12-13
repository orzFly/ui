import { usePlotArea } from "recharts";

/**
 * Raymond's sunken well behind the plot, a list box's: the window colour, its top and left edged
 * in the shadow and the dark shadow, its bottom and right in the highlight. Drawn in the SVG, as
 * `shadow-sunken` cannot reach the plot inside it. `extend` takes in a lane past the plot. Draws
 * nothing in the default style.
 */
export function PlotWell({ extend = 0 }: { extend?: number }) {
  const plot = usePlotArea();
  if (!plot) return null;
  const { x, y, height: h } = plot;
  const w = plot.width + extend;
  return (
    <g
      aria-hidden
      className="hidden [shape-rendering:crispEdges] raymond:inline"
    >
      <rect x={x} y={y} width={w} height={h} className="fill-(--window)" />
      <path
        d={`M${x + 0.5},${y + h}V${y + 0.5}H${x + w}`}
        className="fill-none stroke-(--3d-shadow)"
      />
      <path
        d={`M${x + 1.5},${y + h - 1}V${y + 1.5}H${x + w - 1}`}
        className="fill-none stroke-(--3d-dark-shadow)"
      />
      <path
        d={`M${x + w - 0.5},${y}V${y + h - 0.5}H${x}`}
        className="fill-none stroke-(--3d-highlight)"
      />
    </g>
  );
}
