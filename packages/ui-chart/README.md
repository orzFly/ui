# @orz/ui-chart

Charts drawn in the active `@orz/ui` theme's series colours, `chart-1` to `chart-5`: values over
time as bars, lines, areas or the band between two lines (`TimeChart`), a value across categories
(`CategoryChart`), a count a day over a year (`CalendarHeatmap`), and a trend beside a figure
(`Sparkline`). Each reads a value by pointer, touch or keys, and carries its data as a table for a
screen reader. On a `TimeChart` and a `CalendarHeatmap` a reader selects a stretch of time too, and
`useLinkedCharts` joins several of them, so what is read or selected on one shows on them all.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-chart @orz/query @orz/themes @orz/ui lucide-react radix-ui react react-dom sonner
```
<!-- /generated -->

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/tailwind.css";
```

The charts bring their own look, as `@orz/ui`'s components do, so there is no stylesheet of this
package's to import. A page
that loads its stylesheets itself imports `styles.css`. There is a look a chart, and `chart`, which holds what
they share: the plot, the legend, the readout and the marks. All of them are drawn in cascade layers that
come before the app's own classes, so a class passed through `className`, and any rule of the app's
for a part (`.orz-chart-bar`), wins over them in every state. `orz({ unstyled: ["chart"] })` from
`@orz/ui/vite` turns one off and leaves the boxes, so a chart is still laid out, read and scrolled.

On a page, `TimeChart` and `CategoryChart` are a groove with the plot a block in it, and on a `Card` or in
a `Frame` they stand on that, so neither wants a box round it. A `CalendarHeatmap` and a `Sparkline`
stand on whatever they lie on.

Each mark reads its series' colour as `--orz-series`, set on it or above it, and is parted from the next
by the ground it lies on, `--orz-chart-surface`: the plot's block, `var(--orz-card)`, and under a
heatmap's days `var(--orz-background)`, until an app sets another on the chart. A rule of the app's own that reads either gives it a fallback:
`var(--orz-series, var(--orz-chart-1))`.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-chart/time-chart` | `TimeChart` |
| `@orz/ui-chart/category-chart` | `CategoryChart` |
| `@orz/ui-chart/calendar-heatmap` | `CalendarHeatmap` |
| `@orz/ui-chart/linked-charts` | `useLinkedCharts` |
| `@orz/ui-chart/sparkline` | `Sparkline` |
| `@orz/ui-chart/names` | `cls`, `sel`, `partClass`, `readPart`: the class names its parts carry, as `@orz/ui/names` gives `@orz/ui`'s |
| `@orz/ui-chart/css/<name>` | `all.css`, `calendar-heatmap.base.css`, `calendar-heatmap.css`, `category-chart.base.css`, `category-chart.css`, `chart.base.css`, `chart.css`, `properties.css`, `sparkline.base.css`, `sparkline.css`, `time-chart.base.css`, `time-chart.css` |
| `@orz/ui-chart/contract.json` | its parts, their classes and short names, and the look that draws each |
| `@orz/ui-chart/styles.css` | every look of the package, for a page that loads its stylesheets itself |
