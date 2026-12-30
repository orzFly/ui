// @vitest-environment node
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { measureEntry } from "../../../scripts/entry-size.ts";

const PACKAGE = fileURLToPath(new URL("..", import.meta.url));
const source = (file: string) =>
  JSON.stringify(fileURLToPath(new URL(`../src/${file}`, import.meta.url)));

/** An app that draws what `imports` gives it. */
const app = (imports: string[], children: string) =>
  [
    `import { createRoot } from "react-dom/client";`,
    ...imports,
    'createRoot(document.getElementById("root")).render(',
    `  <>${children}</>,`,
    ");",
    "",
  ].join("\n");

/** The packages recharts brings, any one of which in the entry means recharts came in. */
const RECHARTS = ["recharts", "victory-vendor", "@reduxjs/toolkit", "immer"];
const brought = (byPackage: Map<string, number>) =>
  RECHARTS.filter((pkg) => (byPackage.get(pkg) ?? 0) > 0);

// Each chart is an entry point of its own so that an app drawing only a heatmap or a sparkline
// never bundles recharts, which is most of the package's weight.
it("keeps recharts out of an app that draws only linked heatmaps and a sparkline", async () => {
  const { byPackage } = await measureEntry(
    PACKAGE,
    app(
      [
        `import { CalendarHeatmap } from ${source("calendar-heatmap.tsx")};`,
        `import { useLinkedCharts } from ${source("linked-charts.ts")};`,
        `import { Sparkline } from ${source("sparkline.tsx")};`,
        `const Days = () => <CalendarHeatmap aria-label="Days" data={[]} label="Days" link={useLinkedCharts()} />;`,
      ],
      `<Days /><Sparkline aria-label="Trend" data={[]} value="n" />`,
    ),
  );
  expect(byPackage.get("@orz/ui-chart") ?? 0).toBeGreaterThan(0);
  expect(brought(byPackage)).toEqual([]);
}, 120_000);

it("finds recharts in an app that draws a TimeChart", async () => {
  const { byPackage } = await measureEntry(
    PACKAGE,
    app(
      [`import { TimeChart } from ${source("time-chart.tsx")};`],
      `<TimeChart aria-label="Days" data={[]} series={[]} />`,
    ),
  );
  expect(brought(byPackage)).toContain("recharts");
}, 120_000);
