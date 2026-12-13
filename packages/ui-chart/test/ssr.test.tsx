// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CalendarHeatmap } from "../src/calendar-heatmap.tsx";
import { CategoryChart } from "../src/category-chart.tsx";
import { Sparkline } from "../src/sparkline.tsx";
import { TimeChart } from "../src/time-chart.tsx";

// What a page prerendered with a chart writes before any script runs: on a server, where any
// read of `window` throws.
const DAY = 86_400_000;
const start = Date.parse("2026-11-29T00:00:00Z");
const days = [3, 5, 4].map((signIns, i) => ({
  start: start + i * DAY,
  end: start + (i + 1) * DAY,
  signIns,
  other: signIns + 1,
  ...(i === 2 && { partial: true }),
}));

describe("the charts rendered on the server", () => {
  it("has no window here", () => {
    expect(typeof window).toBe("undefined");
  });

  it("writes TimeChart's frame, legend, table and live region, and no plot", () => {
    const html = renderToString(
      <TimeChart
        aria-label="Sign-ins a day"
        data={days}
        series={[
          { key: "signIns", label: "Sign-ins" },
          { key: "other", label: "Other", mark: "line" },
        ]}
      />,
    );
    expect(html).toContain('data-slot="time-chart"');
    expect(html).toContain('role="group"');
    expect(html).toContain('data-slot="chart-legend"');
    expect(html).toContain('data-slot="chart-table"');
    expect(html).toContain('aria-live="polite"');
    expect(html).not.toContain("<svg");
    // In English and UTC, with the year, as a Timestamp writes on the server.
    expect(html).toContain('<th scope="row">Nov 29, 2026</th>');
    expect(html).toContain("<td>4 so far</td>");
  });

  it("writes CategoryChart's frame and table, and no plot", () => {
    const html = renderToString(
      <CategoryChart
        aria-label="Members by role"
        data={[
          { role: "Member", members: 9 },
          { role: "Guest", members: 3 },
        ]}
        category="role"
        value="members"
        label="Members"
      />,
    );
    expect(html).toContain('data-slot="category-chart"');
    expect(html).toContain('<th scope="row">Member</th><td>9</td>');
    expect(html).not.toContain("<svg");
  });

  it("draws CalendarHeatmap whole, in English and UTC", () => {
    const html = renderToString(
      <CalendarHeatmap
        aria-label="Sign-ins a day"
        data={[
          { date: "2026-11-29", count: 0 },
          { date: "2026-11-30", count: 2 },
          { date: "2026-12-01", count: 4, partial: true },
        ]}
        label="Sign-ins"
      />,
    );
    expect(html.match(/data-index=/g)).toHaveLength(3);
    expect(html).toContain(">Mon<");
    expect(html).toContain('<th scope="row">Dec 1, 2026</th><td>4 so far</td>');
  });

  it("draws Sparkline whole", () => {
    const html = renderToString(
      <Sparkline aria-label="Sign-ins a day" data={days} value="signIns" />,
    );
    expect(html).toContain('role="img"');
    expect(html).toMatch(/<path d="M0,100L50,0"/);
  });
});
