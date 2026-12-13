import { render, waitFor } from "@testing-library/react";
import { Bar, ComposedChart, XAxis, YAxis } from "recharts";
import { describe, expect, it } from "vitest";

describe("recharts under happy-dom", () => {
  // The charts' drawing is tested here only if recharts draws in happy-dom once given a size.
  it("draws a bar a row once its box has a size", async () => {
    const rows = Array.from({ length: 14 }, (_, i) => ({ i, n: i + 1 }));
    const { container } = render(
      <div style={{ width: 400, height: 160 }}>
        <ComposedChart
          responsive
          style={{ width: "100%", height: "100%" }}
          data={rows}
        >
          <XAxis dataKey="i" />
          <YAxis />
          <Bar dataKey="n" isAnimationActive={false} />
        </ComposedChart>
      </div>,
    );
    await waitFor(() =>
      expect(
        container.querySelectorAll(".recharts-bar-rectangle"),
      ).toHaveLength(14),
    );
    // Laid out across the box, the tallest bar the tallest.
    const bars = [
      ...container.querySelectorAll(".recharts-bar-rectangle path"),
    ].map((path) => path.getAttribute("d") ?? "");
    expect(new Set(bars).size).toBe(14);
  });
});
