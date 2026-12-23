import "#base/chart.css";
import "#look/chart.css";
import { slotOf } from "@orz/ui/names";
import { partClass } from "../names.ts";

/**
 * Every value of a chart as a table a screen reader browses, hidden from sight: a row a bucket,
 * a category or a day, its first cell the row's header. In a box of its own, as a table is never
 * smaller than its rows: a year's, hidden on its own, would let the page scroll past its end.
 */
export function DataTable({
  name,
  head,
  rows,
}: {
  /** The chart's name: its label as the caption, or the id of what labels it. */
  name: { label: string } | { labelledBy: string };
  head: readonly string[];
  rows: readonly (readonly string[])[];
}) {
  return (
    <div data-slot={slotOf("chart-table")} className={partClass("chart-table")}>
      <table
        aria-labelledby={"labelledBy" in name ? name.labelledBy : undefined}
      >
        {"label" in name && <caption>{name.label}</caption>}
        <thead>
          <tr>
            {head.map((cell, column) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a column's place is its identity
              <th key={column} scope="col">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a row's place is its identity
            <tr key={index}>
              {row.map((cell, column) =>
                column === 0 ? (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a column's place is its identity
                  <th key={column} scope="row">
                    {cell}
                  </th>
                ) : (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a column's place is its identity
                  <td key={column}>{cell}</td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** What is being read, said politely as it changes; the chart's description. */
export function LiveRegion({ id, text }: { id: string; text: string }) {
  return (
    <div
      id={id}
      data-slot={slotOf("chart-live")}
      aria-live="polite"
      className={partClass("chart-live")}
    >
      {text}
    </div>
  );
}
