import { Toolbar } from "@orz/ui/components/toolbar";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import {
  ContentCollapse,
  ContentCollapseBody,
  ContentCopy,
} from "@orz/ui-content/attachment";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeWindows,
  openWindow,
  renderThere,
} from "../../../ui/test/other-window.tsx";
import { drawn, partCascaded, partPx } from "../../../ui/test/part-css.ts";
import { readPart } from "../../src/names.ts";
import { stripAnsi } from "../../src/parse/parser.ts";
import { AnsiView, type AnsiViewLent } from "../../src/view/ansi-view.tsx";

vi.mock("@orz/ui/lib/clipboard", () => ({
  writeClipboard: vi.fn(async () => true),
}));

// happy-dom has no layout: 20px rows, 8px cells, 100 columns, 20 rows visible.
// The real hook still runs, so its probe is mounted; a test can ask for its
// numbers.
const metricsMode = vi.hoisted(() => ({ real: false }));
vi.mock("../../src/view/metrics.ts", async (importOriginal) => {
  const real =
    await importOriginal<typeof import("../../src/view/metrics.ts")>();
  return {
    useCellMetrics: (ref: Parameters<typeof real.useCellMetrics>[0]) => {
      const measured = real.useCellMetrics(ref);
      return metricsMode.real
        ? measured
        : { rowHeight: 20, cellWidth: 8, width: 800, viewportHeight: 400 };
    },
  };
});

beforeEach(() => {
  metricsMode.real = false;
  vi.mocked(writeClipboard).mockClear();
});

/** A bar of the caller's, as a fence's header is: the view's parts, then its Copy. */
function inBar(parts: ReactNode, lent: AnsiViewLent) {
  return (
    <Toolbar aria-label="Bar">
      {parts}
      <ContentCopy text={lent.copy} />
    </Toolbar>
  );
}

const follows = (a: Element, b: Element) =>
  (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

function rows(container: HTMLElement) {
  return [...container.querySelectorAll<HTMLElement>("[data-line]")];
}

function spanWithText(container: HTMLElement, text: string): HTMLElement {
  const found = [
    ...container.querySelectorAll<HTMLElement>("[data-text] > *"),
  ].find((el) => el.textContent === text);
  if (!found) throw new Error(`no run "${text}"`);
  return found;
}

function styleOf(el: HTMLElement): string {
  return el.getAttribute("style") ?? "";
}

describe("AnsiView runs", () => {
  it("draws each run with its style", () => {
    const { container } = render(
      <AnsiView
        chrome="pane"
        text={
          "\x1b[31mred\x1b[0m \x1b[1;4:3;58;5;196mwavy\x1b[0m \x1b[48;2;1;2;3mbg"
        }
      />,
    );
    expect(styleOf(spanWithText(container, "red"))).toContain(
      "var(--orz-ansi-red)",
    );
    const wavy = styleOf(spanWithText(container, "wavy"));
    expect(wavy).toContain("font-weight: 700");
    expect(wavy).toContain("wavy");
    expect(wavy).toContain("underline");
    expect(styleOf(spanWithText(container, "bg"))).toMatch(/rgb\(1 2 3\)/);
    expect(rows(container)[0].textContent).toBe("red wavy bg");
  });

  it("draws inverse, dim and hidden", () => {
    const { container } = render(
      <AnsiView
        chrome="pane"
        text={"\x1b[7minv\x1b[0m\x1b[2mdim\x1b[0m\x1b[8mhid"}
      />,
    );
    const inv = styleOf(spanWithText(container, "inv"));
    expect(inv).toContain("var(--orz-card)");
    expect(inv).toContain("var(--orz-foreground)");
    const dim = styleOf(spanWithText(container, "dim"));
    expect(dim).toContain("color-mix(in oklab, var(--orz-foreground)");
    expect(dim).not.toContain("opacity");
    expect(styleOf(spanWithText(container, "hid"))).toContain("transparent");
  });

  it("brightens bold palette colours with boldIsBright", () => {
    const text = "\x1b[1;32mok";
    const { container, rerender } = render(
      <AnsiView chrome="pane" text={text} />,
    );
    expect(styleOf(spanWithText(container, "ok"))).toContain(
      "var(--orz-ansi-green)",
    );
    rerender(<AnsiView chrome="pane" text={text} boldIsBright />);
    expect(styleOf(spanWithText(container, "ok"))).toContain(
      "var(--orz-ansi-bright-green)",
    );
  });

  it("renders an OSC 8 link as an anchor, and a javascript: one as text", () => {
    const { container } = render(
      <AnsiView
        chrome="pane"
        text={
          "\x1b]8;;https://example.com/x\x07site\x1b]8;;\x07 \x1b]8;;javascript:alert(1)\x07bad\x1b]8;;\x07"
        }
      />,
    );
    const link = screen.getByRole("link", { name: "site" });
    expect(link.getAttribute("href")).toBe("https://example.com/x");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    // A refused link leaves the run unstyled, merged with the space before.
    expect(spanWithText(container, " bad").tagName).toBe("SPAN");
    expect(container.querySelectorAll("a")).toHaveLength(1);
  });
});

describe("AnsiView chrome", () => {
  it("lends the stripped text for a bar's Copy", () => {
    render(
      <AnsiView
        chrome="pane"
        text={"\x1b[31ma\x1b[0m\nb\rc"}
        toolbar={inBar}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenCalledWith("a\nc");
  });

  it("lends one copy function for its whole life", () => {
    const seen: (() => string)[] = [];
    const record = (parts: ReactNode, lent: AnsiViewLent) => {
      seen.push(lent.copy);
      return parts;
    };
    const { rerender } = render(
      <AnsiView chrome="pane" text="a" toolbar={record} />,
    );
    rerender(<AnsiView chrome="pane" text="b" toolbar={record} />);
    expect(new Set(seen).size).toBe(1);
    expect(seen[0]()).toBe("b");
  });

  it("draws no gutter, header or commands in a pane", () => {
    const { container } = render(<AnsiView chrome="pane" text={"a\nb"} />);
    expect(container.querySelector("[data-gutter]")).toBeNull();
    expect(container.querySelector("[data-slot=content-header]")).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(screen.queryByText(/lines?$/)).toBeNull();
    expect(screen.getByRole("region", { name: "Terminal output" })).toBe(
      container.querySelector("[tabindex='0']"),
    );
  });

  it("numbers lines and counts them in a file", () => {
    const { container } = render(
      <AnsiView
        chrome="file"
        filename="build.log"
        downloadUrl="https://example.com/build.log"
        text={"one\ntwo\nthree"}
      />,
    );
    expect(screen.getByText("build.log")).toBeTruthy();
    expect(screen.getByText("3 lines")).toBeTruthy();
    const numbers = [...container.querySelectorAll("[data-gutter]")].map((el) =>
      el.getAttribute("data-n"),
    );
    expect(numbers).toEqual(["1", "2", "3"]);
    // The number is CSS content, so the row's own text is the line's.
    expect(rows(container)[1].textContent).toBe("two");
    const download = screen.getByRole("link", { name: "Download" });
    expect(download.getAttribute("href")).toBe("https://example.com/build.log");
    expect(screen.getByRole("region", { name: "build.log" })).toBeTruthy();
  });

  it("says 0 lines for empty text and still draws one row", () => {
    const { container } = render(<AnsiView chrome="file" text="" />);
    expect(screen.getByText("0 lines")).toBeTruthy();
    expect(rows(container)).toHaveLength(1);
  });

  it("counts lines while a large text is parsed", async () => {
    const text = "ok\n".repeat(400_000);
    render(<AnsiView chrome="file" text={text} />);
    expect(screen.getByText(/^Parsing… [\d,]+ lines$/)).toBeTruthy();
    await waitFor(
      () => expect(screen.getByText("400,001 lines")).toBeTruthy(),
      { timeout: 15_000 },
    );
  }, 20_000);

  it("says 1 line for one line", () => {
    render(<AnsiView chrome="file" text="x" />);
    expect(screen.getByText("1 line")).toBeTruthy();
  });

  it("toggles wrap: a 296-cell line at 100 columns takes 3 rows", () => {
    const { container } = render(
      <AnsiView chrome="pane" text={"x".repeat(296)} toolbar={inBar} />,
    );
    expect(rows(container)).toHaveLength(1);
    const wrap = screen.getByRole("button", { name: "Wrap lines" });
    expect(wrap.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(wrap);
    expect(wrap.getAttribute("aria-pressed")).toBe("true");
    const wrapped = rows(container);
    expect(wrapped).toHaveLength(3);
    expect(wrapped.map((row) => row.getAttribute("data-from"))).toEqual([
      "0",
      "100",
      "198",
    ]);
  });

  it("breaks a line at a space, its later rows as far in as they were counted narrower", () => {
    const { container } = render(
      <AnsiView chrome="pane" wrap text={`    at ${"word ".repeat(40)}`} />,
    );
    const drawn = rows(container).map((row) => [
      row.querySelector("[data-text]")?.textContent?.length,
      row.style.getPropertyValue("--orz-ansi-view-hang"),
    ]);
    // 100 columns, then 94: whole words of five cells, the first row's after seven.
    expect(drawn).toEqual([
      [97, ""],
      [90, "6ch"],
      [20, "6ch"],
    ]);
  });

  it("numbers only the first row of a wrapped line", () => {
    const { container } = render(
      <AnsiView chrome="file" wrap text={`${"x".repeat(150)}\ny`} />,
    );
    // 800px less a 3ch gutter of 24px leaves 97 columns.
    const numbers = [...container.querySelectorAll("[data-gutter]")].map((el) =>
      el.getAttribute("data-n"),
    );
    expect(numbers).toEqual(["1", null, "2"]);
  });
});

describe("AnsiView virtualisation", () => {
  // Under SYNC_PARSE_MAX, so it is parsed whole on the first render.
  const BIG = Array.from({ length: 100_000 }, (_, i) => `L${i}`).join("\n");

  it("mounts only the window of a 100k-line text", () => {
    const { container } = render(<AnsiView chrome="pane" text={BIG} />);
    const mounted = rows(container);
    // 20 visible rows plus 20 of overscan on each side.
    expect(mounted.length).toBeLessThanOrEqual(20 + 40);
    expect(mounted[0].getAttribute("data-line")).toBe("0");
    const scroller = screen.getByRole("region");
    expect(scroller.style.height).toBe("32rem");
  });

  it("in a cut block scrolls only sideways, however few its lines", () => {
    render(
      <ContentCollapse collapse>
        <ContentCollapseBody>
          <AnsiView chrome="pane" text={"L\n".repeat(200)} />
        </ContentCollapseBody>
      </ContentCollapse>,
    );
    const scroller = screen.getByRole("region");
    expect(partCascaded(scroller, "overflow")).toBe("auto hidden");
    // As much as the block's fade is tall, over which a link Tab reaches has to stand.
    expect(partCascaded(scroller, "scroll-padding-bottom")).toBe("3rem");
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(partCascaded(scroller, "overflow")).toBe("auto");
    expect(partCascaded(scroller, "scroll-padding-bottom")).toBeUndefined();
  });

  it("in a cut block takes a screen and scrolls only sideways; shown whole, 70vh", () => {
    const text = Array.from({ length: 10_000 }, (_, i) => `L${i}`).join("\n");
    render(
      <ContentCollapse collapse>
        <ContentCollapseBody>
          <AnsiView chrome="pane" text={text} />
        </ContentCollapseBody>
      </ContentCollapse>,
    );
    const scroller = screen.getByRole("region");
    expect(scroller.style.height).toBe("100vh");
    expect(partCascaded(scroller, "overflow")).toBe("auto hidden");
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(scroller.style.height).toBe("70vh");
    expect(partCascaded(scroller, "overflow")).toBe("auto");
  });

  // Counted, a log's longest line made an auto column of a grid as wide as itself, and the view ran
  // off a phone's screen (UI-602).
  it("asks for no width for its longest line, whatever its form", () => {
    const wide = `${"x".repeat(300)}\nshort`;
    const contained = () => partCascaded(screen.getByRole("region"), "contain");
    const { rerender } = render(<AnsiView chrome="file" text={wide} />);
    expect(contained()).toBe("inline-size");
    rerender(<AnsiView chrome="pane" maxHeight="400px" text={BIG} />);
    expect(contained()).toBe("inline-size");
  });

  it("keeps a height it was given in a cut block, and scrolls down it once it is shown whole", () => {
    const text = Array.from({ length: 10_000 }, (_, i) => `L${i}`).join("\n");
    render(
      <ContentCollapse collapse>
        <ContentCollapseBody>
          <AnsiView chrome="pane" maxHeight="400px" text={text} />
        </ContentCollapseBody>
      </ContentCollapse>,
    );
    const scroller = screen.getByRole("region");
    expect(scroller.style.height).toBe("400px");
    expect(partCascaded(scroller, "overflow")).toBe("auto hidden");
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(scroller.style.height).toBe("400px");
    expect(partCascaded(scroller, "overflow")).toBe("auto");
  });

  // Held to its own height, it is short of the block's cut: locked, its last lines could never be read.
  it("scrolls down a height of its own in a block that is not cut", () => {
    render(
      <ContentCollapse collapse="measure">
        <ContentCollapseBody>
          <AnsiView chrome="pane" maxHeight="400px" text={"L\n".repeat(200)} />
        </ContentCollapseBody>
      </ContentCollapse>,
    );
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
    const scroller = screen.getByRole("region");
    expect(scroller.style.maxHeight).toBe("400px");
    expect(partCascaded(scroller, "overflow")).toBe("auto");
  });

  it("leaves the wheel to the page while it is cut, though its rows are past a scroller's height", () => {
    // 800,000 rows of 20px are past the 15 million a scroller holds, so they step by whole rows.
    const text = "\n".repeat(800_000);
    render(
      <ContentCollapse collapse>
        <ContentCollapseBody>
          <AnsiView chrome="pane" text={text} />
        </ContentCollapseBody>
      </ContentCollapse>,
    );
    const scroller = screen.getByRole("region");
    const taken = () => !fireEvent.wheel(scroller, { deltaY: 200 });
    expect(taken()).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(taken()).toBe(true);
  });

  it("moves the window when scrolled", () => {
    const { container } = render(
      <AnsiView chrome="pane" maxHeight="400px" text={BIG} />,
    );
    const scroller = screen.getByRole("region");
    expect(scroller.style.height).toBe("400px");
    scroller.scrollTop = 50_000 * 20;
    fireEvent.scroll(scroller);
    const lines = rows(container).map((row) =>
      Number(row.getAttribute("data-line")),
    );
    expect(lines.length).toBeLessThanOrEqual(60);
    expect(lines[0]).toBe(49_980);
    expect(lines).toContain(50_000);
    expect(lines).toContain(50_019);
    expect(lines.at(-1)).toBe(50_039);
  });
});

function selectAndCopy(
  view: HTMLElement,
  start: [Node, number],
  end: [Node, number],
) {
  const range = document.createRange();
  range.setStart(...start);
  range.setEnd(...end);
  const selection = window.getSelection() as Selection;
  selection.removeAllRanges();
  selection.addRange(range);
  const setData = vi.fn();
  const proceeded = fireEvent.copy(view, { clipboardData: { setData } });
  return { setData, prevented: !proceeded };
}

function textNode(row: HTMLElement): Node {
  return row.querySelector("[data-text]")?.firstChild?.firstChild as Node;
}

describe("AnsiView selection copy", () => {
  it("joins the rows of one wrapped line without a newline", () => {
    const text = "a".repeat(150) + "b".repeat(150);
    const { container } = render(<AnsiView chrome="file" wrap text={text} />);
    const [first, second] = rows(container);
    const from = Number(second.getAttribute("data-from"));
    const { setData, prevented } = selectAndCopy(
      screen.getByRole("region"),
      [textNode(first), 90],
      [textNode(second), 20],
    );
    expect(setData).toHaveBeenCalledWith(
      "text/plain",
      text.slice(90, from + 20),
    );
    expect(prevented).toBe(true);
  });

  it("copies wrapped lines as they were written, no break, indentation or mark added", () => {
    const text = [
      `  at ${"load ".repeat(60)}end`,
      "next",
      `${"path/".repeat(50)}${"to ".repeat(40)}`,
    ].join("\n");
    const { container } = render(<AnsiView chrome="file" wrap text={text} />);
    const all = rows(container);
    expect(all.filter((row) => "hang" in row.dataset).length).toBeGreaterThan(
      4,
    );
    const { setData } = selectAndCopy(
      screen.getByRole("region"),
      [textNode(all[0]), 0],
      [all.at(-1) as HTMLElement, 2],
    );
    expect(setData).toHaveBeenCalledWith("text/plain", text);
  });

  it("separates lines with a newline", () => {
    const { container } = render(
      <AnsiView chrome="pane" text={"\x1b[32mfirst\x1b[0m\nmiddle\nlast"} />,
    );
    const all = rows(container);
    const { setData } = selectAndCopy(
      screen.getByRole("region"),
      [textNode(all[0]), 2],
      [textNode(all[2]), 3],
    );
    expect(setData).toHaveBeenCalledWith("text/plain", "rst\nmiddle\nlas");
  });

  it("leaves a selection reaching outside the rows to the browser", () => {
    const { container } = render(
      <AnsiView chrome="file" filename="out.log" text={"one\ntwo"} />,
    );
    const header = screen.getByText("out.log");
    const { setData, prevented } = selectAndCopy(
      screen.getByRole("region"),
      [header.firstChild as Node, 0],
      [textNode(rows(container)[1]), 2],
    );
    expect(setData).not.toHaveBeenCalled();
    expect(prevented).toBe(false);
  });
});

function copy(start: [Node, number], end: [Node, number]) {
  const range = document.createRange();
  range.setStart(...start);
  range.setEnd(...end);
  const selection = window.getSelection() as Selection;
  selection.removeAllRanges();
  selection.addRange(range);
  const setData = vi.fn();
  const proceeded = fireEvent.copy(screen.getByRole("region"), {
    clipboardData: { setData },
  });
  return { setData, prevented: !proceeded };
}

function copyBackwards(anchor: [Node, number], focus: [Node, number]) {
  const selection = window.getSelection() as Selection;
  selection.removeAllRanges();
  selection.setBaseAndExtent(anchor[0], anchor[1], focus[0], focus[1]);
  const setData = vi.fn();
  const proceeded = fireEvent.copy(screen.getByRole("region"), {
    clipboardData: { setData },
  });
  return { setData, prevented: !proceeded };
}

const textOf = (row: HTMLElement) =>
  row.querySelector("[data-text]") as HTMLElement;
const firstText = (row: HTMLElement) =>
  textOf(row).firstChild?.firstChild as Node;
const gutterOf = (row: HTMLElement) =>
  row.querySelector("[data-gutter]") as HTMLElement;

describe("AnsiView selection endpoints", () => {
  // 800px less a 3ch gutter leaves 97 columns.
  // The rows after a line's first have two fewer.
  const LONG = `${"a".repeat(97)}${"b".repeat(95)}${"c".repeat(10)}`;

  it("starts in a gutter and ends mid-way through a wrapped row", () => {
    const { container } = render(
      <AnsiView chrome="file" wrap text={`head\n${LONG}\ntail`} />,
    );
    const all = rows(container);
    expect(all).toHaveLength(5);
    const { setData, prevented } = copy(
      [gutterOf(all[1]), 0],
      [firstText(all[2]), 5],
    );
    expect(prevented).toBe(true);
    expect(setData).toHaveBeenCalledWith("text/plain", LONG.slice(0, 97 + 5));
  });

  it("ends in the gutter of a continuation row", () => {
    const { container } = render(
      <AnsiView chrome="file" wrap text={`${LONG}`} />,
    );
    const all = rows(container);
    const { setData } = copy([firstText(all[0]), 3], [gutterOf(all[2]), 0]);
    expect(setData).toHaveBeenCalledWith("text/plain", LONG.slice(3, 192));
  });

  it("ends in the gutter of the next line, keeping the newline", () => {
    const { container } = render(
      <AnsiView chrome="file" text={"one\ntwo\nthree"} />,
    );
    const all = rows(container);
    const { setData } = copy([firstText(all[0]), 1], [gutterOf(all[2]), 0]);
    expect(setData).toHaveBeenCalledWith("text/plain", "ne\ntwo\n");
  });

  it("handles endpoints on the row and [data-text] elements", () => {
    const { container } = render(
      <AnsiView chrome="file" text={"\x1b[31mre\x1b[0md\nsecond\nthird"} />,
    );
    const all = rows(container);
    // Row offset 2 is after the gutter and the text: the end of line 0.
    const a = copy([all[0], 2], [textOf(all[2]), 1]);
    expect(a.setData).toHaveBeenCalledWith("text/plain", "\nsecond\nthird");
    // Row offset 1 is between gutter and text: the start of the line.
    const b = copy([all[1], 1], [textOf(all[1]), 1]);
    expect(b.setData).toHaveBeenCalledWith("text/plain", "second");
    // [data-text] offset 1 in line 0 is after the "re" run.
    const c = copy([textOf(all[0]), 1], [all[1], 0]);
    expect(c.setData).toHaveBeenCalledWith("text/plain", "d\n");
  });

  it("maps an endpoint inside a link", () => {
    const { container } = render(
      <AnsiView
        chrome="pane"
        text={"go \x1b]8;;https://example.com/\x07there\x1b]8;;\x07 now\nnext"}
      />,
    );
    const link = screen.getByRole("link");
    const all = rows(container);
    const { setData } = copy(
      [link.firstChild as Node, 2],
      [firstText(all[1]), 2],
    );
    expect(setData).toHaveBeenCalledWith("text/plain", "ere now\nne");
    const d = copy([textOf(all[0]), 0], [link, 1]);
    expect(d.setData).toHaveBeenCalledWith("text/plain", "go there");
  });

  it("is direction-agnostic", () => {
    const { container } = render(
      <AnsiView chrome="pane" text={"alpha\nbeta\ngamma"} />,
    );
    const all = rows(container);
    const { setData, prevented } = copyBackwards(
      [firstText(all[2]), 2],
      [firstText(all[0]), 3],
    );
    expect(prevented).toBe(true);
    expect(setData).toHaveBeenCalledWith("text/plain", "ha\nbeta\nga");
  });

  it("copies across empty lines", () => {
    const { container } = render(<AnsiView chrome="file" text={"x\n\n\ny"} />);
    const all = rows(container);
    expect(all).toHaveLength(4);
    const { setData } = copy([textOf(all[1]), 0], [firstText(all[3]), 1]);
    expect(setData).toHaveBeenCalledWith("text/plain", "\n\ny");
  });

  it("keeps hidden text and tab-expanded text as drawn", () => {
    const { container } = render(
      <AnsiView chrome="pane" text={"a\tb \x1b[8msecret\x1b[0m!"} />,
    );
    const all = rows(container);
    const len = textOf(all[0]).textContent?.length ?? 0;
    const { setData } = copy([textOf(all[0]), 0], [all[0], 1]);
    expect(setData).toHaveBeenCalledWith(
      "text/plain",
      textOf(all[0]).textContent,
    );
    expect(len).toBeGreaterThan(0);
    expect(String(setData.mock.calls[0][1])).toContain("secret");
  });

  it("keeps a surrogate pair split by a row boundary intact", () => {
    // 96 narrow cells then a wide emoji does not fit 97 columns; it moves to
    // the next row whole.
    const text = `${"a".repeat(96)}\u{1F600}${"z".repeat(5)}`;
    const { container } = render(<AnsiView chrome="file" wrap text={text} />);
    const all = rows(container);
    for (const row of all) {
      const t = textOf(row).textContent ?? "";
      expect(/^[\uDC00-\uDFFF]/.test(t)).toBe(false);
      expect(/[\uD800-\uDBFF]$/.test(t)).toBe(false);
    }
    const { setData } = copy([firstText(all[0]), 95], [all[1], 2]);
    expect(setData).toHaveBeenCalledWith("text/plain", text.slice(95));
  });

  it("leaves a selection ending in another view to the browser", () => {
    const { container } = render(
      <>
        <AnsiView chrome="pane" text={"one"} />
        <AnsiView chrome="file" filename="b" text={"two"} />
      </>,
    );
    const [a, b] = rows(container);
    const region = screen.getAllByRole("region")[0];
    const range = document.createRange();
    range.setStart(firstText(a), 1);
    range.setEnd(firstText(b), 1);
    const selection = window.getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
    const setData = vi.fn();
    const proceeded = fireEvent.copy(region, { clipboardData: { setData } });
    expect(setData).not.toHaveBeenCalled();
    expect(proceeded).toBe(true);
  });

  it("maps an endpoint on the rows container inside the view", () => {
    // Inside the view but not inside a row, e.g. a drag past the last row:
    // the spec only falls back for endpoints outside the view.
    const { container } = render(
      <AnsiView chrome="file" wrap text={`${LONG}\nend`} />,
    );
    const all = rows(container);
    const body = all[0].parentElement as HTMLElement;
    const { setData, prevented } = copy(
      [firstText(all[0]), 0],
      [body, body.childNodes.length],
    );
    expect(prevented).toBe(true);
    expect(setData).toHaveBeenCalledWith("text/plain", `${LONG}\nend`);
  });
});

describe("AnsiView gutter never reaches copied text", () => {
  it("has no text node in any gutter, wrapped or not", () => {
    const text = Array.from({ length: 120 }, (_, i) =>
      i % 7 === 0 ? "w".repeat(250) : `line ${i}`,
    ).join("\n");
    for (const wrap of [false, true]) {
      const { container, unmount } = render(
        <AnsiView chrome="file" wrap={wrap} text={text} />,
      );
      for (const g of container.querySelectorAll("[data-gutter]")) {
        expect(g.childNodes).toHaveLength(0);
        expect(g.getAttribute("aria-hidden")).toBe("true");
        expect(g.classList).toContain("orz-ansi-view-gutter");
      }
      const gutter = container.querySelector("[data-gutter]") as Element;
      expect(partCascaded(gutter, "user-select")).toBe("none");
      expect(partCascaded(gutter, "color")).toBe(
        "var(--orz-muted-foreground-raised)",
      );
      // A whole-view selection's DOM text equals the model's lines.
      const drawn = rows(container as HTMLElement)
        .map((r) => textOf(r).textContent)
        .join("");
      expect(drawn).toBe(stripAnsi(text).replaceAll("\n", ""));
      const all = rows(container as HTMLElement);
      const { setData } = copy(
        [gutterOf(all[0]), 0],
        [all.at(-1) as HTMLElement, 2],
      );
      expect(setData).toHaveBeenCalledWith("text/plain", text);
      unmount();
    }
  });
});

describe("AnsiView Copy button", () => {
  const cases: [string, string][] = [
    ["sgr and cr", "\x1b[31ma\x1b[0m\nb\rc"],
    ["crlf and trailing newline", "one\r\ntwo\r\n"],
    [
      "tabs and osc",
      "a\tb\x1b]0;title\x07c\n\x1b]8;;https://example.com/\x07l\x1b]8;;\x07",
    ],
    ["cursor moves dropped", "ab\x1b[2Kc\x1b[1Ad"],
    ["empty", ""],
    ["only newlines", "\n\n"],
    ["overwrites", "abc\rX\nd\be\x1b[2K\x1b[1Gz\n"],
  ];
  for (const [name, text] of cases) {
    it(`copies stripAnsi of the whole text: ${name}`, () => {
      render(<AnsiView chrome="pane" text={text} toolbar={inBar} />);
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
      expect(writeClipboard).toHaveBeenCalledWith(stripAnsi(text));
    });
  }

  it("copies every line of a virtualised text, not just the window", () => {
    const big = Array.from({ length: 20_000 }, (_, i) => `L${i}`).join("\n");
    render(<AnsiView chrome="file" text={big} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenCalledWith(big);
  });

  it("copies the new text after the prop changes", () => {
    const { rerender } = render(
      <AnsiView chrome="pane" text="old" toolbar={inBar} />,
    );
    rerender(<AnsiView chrome="pane" text={"\x1b[1mnew"} toolbar={inBar} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenLastCalledWith("new");
  });

  it("copies the stripped whole text of a large log while still parsing", async () => {
    const line = "\x1b[32mok\x1b[0m line\n";
    const big = line.repeat(Math.ceil((1 << 20) / line.length) + 10);
    render(<AnsiView chrome="file" text={big} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenLastCalledWith(stripAnsi(big));
    await waitFor(() => expect(screen.queryByText(/^Parsing…/)).toBeNull(), {
      timeout: 15_000,
    });
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenLastCalledWith(stripAnsi(big));
  }, 20_000);
});

describe("AnsiView virtualised selection", () => {
  const BIG = Array.from({ length: 10_000 }, (_, i) => `L${i}`).join("\n");

  it("maps a selection between two mounted rows", () => {
    const { container } = render(<AnsiView chrome="file" text={BIG} />);
    const all = rows(container);
    const { setData, prevented } = copy(
      [firstText(all[3]), 1],
      [firstText(all[10]), 2],
    );
    expect(prevented).toBe(true);
    const lines = BIG.split("\n");
    expect(setData).toHaveBeenCalledWith(
      "text/plain",
      [lines[3].slice(1), ...lines.slice(4, 10), lines[10].slice(0, 2)].join(
        "\n",
      ),
    );
  });

  it("still maps the selection after its start row scrolls out", () => {
    const { container } = render(
      <AnsiView chrome="file" maxHeight="400px" text={BIG} />,
    );
    const all = rows(container);
    const range = document.createRange();
    range.setStart(firstText(all[2]), 0);
    range.setEnd(firstText(all[5]), 1);
    const selection = window.getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
    const scroller = screen.getByRole("region");
    scroller.scrollTop = 200 * 20;
    fireEvent.scroll(scroller);
    // Extend to a row now mounted far below. A browser has moved the start,
    // whose row unmounted, to the rows' parent ahead of the mounted rows.
    const target = rows(container).find(
      (r) => r.getAttribute("data-line") === "210",
    ) as HTMLElement;
    selection.setBaseAndExtent(
      target.parentElement as HTMLElement,
      0,
      firstText(target),
      2,
    );
    const setData = vi.fn();
    fireEvent.copy(scroller, { clipboardData: { setData } });
    const lines = BIG.split("\n");
    expect(setData).toHaveBeenCalledWith(
      "text/plain",
      [...lines.slice(2, 210), lines[210].slice(0, 2)].join("\n"),
    );
  });
});

describe("AnsiView chrome details", () => {
  it("a pane hands Wrap lines to the caller's bar, and nothing else", () => {
    const { container } = render(
      <AnsiView chrome="pane" text="x" toolbar={(parts) => parts} />,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(readPart(root, "ansi-view")).not.toBeNull();
    expect(partCascaded(root, "font-family")).toBe(
      drawn("ansi-view", "font-mono", "font-family"),
    );
    expect(
      screen.getAllByRole("button").map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Wrap lines"]);
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("a file is a block: a frame, and a header named by the file", () => {
    const { container } = render(
      <AnsiView
        chrome="file"
        filename="build.log"
        downloadUrl="https://example.com/build.log"
        text="x"
      />,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.slot).toBe("content-frame");
    expect(readPart(root, "ansi-view")).not.toBeNull();
    // The ground a log is read on is drawn on what scrolls, inside the frame's edge.
    expect(partCascaded(screen.getByRole("region"), "background-color")).toBe(
      "var(--orz-card)",
    );
    expect(partCascaded(root, "display")).toBe("flex");
    const header = screen.getByRole("toolbar", { name: "build.log" });
    expect(header.dataset.slot).toBe("content-header");
    // The view's data size is not the bar's.
    expect(partCascaded(header, "font-family")).toBe(
      drawn("ansi-view-header", "font-ui", "font-family"),
    );
    expect(header.querySelector("svg.lucide-file-terminal")).not.toBeNull();
  });

  it("a file's commands stand in the block's order, Copy last", () => {
    render(
      <AnsiView
        chrome="file"
        filename="build.log"
        downloadUrl="https://example.com/build.log"
        onOpen={() => {}}
        href="#view/build.log"
        text="x"
      />,
    );
    const header = screen.getByRole("toolbar", { name: "build.log" });
    const order = [
      within(header).getByRole("searchbox", { name: "Search log" }),
      within(header).getByRole("button", { name: "Wrap lines" }),
      within(header).getByRole("link", { name: "Download" }),
      within(header).getByRole("link", { name: "Open in the viewer" }),
      within(header).getByRole("button", { name: "Copy" }),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(follows(order[i - 1], order[i])).toBe(true);
    }
  });

  it("without a filename, a file is named by what it holds", () => {
    const { unmount } = render(<AnsiView chrome="file" levels text="x" />);
    expect(screen.getByRole("toolbar", { name: "log" })).toBeTruthy();
    unmount();
    render(<AnsiView chrome="file" text="x" />);
    expect(screen.getByRole("toolbar", { name: "ansi" })).toBeTruthy();
  });

  it("with onOpen, the name is a link to href whose plain click opens the viewer, as ⤢ does", () => {
    const onOpen = vi.fn();
    render(
      <AnsiView
        chrome="file"
        filename="a.log"
        onOpen={onOpen}
        href="#view/a.log"
        text="x"
      />,
    );
    const name = screen.getByRole("link", { name: "a.log" });
    expect(name.getAttribute("href")).toBe("#view/a.log");
    expect(name.getAttribute("title")).toBe("a.log");
    expect(fireEvent.click(name)).toBe(false);
    expect(onOpen).toHaveBeenCalledTimes(1);
    // A modified click is the browser's: a new tab.
    expect(fireEvent.click(name, { ctrlKey: true })).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);
    const open = screen.getByRole("link", { name: "Open in the viewer" });
    expect(open.getAttribute("href")).toBe("#view/a.log");
    expect(open.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("without onOpen, the name is plain text and there is no way to the viewer", () => {
    render(<AnsiView chrome="file" filename="a.log" text="x" />);
    expect(screen.queryByRole("link", { name: "a.log" })).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Open in the viewer" }),
    ).toBeNull();
    expect(screen.getByText("a.log").getAttribute("title")).toBe("a.log");
  });

  it("names its commands in tooltips, not native titles", () => {
    const { container } = render(
      <AnsiView
        chrome="file"
        filename="a.log"
        downloadUrl="https://example.com/a.log"
        levels
        text={"ERROR x\nINFO y"}
      />,
    );
    expect(container.querySelector("[title]:not([title='a.log'])")).toBeNull();
  });

  // Inherited, the text took a page's body or prose size, larger than the
  // controls around it.
  it.each(["pane", "file"] as const)(
    "%s chrome sets the data text size rather than inheriting the page's",
    (chrome) => {
      const { container } = render(<AnsiView chrome={chrome} text="x" />);
      const root = container.firstElementChild as HTMLElement;
      expect(partCascaded(root, "font-size")).toBe(
        drawn("ansi-view", "text-data", "font-size"),
      );
      expect(partPx(root, "line-height")).toBe(18);
    },
  );

  it("a caller's text size replaces the data size and its leading", () => {
    const { container } = render(
      <AnsiView chrome="pane" text="x" className="text-ui" />,
    );
    const root = container.firstElementChild as HTMLElement;
    for (const property of ["font-size", "line-height"])
      expect(partCascaded(root, property), property).toBe(
        drawn("ansi-view", "text-ui", property),
      );
    // The size's own line is what the class gives, no other: the look leaves nothing it reads.
    expect(partCascaded(root, "--tw-leading")).toBeUndefined();
  });

  it("search box is a field's well and rings while its input has focus", () => {
    const { container } = render(
      <AnsiView chrome="file" filename="a.log" text="x" />,
    );
    const box = container.querySelector(
      "[data-slot=ansi-search]",
    ) as HTMLElement;
    // `data-focus-visible` stands in for the keyboard's focus here.
    const boxWithFocusOn = (role: string, name: string) => {
      const inside = within(box).getByRole(role, { name });
      inside.setAttribute("data-focus-visible", "");
      const read = ["outline-width", "background-color"].map((property) =>
        partCascaded(box, property),
      );
      inside.removeAttribute("data-focus-visible");
      return read;
    };
    expect(boxWithFocusOn("searchbox", "Search log")).toEqual([
      drawn("ansi-search", "focus-ring", "outline-width"),
      "var(--orz-field-typing)",
    ]);
    // Not focus-within: a toggle inside rings itself.
    expect(boxWithFocusOn("button", "Match case")).toEqual([
      undefined,
      "var(--orz-color-field)",
    ]);
  });

  it("file without downloadUrl has no Download link", () => {
    render(<AnsiView chrome="file" filename="a.ansi" text="x" />);
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("Download link names the file", () => {
    render(
      <AnsiView
        chrome="file"
        filename="a.ansi"
        downloadUrl="https://example.com/a.ansi"
        text="x"
      />,
    );
    const link = screen.getByRole("link", { name: "Download" });
    expect(link.getAttribute("download")).toBe("a.ansi");
  });

  it("empty pane text draws one empty row and copies an empty string", () => {
    const { container } = render(
      <AnsiView chrome="pane" text="" toolbar={inBar} />,
    );
    expect(rows(container)).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenCalledWith("");
  });

  it("a link with its own underline keeps its style; without one is dotted", () => {
    const { container } = render(
      <AnsiView
        chrome="pane"
        text={
          "\x1b]8;;https://example.com/a\x07a\x1b]8;;\x07 \x1b[4:5m\x1b]8;;https://example.com/b\x07b\x1b]8;;\x07"
        }
      />,
    );
    const [a, b] = [...container.querySelectorAll("a")];
    expect(a.getAttribute("style")).toContain("dotted");
    expect(b.getAttribute("style")).toContain("dashed");
  });

  it("CRLF lines carry no carriage return", () => {
    const { container } = render(
      <AnsiView chrome="file" text={"a\r\nb\r\n"} />,
    );
    expect(rows(container).map((r) => r.textContent)).toEqual(["a", "b", ""]);
  });
});

describe("AnsiView React", () => {
  it("a large text finishes parsing under StrictMode", async () => {
    const text = "ok\n".repeat(400_000);
    render(
      <StrictMode>
        <AnsiView chrome="file" text={text} />
      </StrictMode>,
    );
    await waitFor(
      () => expect(screen.getByText("400,001 lines")).toBeTruthy(),
      { timeout: 15_000 },
    );
  }, 20_000);

  it("a new small text replaces the rows", () => {
    const { container, rerender } = render(
      <AnsiView chrome="pane" text={"a\nb"} />,
    );
    rerender(<AnsiView chrome="pane" text={"c\nd"} />);
    expect(rows(container).map((r) => r.textContent)).toEqual(["c", "d"]);
  });

  it("virtual rows render in file chrome with gutter numbers", () => {
    const big = Array.from({ length: 10_000 }, (_, i) => `L${i}`).join("\n");
    const { container } = render(<AnsiView chrome="file" text={big} />);
    const scroller = screen.getByRole("region");
    scroller.scrollTop = 5000 * 20;
    fireEvent.scroll(scroller);
    const nums = [...container.querySelectorAll("[data-gutter]")].map((g) =>
      g.getAttribute("data-n"),
    );
    expect(nums).toContain("5001");
  });

  it("the metrics probe follows the scroll container when chrome changes", () => {
    metricsMode.real = true;
    const { rerender } = render(<AnsiView chrome="pane" text="x" />);
    const probeIn = (el: Element) =>
      [...el.children].some((c) => c.textContent === "MMMMMMMMMM");
    expect(probeIn(screen.getByRole("region"))).toBe(true);
    rerender(<AnsiView chrome="file" text="x" />);
    // The section is remounted under a new parent; the probe and the
    // ResizeObserver must move with it, or every metric stays stale.
    expect(probeIn(screen.getByRole("region"))).toBe(true);
  });
});

describe("AnsiView in another window (UI-466)", () => {
  afterEach(closeWindows);

  it("copies the selection made there", () => {
    const other = openWindow();
    renderThere(
      other,
      <AnsiView chrome="pane" text={"\x1b[32mfirst\x1b[0m\nmiddle\nlast"} />,
    );
    const all = [...other.querySelectorAll<HTMLElement>("[data-line]")];
    const range = other.createRange();
    range.setStart(textNode(all[0]), 2);
    range.setEnd(textNode(all[2]), 3);
    const selection = other.getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
    const setData = vi.fn();
    fireEvent.copy(other.querySelector("section") as HTMLElement, {
      clipboardData: { setData },
    });
    expect(setData).toHaveBeenCalledWith("text/plain", "rst\nmiddle\nlas");
  });
});
