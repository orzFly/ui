# @orz/ui-chart

Charts drawn in the active `@orz/ui` theme's series colours, `chart-1` to `chart-5`: values over
time as bars, lines or areas (`TimeChart`), a value across categories (`CategoryChart`), a count a
day over a year (`CalendarHeatmap`), and a trend beside a figure (`Sparkline`). Each reads a value
by pointer, touch or keys, carries its data as a table for a screen reader, and is redrawn by every
style the library has.

## Install

<!-- generated:install by scripts/readme.ts: run `pnpm fmt` after changing a peer -->
```bash
pnpm add @orz/ui-chart @orz/query @orz/themes @orz/ui lucide-react radix-ui react react-dom sonner
```
<!-- /generated -->

## CSS

```css
@import "tailwindcss";
@import "@orz/ui/styles.css";
@import "@orz/ui-chart/styles.css";
```

Import it after `@orz/ui/styles.css`. Like `@orz/ui`'s stylesheet, it registers `@source "./dist"`
on its own.

## Entry points

| Import | Contents |
|---|---|
| `@orz/ui-chart/time-chart` | `TimeChart` |
| `@orz/ui-chart/category-chart` | `CategoryChart` |
| `@orz/ui-chart/calendar-heatmap` | `CalendarHeatmap` |
| `@orz/ui-chart/sparkline` | `Sparkline` |
| `@orz/ui-chart/styles.css` | `@source "./dist"`, and the focus ring of the SVG a chart draws in |
