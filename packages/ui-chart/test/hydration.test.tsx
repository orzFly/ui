import { TimestampProvider } from "@orz/ui/components/timestamp";
import { act, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CalendarHeatmap } from "../src/calendar-heatmap.tsx";
import { CategoryChart } from "../src/category-chart.tsx";
import { Sparkline } from "../src/sparkline.tsx";
import { TimeChart } from "../src/time-chart.tsx";

// What the server wrote, hydrated as a page opened afresh: the same markup on the first render,
// then the reader's language and dates, and recharts' plot once it has measured.
const DAY = 86_400_000;
// Days of this year, so the reader's dates go without a year once hydrated.
const year = new Date().getUTCFullYear();
const start = Date.UTC(year, 5, 10);
const days = [3, 5, 4].map((signIns, i) => ({
  start: start + i * DAY,
  end: start + (i + 1) * DAY,
  signIns,
}));

async function serveThenHydrate(tree: ReactNode) {
  const root = document.createElement("div");
  root.innerHTML = renderToString(tree);
  document.body.append(root);
  const served = root.querySelector(
    "[data-slot=chart-table] tbody th",
  )?.textContent;
  const recoverable = vi.fn();
  await act(async () => {
    hydrateRoot(root, tree, { onRecoverableError: recoverable });
  });
  return { root, served, recoverable };
}

describe("the charts hydrated", () => {
  it("hydrate TimeChart with no mismatch, then draw the plot and write the reader's dates", async () => {
    const { root, served, recoverable } = await serveThenHydrate(
      <TimeChart
        aria-label="Sign-ins a day"
        data={days}
        series={[{ key: "signIns", label: "Sign-ins" }]}
      />,
    );
    expect(served).toBe(`${year}-06-10`);
    expect(recoverable).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(root.querySelectorAll(".recharts-bar-rectangle")).toHaveLength(3),
    );
    expect(
      root.querySelector("[data-slot=chart-table] tbody th")?.textContent,
    ).toBe("Jun 10");
    root.remove();
  });

  it("hydrate in a language a server and a browser may write apart, in digits until hydrated", async () => {
    const { root, served, recoverable } = await serveThenHydrate(
      <TimestampProvider locale="sv" timeZone="UTC">
        <TimeChart
          aria-label="Sign-ins a day"
          data={days}
          series={[{ key: "signIns", label: "Sign-ins" }]}
        />
        <CalendarHeatmap
          aria-label="Sign-ins a day"
          data={[
            { date: `${year}-06-10`, count: 1200 },
            { date: `${year}-06-11`, count: 2 },
          ]}
          label="Sign-ins"
        />
      </TimestampProvider>,
    );
    expect(served).toBe(`${year}-06-10`);
    expect(recoverable).not.toHaveBeenCalled();
    // Once hydrated, Swedish: "10 juni", and a thousand grouped by a space.
    await waitFor(() =>
      expect(
        root.querySelector("[data-slot=chart-table] tbody th")?.textContent,
      ).toMatch(/^10 juni/),
    );
    expect(
      root.querySelectorAll("[data-slot=chart-table]")[1]?.querySelector("td")
        ?.textContent,
    ).toMatch(/^1\s200$/);
    root.remove();
  });

  it("hydrate CategoryChart, CalendarHeatmap and Sparkline with no mismatch", async () => {
    const { root, recoverable } = await serveThenHydrate(
      <>
        <CategoryChart
          aria-label="Members by role"
          data={[
            { role: "Member", members: 9 },
            { role: "Guest", members: 3 },
          ]}
          category="role"
          value="members"
          label="Members"
        />
        <CalendarHeatmap
          aria-label="Sign-ins a day"
          data={[
            { date: `${year}-06-10`, count: 0 },
            { date: `${year}-06-11`, count: 2 },
          ]}
          label="Sign-ins"
        />
        <Sparkline aria-label="Sign-ins a day" data={days} value="signIns" />
      </>,
    );
    expect(recoverable).not.toHaveBeenCalled();
    root.remove();
  });
});
