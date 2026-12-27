import { Toolbar } from "@orz/ui/components/toolbar";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubToolbarLayout } from "../../../ui/test/stub-toolbar-layout.ts";
import { AnsiView, type AnsiViewProps } from "../../src/view/ansi-view.tsx";

const metrics = vi.hoisted(() => ({
  rowHeight: 20,
  cellWidth: 8,
  width: 800,
  viewportHeight: 400,
}));

vi.mock("../../src/view/metrics.ts", () => ({
  useCellMetrics: () => ({ ...metrics }),
}));

beforeEach(() => {
  metrics.width = 800;
});

const LONG = "word ".repeat(60);

const inBar = (parts: ReactNode) => <Toolbar aria-label="Bar">{parts}</Toolbar>;

const rows = (container: HTMLElement) =>
  container.querySelectorAll("[data-line]").length;

const wrapLines = () => screen.getByRole("button", { name: "Wrap lines" });
const pressed = () => wrapLines().getAttribute("aria-pressed");

function draw(props: Partial<AnsiViewProps> = {}) {
  const view = () => (
    <AnsiView chrome="pane" text={LONG} toolbar={inBar} {...props} />
  );
  const drawn = render(view());
  return {
    ...drawn,
    wrapped: () => rows(drawn.container) > 1,
    /** The view as wide as `cells` cells, and a little over. */
    widen(cells: number) {
      metrics.width = cells * 8 + 5;
      drawn.rerender(view());
    },
  };
}

describe("when a line wraps", () => {
  it("is never unless asked, always with `wrap`", () => {
    const { wrapped, unmount } = draw();
    expect([wrapped(), pressed()]).toEqual([false, "false"]);
    unmount();
    const asked = draw({ wrap: true });
    expect([asked.wrapped(), pressed()]).toEqual([true, "true"]);
  });

  it("narrow, is where the text has no room for 80 cells", () => {
    const { wrapped, widen } = draw({ wrap: "narrow" });
    widen(80);
    expect([wrapped(), pressed()]).toEqual([false, "false"]);
    widen(79);
    expect([wrapped(), pressed()]).toEqual([true, "true"]);
  });

  it("narrow, counts the text's own column, past the line numbers", () => {
    const { wrapped, widen } = draw({ wrap: "narrow", chrome: "file" });
    // One digit, a cell each side of the rule.
    widen(83);
    expect(wrapped()).toBe(false);
    widen(82);
    expect(wrapped()).toBe(true);
  });

  it("is the reader's to say once pressed, whatever the width becomes", () => {
    const { wrapped, widen } = draw({ wrap: "narrow" });
    widen(120);
    fireEvent.click(wrapLines());
    expect([wrapped(), pressed()]).toEqual([true, "true"]);
    widen(100);
    expect(wrapped()).toBe(true);
    fireEvent.click(wrapLines());
    widen(40);
    expect([wrapped(), pressed()]).toEqual([false, "false"]);
  });

  it.each([true, "narrow"] as const)(
    "waits for a width to wrap to, with wrap=%s",
    (wrap) => {
      metrics.width = 0;
      const { container, widen } = draw({ wrap });
      expect(rows(container)).toBe(1);
      expect(
        renderToString(<AnsiView chrome="pane" text={LONG} wrap={wrap} />),
      ).not.toContain("data-hang");
      widen(40);
      expect(rows(container)).toBeGreaterThan(1);
    },
  );
});

describe("Wrap lines in the ⋯", () => {
  let layout: ReturnType<typeof stubToolbarLayout>;
  beforeEach(() => {
    // The button, and no room for it beside what the bar pins.
    layout = stubToolbarLayout(60);
  });
  afterEach(() => layout.restore());

  const inFullBar = (parts: ReactNode) => (
    <Toolbar aria-label="Bar">
      <span data-test-width="40">name</span>
      {parts}
    </Toolbar>
  );
  const more = () =>
    screen
      .getByRole("button", { name: /^More actions/ })
      .getAttribute("aria-label");

  it.each([
    [true, 40],
    ["narrow", 40],
    ["narrow", 100],
    [false, 100],
  ] as const)(
    "is counted once it is not as the view had it: wrap=%s at %i cells",
    async (wrap, cells) => {
      metrics.width = cells * 8;
      render(
        <AnsiView chrome="pane" text={LONG} wrap={wrap} toolbar={inFullBar} />,
      );
      await act(async () => {});
      expect(more()).toBe("More actions");
      const press = async () => {
        fireEvent.keyDown(
          screen.getByRole("button", { name: /^More actions/ }),
          { key: "Enter" },
        );
        fireEvent.click(
          await screen.findByRole("menuitemcheckbox", { name: "Wrap lines" }),
        );
        await act(async () => {});
      };
      await press();
      expect(more()).toBe("More actions (1 active)");
      await press();
      expect(more()).toBe("More actions");
    },
  );
});
