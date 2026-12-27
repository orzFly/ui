import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../../ui/test/part-css.ts";
import { stubToolbarLayout } from "../../../ui/test/stub-toolbar-layout.ts";
import { AnsiView } from "../../src/view/ansi-view.tsx";

vi.mock("../../src/view/metrics.ts", () => ({
  useCellMetrics: () => ({
    rowHeight: 20,
    cellWidth: 8,
    width: 800,
    viewportHeight: 400,
  }),
}));

const NAMES = ["FATAL", "ERROR", "WARN", "INFO", "DEBUG", "TRACE", "Other"];
const LOG = [
  "FATAL disk is gone",
  "ERROR request failed",
  "WARN slow query",
  "INFO ready",
  "DEBUG loaded",
  "TRACE tick",
  "done",
].join("\n");

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

async function draw(width = 1000) {
  const drawn = render(
    <AnsiView chrome="file" levels filename="app.log" text={LOG} />,
  );
  await act(async () => {});
  await layout.resize(width);
  return drawn;
}

const row = () => screen.getByRole("toolbar", { name: "Levels" });
/** The levels on the row, by name, those in the ⋯ left out as they are for a screen reader. */
const onRow = () =>
  within(row())
    .queryAllByRole("button")
    .map((button) => button.textContent?.split(" ")[0] ?? "")
    .filter((name) => NAMES.includes(name));
const more = () =>
  within(row()).queryByRole("button", { name: /^More levels/ });
async function openMore() {
  fireEvent.keyDown(more() as HTMLElement, { key: "Enter" });
  return screen.findByRole("menu");
}
const item = (name: string) =>
  screen.getByRole("menuitemcheckbox", { name: new RegExp(`^${name} `) });

describe("the levels' row", () => {
  it("lets go of Other first, then the levels from trace up, fatal last", async () => {
    await draw();
    expect(onRow()).toEqual(NAMES);
    expect(more()).toBeNull();
    const seen = new Set([NAMES.length]);
    for (let width = 700; width > 100; width -= 10) {
      await layout.resize(width);
      const left = onRow();
      expect(left).toEqual(NAMES.slice(0, left.length));
      seen.add(left.length);
      if (left.length < NAMES.length) expect(more()).not.toBeNull();
    }
    expect([...seen].length).toBeGreaterThan(4);
    // Whatever goes, the count stays.
    expect(within(row()).getByText("7 lines")).toBeTruthy();
  });

  it("holds what went into the ⋯ as ticked items, each with its dot and its count", async () => {
    await draw(330);
    await openMore();
    const trace = item("TRACE");
    expect(trace.getAttribute("aria-checked")).toBe("true");
    expect(trace.textContent).toBe("TRACE 1");
    const dot = trace.querySelector("[data-slot=ansi-view-chip-dot]");
    expect(dot?.getAttribute("data-level")).toBe("trace");
    expect(partCascaded(dot as Element, "background-color")).toBe(
      "var(--orz-log-level, var(--orz-muted-foreground))",
    );
  });

  it("counts on the ⋯ the levels in it that are hidden", async () => {
    const { container } = await draw(330);
    expect(more()?.getAttribute("aria-label")).toBe("More levels");
    await openMore();
    fireEvent.click(item("TRACE"));
    await act(async () => {});
    expect(container.querySelector("[data-level=trace][data-line]")).toBeNull();
    expect(screen.getByText("6 of 7 lines")).toBeTruthy();
    // Behind its open menu, so out of a screen reader's sight.
    const trigger = row().querySelector("[data-slot=toolbar-overflow-trigger]");
    expect(trigger?.getAttribute("aria-label")).toBe("More levels (1 hidden)");
  });

  it("shows a level alone on Shift+click in the ⋯ too", async () => {
    const { container } = await draw(330);
    await openMore();
    fireEvent.click(item("DEBUG"), { shiftKey: true });
    await act(async () => {});
    expect(
      [...container.querySelectorAll("[data-line]")].map((line) =>
        line.getAttribute("data-level"),
      ),
    ).toEqual(["debug"]);
    expect(screen.getByText("1 of 7 lines")).toBeTruthy();
  });

  it("is one Tab stop, the arrows walking on to the (i)", async () => {
    await draw();
    const stops = within(row())
      .getAllByRole("button")
      .filter((button) => button.tabIndex === 0);
    expect(stops).toHaveLength(1);
    const other = within(row()).getByRole("button", { name: /^Other / });
    other.focus();
    fireEvent.keyDown(other, { key: "ArrowRight" });
    // The bar hands the focus on a tick after.
    await act(() => new Promise((done) => setTimeout(done, 0)));
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "About the level filter",
    );
  });

  it("has no (i) under a finger, which has no Shift to hold", async () => {
    render(
      <div data-pointer="coarse">
        <AnsiView chrome="file" levels filename="app.log" text={LOG} />
      </div>,
    );
    await act(async () => {});
    await layout.resize(1000);
    expect(onRow()).toEqual(NAMES);
    expect(
      screen.queryByRole("button", { name: "About the level filter" }),
    ).toBeNull();
  });
});
