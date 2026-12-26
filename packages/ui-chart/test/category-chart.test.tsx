import { TimestampProvider } from "@orz/ui/components/timestamp";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  drawn,
  partCascaded,
  partDeclaration,
} from "../../ui/test/part-css.ts";
import {
  CategoryChart,
  type CategoryChartProps,
} from "../src/category-chart.tsx";

type Role = { role: string; members: number | null };

const ROLES: Role[] = [
  { role: "Member", members: 9 },
  { role: "Guest", members: 3 },
  { role: "Admin", members: 2 },
  { role: "Owner", members: 1 },
];

afterEach(() => {
  vi.restoreAllMocks();
});

const inEnglish = (children: ReactNode) => (
  <TimestampProvider locale="en-US" timeZone="UTC">
    {children}
  </TimestampProvider>
);

async function draw(props: Partial<CategoryChartProps<Role>> = {}) {
  const result = render(
    inEnglish(
      <CategoryChart<Role>
        aria-label="Members by role"
        data={ROLES}
        category="role"
        value="members"
        label="Members"
        {...(props as object)}
      />,
    ),
  );
  await waitFor(() =>
    expect(
      result.container.querySelectorAll(".recharts-bar-rectangle rect").length,
    ).toBeGreaterThan(0),
  );
  // The plot's box comes back up in an effect, which the names' column is measured on.
  await waitFor(() =>
    expect(
      result.container.querySelectorAll("svg text").length,
    ).toBeGreaterThan((props.data ?? ROLES).length),
  );
  return result;
}

const bars = (container: HTMLElement) =>
  [
    ...container.querySelectorAll(".recharts-bar-rectangle rect"),
  ] as SVGRectElement[];
const texts = (container: HTMLElement) =>
  [...container.querySelectorAll("svg text")].map((text) => text.textContent);
const surface = (container: HTMLElement) =>
  container.querySelector(".recharts-surface") as SVGSVGElement;
const live = (container: HTMLElement) =>
  container.querySelector("[aria-live=polite]")?.textContent;

/** Points at row `i` of `count`, the rows sharing the plot's 160px. */
function point(container: HTMLElement, i: number, count = ROLES.length) {
  fireEvent.pointerMove(
    container.querySelector("[data-slot=chart-plot]") as Element,
    { pointerType: "mouse", clientX: 200, clientY: ((i + 0.5) * 160) / count },
  );
}

describe("CategoryChart", () => {
  it("draws a bar a row in the order given, each value written past its bar", async () => {
    const { container } = await draw();
    expect(bars(container)).toHaveLength(4);
    expect(texts(container)).toEqual(
      expect.arrayContaining([
        "Member",
        "Guest",
        "Admin",
        "Owner",
        "9",
        "3",
        "2",
        "1",
      ]),
    );
    const widths = bars(container).map((bar) =>
      Number(bar.getAttribute("width")),
    );
    expect(widths).toEqual([...widths].sort((a, b) => b - a));
    // Each value sits 6px past the end of its bar.
    const first = bars(container)[0] as SVGRectElement;
    const nine = [...container.querySelectorAll("svg text")].find(
      (text) => text.textContent === "9",
    );
    expect(Number(nine?.getAttribute("x"))).toBeCloseTo(
      Number(first.getAttribute("x")) + Number(first.getAttribute("width")) + 6,
    );
  });

  it("keeps every value inside the chart, the longest bar short of the values' lane", async () => {
    const { container } = await draw();
    const right = Math.max(
      ...bars(container).map(
        (bar) =>
          Number(bar.getAttribute("x")) + Number(bar.getAttribute("width")),
      ),
    );
    expect(right).toBeLessThan(400 - 6);
  });

  it("draws 0 as a 2px stub and a value not known as no bar, written No data", async () => {
    const { container } = await draw({
      data: [
        { role: "Member", members: 9 },
        { role: "Guest", members: null },
        { role: "Owner", members: 0 },
      ],
    });
    const drawn = bars(container);
    expect(drawn).toHaveLength(2);
    expect(drawn[1]?.getAttribute("width")).toBe("2");
    expect(texts(container)).toContain("No data");
  });

  it("writes every value in a table, the categories its row headers", async () => {
    const { container } = await draw();
    const table = container.querySelector("[data-slot=chart-table]");
    expect(table?.querySelector("caption")?.textContent).toBe(
      "Members by role",
    );
    expect(
      [...(table?.querySelectorAll("thead th") ?? [])].map(
        (th) => th.textContent,
      ),
    ).toEqual(["", "Members"]);
    const rows = [...(table?.querySelectorAll("tbody tr") ?? [])].map((row) =>
      [...row.children].map((cell) => `${cell.tagName}:${cell.textContent}`),
    );
    expect(rows[0]).toEqual(["TH:Member", "TD:9"]);
  });

  it("reads a row under a pointer: a lit row's fill across it and a little past, its name in the ink, no readout", async () => {
    const { container } = await draw();
    point(container, 2);
    const cue = container.querySelector("rect.orz-chart-row-cue") as Element;
    expect(partCascaded(cue, "fill")).toBe(
      drawn("chart-row-cue", "fill-card-hover", "fill"),
    );
    expect(Number(cue.getAttribute("x"))).toBeLessThan(0);
    // Which the svg would clip.
    expect(partDeclaration(surface(container), "overflow")).toMatchObject({
      value: "visible",
      layer: "orz.base",
    });
    const admin = [...container.querySelectorAll("svg text")].find(
      (text) => text.textContent === "Admin",
    );
    expect(partCascaded(admin as Element, "fill")).toBe(
      drawn("category-chart-name", "fill-foreground", "fill"),
    );
    expect(container.querySelector("[data-slot=chart-readout]")).toBeNull();
    expect(live(container)).toBe("Admin: 2");
  });

  it("steps rows with ↑ and ↓ as with ← and →", async () => {
    const { container } = await draw();
    const svg = surface(container);
    fireEvent.keyDown(svg, { key: "Home" });
    fireEvent.keyDown(svg, { key: "ArrowDown" });
    expect(live(container)).toBe("Guest: 3");
    fireEvent.keyDown(svg, { key: "ArrowRight" });
    expect(live(container)).toBe("Admin: 2");
    fireEvent.keyDown(svg, { key: "ArrowUp" });
    expect(live(container)).toBe("Guest: 3");
  });

  it("reads the last row on a focus from the keyboard", async () => {
    const { container } = await draw();
    const svg = surface(container);
    vi.spyOn(svg, "matches").mockImplementation(
      (selector) => selector === ":focus-visible",
    );
    act(() => svg.focus());
    expect(live(container)).toBe("Owner: 1");
  });

  it("draws what active says, and only asks to change it", async () => {
    const asked = vi.fn();
    const { container } = await draw({ active: 0, onActiveChange: asked });
    expect(live(container)).toBe("Member: 9");
    point(container, 3);
    expect(asked).toHaveBeenLastCalledWith(3);
    expect(live(container)).toBe("Member: 9");
  });

  it("cuts a name past 40% of the chart with an ellipsis, the table holding it whole", async () => {
    const long = "needs a design decision before work starts";
    const { container } = await draw({
      data: [
        { role: long, members: 4 },
        { role: "bug", members: 9 },
      ],
    });
    const name = texts(container).find((text) => text?.endsWith("…"));
    expect(name).toBeDefined();
    expect(long.startsWith((name ?? "").slice(0, -1))).toBe(true);
    expect(
      container.querySelector("[data-slot=chart-table] tbody th")?.textContent,
    ).toBe(long);
  });

  it("writes the empty words where there are no rows, and a placeholder while they load", async () => {
    render(
      inEnglish(
        <CategoryChart<Role>
          aria-label="Members by role"
          data={[]}
          category="role"
          value="members"
          label="Members"
          empty="No members yet"
        />,
      ),
    );
    expect(screen.getByText("No members yet")).not.toBeNull();
    const { container } = render(
      inEnglish(
        <CategoryChart<Role>
          aria-label="Members by role"
          data={[]}
          category="role"
          value="members"
          label="Members"
          loading
        />,
      ),
    );
    expect(
      container.querySelectorAll(
        "[data-slot=delayed-skeleton] [data-slot=skeleton]",
      ),
    ).toHaveLength(3);
  });

  it("takes its height from its rows", async () => {
    const { container } = await draw();
    expect(
      container.querySelector<HTMLElement>("[data-slot=category-chart]")?.style
        .height,
    ).toBe("calc(4 * (1lh + 0.75rem) + var(--orz-category-chart-edge, 0px))");
  });
});
