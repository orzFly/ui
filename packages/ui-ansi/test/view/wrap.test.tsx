import { Toolbar } from "@orz/ui/components/toolbar";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../../ui/test/part-css.ts";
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

describe("on paper", () => {
  const lines = (container: HTMLElement) => [
    ...container.querySelectorAll<HTMLElement>("[data-line]"),
  ];
  const printing = (type: "beforeprint" | "afterprint") =>
    act(() => {
      window.dispatchEvent(new Event(type));
    });
  const text = (count: number) =>
    Array.from({ length: count }, (_, i) => `    ${i} ${LONG}`).join("\n");

  it.each([true, false])(
    "each line is one box the paper wraps, no narrower than the paper: wrap=%s",
    (wrap) => {
      const { container } = draw({ wrap, chrome: "file", text: text(3) });
      const drawn = () => {
        const all = lines(container);
        const box = all[0]?.parentElement as HTMLElement;
        return [box.style.width, ...all.map((row) => row.outerHTML)];
      };
      const before = drawn();
      printing("beforeprint");
      expect(lines(container).map((row) => row.dataset.line)).toEqual([
        "0",
        "1",
        "2",
      ]);
      const [row] = lines(container) as [HTMLElement];
      const words = row.querySelector("[data-text]") as HTMLElement;
      expect((row.parentElement as HTMLElement).style.width).toBe("");
      expect(partCascaded(row, "height", { print: true })).toBe("auto");
      expect(partCascaded(row, "white-space", { print: true })).toBe(
        "pre-wrap",
      );
      expect(partCascaded(row, "overflow-wrap", { print: true })).toBe(
        "anywhere",
      );
      // Its later rows two cells past its indentation, behind the ↳ as on the screen.
      expect(row.style.getPropertyValue("--orz-ansi-view-hang")).toBe("6ch");
      expect(partCascaded(words, "padding-left")).toBe(
        "var(--orz-ansi-view-hang, 0ch)",
      );
      expect(partCascaded(words, "text-indent")).toBe(
        "calc(-1 * var(--orz-ansi-view-hang, 0ch))",
      );
      expect(partCascaded(row, "top", { pseudo: "::after" })).toBe("1lh");
      printing("afterprint");
      expect(drawn()).toEqual(before);
    },
  );

  it("lets go of a height it scrolls in, and in a pane it fills prints what it shows", () => {
    let content = 300;
    const sizes = [
      vi
        .spyOn(HTMLElement.prototype, "scrollHeight", "get")
        .mockImplementation(() => content),
      vi
        .spyOn(HTMLElement.prototype, "clientHeight", "get")
        .mockReturnValue(300),
    ];
    const bounded = draw({ wrap: true, maxHeight: "400px", text: text(3) });
    let scroller = screen.getByRole("region");
    const onPaper = () => {
      printing("beforeprint");
      const seen = [
        scroller.style.maxHeight,
        partCascaded(scroller, "overflow", { print: true }),
      ];
      printing("afterprint");
      return seen;
    };
    content = 900;
    expect(onPaper()).toEqual(["", "visible"]);
    expect(scroller.style.maxHeight).toBe("400px");
    bounded.unmount();
    draw({ wrap: true, text: text(3) });
    scroller = screen.getByRole("region");
    expect(onPaper()).toEqual(["", "auto"]);
    content = 300;
    expect(onPaper()).toEqual(["", "visible"]);
    for (const size of sizes) size.mockRestore();
  });

  // A print the page is not told of (a style inspector's, say) still loses nothing.
  it("a row laid out for the screen goes on too, as tall as it comes", () => {
    const { container } = draw({ wrap: true });
    const row = lines(container).at(-1) as HTMLElement;
    expect(row.hasAttribute("data-hang")).toBe(true);
    expect(partCascaded(row, "white-space", { print: true })).toBe("pre-wrap");
    expect(partCascaded(row, "height", { print: true })).toBe("auto");
    expect(partCascaded(row, "white-space")).toBe("pre");
  });

  it.each([
    ["mounted whole", 100],
    ["virtual", 3000],
  ])("leaves the reader where they were, %s", (_, count) => {
    const { container } = draw({
      wrap: true,
      maxHeight: "400px",
      text: text(count),
    });
    const scroller = screen.getByRole("region");
    scroller.scrollTop = 8 + 150 * 20;
    fireEvent.scroll(scroller);
    const before = lines(container).map((row) => row.dataset.line);
    printing("beforeprint");
    // Shorter, a browser would have cut it back.
    scroller.scrollTop = 40;
    fireEvent.scroll(scroller);
    printing("afterprint");
    expect(scroller.scrollTop).toBe(8 + 150 * 20);
    expect(lines(container).map((row) => row.dataset.line)).toEqual(before);
  });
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
