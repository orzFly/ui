import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "../src/components/checkbox.tsx";
import type { Beside } from "../src/components/list.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../src/components/table.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partPx } from "./part-css.ts";
import { drawnAs } from "./row-look.ts";
import { tokenPx } from "./touch-lengths.ts";

// What a table draws to fill its pane, read from its CSS (part-css.ts) and held to the classes
// it was written in.

const TOUCH = { touch: true } as const;
const FILL = ["table-container", "table-scroller", "table"];

function parts(fill: boolean | "inset", { box = false } = {}) {
  const { container } = render(
    <Table fill={fill}>
      <TableHeader>
        <TableRow>
          {box && (
            <TableHead>
              <Checkbox aria-label="Select all" />
            </TableHead>
          )}
          <TableHead>Name</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          {box && <TableCell />}
          <TableCell>Ready</TableCell>
        </TableRow>
      </TableBody>
    </Table>,
  );
  const slot = (name: string) => {
    const el = container.querySelector(`[data-slot="${name}"]`);
    if (el === null) throw new Error(`no ${name}`);
    return el;
  };
  return { slot };
}

describe("a table whose open row points at what it opened", () => {
  const table = (beside: Beside, fill: boolean | "inset" = false) => {
    const { container } = render(
      <Table beside={beside} fill={fill}>
        <TableBody>
          <TableRow aria-current="true">
            <TableCell>Ready</TableCell>
            <TableCell>1.0.0</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const box = container.firstElementChild as Element;
    const [first, last] = container.querySelectorAll("td");
    const row = container.querySelector("tr") as Element;
    return { box, row, first: first as Element, last: last as Element };
  };
  const POINT = { pseudo: "::after" } as const;
  /** The row's ground, which its first cell draws under every cell and the notch is cut out of. */
  const GROUND = { pseudo: "::before" } as const;

  it("does where it is told to, from the breakpoint it names, with a notch in its first cell", () => {
    const widths = ["sm", "md", "lg", "xl"] as const;
    for (const [i, from] of widths.entries()) {
      const { box, row, first, last } = table(from);
      expect(readPart(box, "table-container")).toEqual({ beside: from });
      for (const width of [undefined, ...widths]) {
        const on = width !== undefined && widths.indexOf(width) >= i;
        expect(partCascaded(box, "--orz-table-beside", { width })).toBe(
          on ? "1" : "0",
        );
        for (const [el, pseudo] of [
          [row, POINT],
          [first, GROUND],
        ] as const)
          expect(
            partCascaded(el, "clip-path", { ...pseudo, width }) !== undefined,
            `${from} at ${width} ${pseudo.pseudo}`,
          ).toBe(on);
        expect(partCascaded(last, "content", { ...GROUND, width })).toBe(
          undefined,
        );
        // The first cell's words stand clear of the notch, in every row and whether one is open.
        expect(partCascaded(first, "padding-left", { width })).toBe(
          on ? ".75rem" : partCascaded(last, "padding-left", { width }),
        );
      }
    }
    expect(readPart(table(true).box, "table-container")).toEqual({
      beside: "always",
    });
    expect(readPart(table(false).box, "table-container")).toEqual({});
  });

  it("keeps room for the point past the groove, inside the scroller that would cut it off", () => {
    const { box } = table(true);
    const scroller = box.firstElementChild as Element;
    expect(partCascaded(scroller, "padding-right")).toBe(
      "var(--orz-table-room)",
    );
    // The floor stops where the groove does.
    expect(partCascaded(scroller, "background-clip")).toBe("content-box");
    expect(partCascaded(scroller, "background")).toBeUndefined();
    expect(partCascaded(box, "inset-inline", { pseudo: "::after" })).toMatch(
      /var\(--orz-table-room\) \+\s+var\(--orz-table-scrollbar\)/,
    );
  });

  it("ends the floor short of a scrollbar that takes room too, which `content-box` counts as content", () => {
    const outer = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockReturnValue(210);
    const inner = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(200);
    try {
      const { box } = table("md", true);
      expect(box.getAttribute("style")).toContain("--orz-table-scrollbar");
      const scroller = box.firstElementChild as Element;
      expect(partCascaded(scroller, "background", { width: "md" })).toMatch(
        /border-box.*calc\(100% - var\(--orz-table-room\) - var\(--orz-table-scrollbar\)\)\s*100%/s,
      );
      // Below the breakpoint nothing points, and the floor is the whole scroller's.
      expect(partCascaded(scroller, "background")).toBeUndefined();
    } finally {
      outer.mockRestore();
      inner.mockRestore();
    }
  });

  it("leaves the point 10px and its shade 2px past the row's end, and as far from a pane as at its start", () => {
    const { box } = table(true, true);
    expect(partCascaded(box, "--orz-table-room")).toMatch(
      /^calc\(\(12px - var\(--orz-spacing-lip\)\)\s*\*\s*var\(--orz-table-beside\)\)$/,
    );
    expect(partCascaded(box, "--orz-table-start")).toMatch(/^calc\(\.875rem/);
    expect(partCascaded(box, "--orz-table-end")).toMatch(
      /^calc\(\.875rem\s*\*\s*var\(--orz-table-beside\)\s*-\s*var\(--orz-table-room\)\)$/,
    );
  });

  it("draws one shape: the block its cells fill, the point and the notch in one line", () => {
    const { row, first, last } = table(true);
    expect(partCascaded(row, "filter")).toContain("drop-shadow");
    expect(partCascaded(row, "box-shadow", POINT)).toBe("none");
    expect(partCascaded(row, "background-color", POINT)).toBe(
      "var(--orz-table-row)",
    );
    expect(partCascaded(row, "inset-inline", POINT)).toBe("12px -10px");
    expect(partCascaded(first, "background-color", GROUND)).toBe(
      "var(--orz-table-row)",
    );
    // The cell keeps its fill, held to its words, so it does not fade in from the floor as it closes.
    expect(partCascaded(first, "background-clip")).toBe("text");
    expect(partCascaded(first, "background-color")).toBe(
      "var(--orz-table-row)",
    );
    expect(partCascaded(last, "background-clip")).toBeUndefined();
    const straight = "max(0px, 50% - 10px)";
    expect(partCascaded(row, "--orz-table-straight")).toBe(straight);
    expect(partCascaded(last, "border-top-right-radius")).toBe(
      "var(--orz-radius-row-top) min(var(--orz-radius-row-top), var(--orz-table-straight))",
    );
  });

  it("covers the point of a row under its heads, from wall to wall and over the room beyond", () => {
    const { container } = render(
      <Table fill beside>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>State</TableHead>
            <TableHead>When</TableHead>
          </TableRow>
        </TableHeader>
      </Table>,
    );
    const [first, middle, last] = [
      ...container.querySelectorAll("th"),
    ] as HTMLElement[];
    const lap = (el: HTMLElement | undefined, end: string) =>
      partCascaded(el as Element, `--orz-table-lap-${end}`)?.replace(
        /\s+/g,
        " ",
      );
    const wall = "var(--orz-spacing-lip)";
    const floor = "var(--orz-table-floor)";
    expect(lap(first, "start")).toBe(`calc(-1 * ${wall}) 0 0 ${floor}`);
    expect(lap(first, "end")).toBeUndefined();
    expect(lap(last, "end")).toBe(
      `${wall} 0 0 ${floor}, 12px 0 0 var(--orz-background)`,
    );
    expect(partCascaded(middle as Element, "box-shadow")).toBeUndefined();
    for (const el of [first, last])
      expect(partCascaded(el as Element, "box-shadow")).toContain(
        "var(--orz-table-lap-",
      );
  });

  it("makes a hole of the box in its first cell, and leaves a box that is a value as it is", () => {
    const { container } = render(
      <Table beside>
        <TableBody>
          {["true", undefined].map((current) => (
            <TableRow key={String(current)} aria-current={current as "true"}>
              <TableCell>
                <Checkbox aria-label="Pick" />
              </TableCell>
              <TableCell>
                <Checkbox aria-label="Value" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>,
    );
    const boxes = [...container.querySelectorAll("[role=checkbox]")];
    expect(boxes.map((el) => partCascaded(el, "rotate", GROUND))).toEqual([
      "45deg",
      undefined,
      undefined,
      undefined,
    ]);
    expect(
      drawnAs(
        container.querySelector("[role=checkbox]") as Element,
        "background-color",
        GROUND,
      ),
    ).toBe("var(--orz-color-floor, var(--orz-color-groove))");
    const row = container.querySelector("tr") as Element;
    const start = () => partCascaded(row, "inset-inline-start", POINT);
    expect(start()).toBe("0");
    boxes[0]?.setAttribute("data-undrawn", "");
    expect(start()).toBeUndefined();
    boxes[0]?.removeAttribute("data-undrawn");
    boxes[0]?.remove();
    expect(start()).toBeUndefined();
  });
});

describe("a table that fills its pane", () => {
  it("takes the pane's height and scrolls inside it", () => {
    const { slot } = parts(true);
    const container = slot("table-container");
    expect(readPart(container, "table-container")).toEqual({});
    for (const [property, cls] of [
      ["display", "flex"],
      ["flex-direction", "flex-col"],
      ["height", "h-full"],
      ["min-height", "min-h-0"],
      ["flex-grow", "flex-1"],
      ["flex-basis", "flex-1"],
    ] as const)
      expect(partCascaded(container, property), property).toBe(
        drawn("table-container", cls, property),
      );
    const scroller = slot("table-scroller");
    expect(readPart(scroller, "table-scroller")).toEqual({});
    for (const [property, cls] of [
      ["min-height", "min-h-0"],
      ["flex-grow", "flex-1"],
      ["overflow-y", "overflow-y-auto"],
    ] as const)
      expect(partCascaded(scroller, property), property).toBe(
        drawn("table-scroller", cls, property),
      );
  });

  it("keeps its header at the top, clear of what scrolls under it", () => {
    const { slot } = parts(true);
    for (const name of FILL)
      expect(slot(name).hasAttribute("data-fill"), name).toBe(true);
    const header = slot("table-header");
    expect(partCascaded(header, "position")).toBe("sticky");
    expect(partCascaded(header, "top")).toBe(
      drawn("table-header", "top-0", "top"),
    );
    // Over the current row's ring (table.base.css, z-index 1).
    expect(Number(partCascaded(header, "z-index"))).toBeGreaterThan(1);
    // The rows run under its heads, which are the groove's floor, not bare words on it.
    expect(partCascaded(slot("table-head"), "background-color")).toBe(
      "var(--orz-table-floor)",
    );
    // Under the groove's lip as well, whose shade lies over all of them and takes no pointer.
    const shade = { pseudo: "::after" } as const;
    const container = slot("table-container");
    expect(partCascaded(container, "box-shadow", shade)).toContain(
      "var(--orz-shadow-groove)",
    );
    expect(partCascaded(container, "pointer-events", shade)).toBe("none");
    expect(Number(partCascaded(container, "z-index", shade))).toBeGreaterThan(
      Number(partCascaded(header, "z-index")),
    );
    // From one edge of the pane to the other, square: each of these times nothing.
    expect(partCascaded(container, "border-radius")).toBe(
      "var(--orz-table-corner)",
    );
    expect(partCascaded(container, "padding-top")).toBe("var(--orz-table-in)");
    expect(partCascaded(container, "--orz-table-beside")).toBe("0");
    for (const name of ["--orz-table-corner", "--orz-table-in"])
      expect(partCascaded(container, name), name).toMatch(
        /\*\s*var\(--orz-table-beside\)\s*\)$/,
      );
    // The head's own height, the table look's token.
    const scroller = slot("table-scroller");
    expect(partCascaded(scroller, "scroll-padding-top")).toBe(
      "var(--orz-spacing-row-head)",
    );
    expect(partCascaded(slot("table-head"), "height")).toBe(
      partCascaded(scroller, "scroll-padding-top"),
    );
  });

  it("keeps clear of a head a box makes the touch spacing tall on touch, and of one of text at the head's own height", () => {
    const text = parts(true);
    for (const [name, property] of [
      ["table-scroller", "scroll-padding-top"],
      ["table-head", "height"],
    ] as const)
      expect(partCascaded(text.slot(name), property, TOUCH), name).toBe(
        "var(--orz-spacing-row-head)",
      );
    const { slot } = parts(true, { box: true });
    const scroller = slot("table-scroller");
    expect(partCascaded(scroller, "scroll-padding-top")).toBe(
      "var(--orz-spacing-row-head)",
    );
    const touch = tokenPx("spacing-touch")[0];
    expect(partPx(scroller, "scroll-padding-top", TOUCH)).toBe(touch);
    expect(partPx(slot("table-head"), "height", TOUCH)).toBe(touch);
  });

  it("keeps the corners of one that does not fill where it has room on every side", () => {
    const inset = parts("inset");
    const plain = parts(false);
    const container = inset.slot("table-container");
    expect(readPart(container, "table-container")).toEqual({ fill: "inset" });
    for (const name of [
      "--orz-table-corner",
      "--orz-table-in",
      "--orz-table-start",
      "--orz-table-end",
    ])
      expect(partCascaded(container, name), name).toBe(
        partCascaded(plain.slot("table-container"), name),
      );
    // It fills as any other does, under a header that stays.
    for (const name of FILL)
      expect(inset.slot(name).getAttribute("data-fill"), name).toBe("true");
    expect(partCascaded(container, "flex-grow")).toBe("1");
    const scroller = inset.slot("table-scroller");
    expect(partCascaded(scroller, "overflow-y")).toBe("auto");
    expect(partCascaded(inset.slot("table-header"), "position")).toBe("sticky");
    // The corners cut its scrollbars too, which no other table's need.
    expect(partCascaded(scroller, "clip-path")).toContain(
      "var(--orz-table-corner)",
    );
    for (const other of [parts(true), plain])
      expect(
        partCascaded(other.slot("table-scroller"), "clip-path"),
      ).toBeUndefined();
  });

  it("stands no further in from its room when its open row points", () => {
    const { container } = render(
      <Table fill="inset" beside="md">
        <TableBody />
      </Table>,
    );
    const box = container.firstElementChild as Element;
    expect(readPart(box, "table-container")).toEqual({
      fill: "inset",
      beside: "md",
    });
    for (const name of ["--orz-table-in", "--orz-table-start"])
      expect(partCascaded(box, name, { width: "md" }), name).toBe("0px");
  });

  it("is a table of its rows' height without fill", () => {
    const { slot } = parts(false);
    for (const name of FILL)
      expect(slot(name).hasAttribute("data-fill"), name).toBe(false);
    const container = slot("table-container");
    for (const property of ["display", "flex-grow", "height", "min-height"])
      expect(partCascaded(container, property), property).toBeUndefined();
    const scroller = slot("table-scroller");
    for (const property of ["overflow-y", "flex-grow", "scroll-padding-top"])
      expect(partCascaded(scroller, property), property).toBeUndefined();
    expect(partCascaded(slot("table-header"), "position")).toBeUndefined();
    expect(
      partCascaded(slot("table-head"), "background-color"),
    ).toBeUndefined();
    // A groove with corners, the rows' and the lip round them.
    expect(partCascaded(container, "border-radius")).toBe(
      "var(--orz-table-corner)",
    );
    expect(partCascaded(container, "--orz-table-corner")).toContain(
      "var(--orz-spacing-lip)",
    );
    for (const touch of [false, true])
      expect(
        partCascaded(scroller, "scroll-padding-top", { touch }),
      ).toBeUndefined();
  });

  it("runs its box's width and scrolls across, positioned to clip what a cell lays out of the flow, filling or not", () => {
    for (const fill of [false, true]) {
      const { slot } = parts(fill);
      expect(partCascaded(slot("table-container"), "width"), `${fill}`).toBe(
        drawn("table-container", "w-full", "width"),
      );
      expect(partCascaded(slot("table"), "width"), `${fill}`).toBe(
        drawn("table", "w-full", "width"),
      );
      const scroller = slot("table-scroller");
      expect(partCascaded(scroller, "position"), `${fill}`).toBe("relative");
      expect(partCascaded(scroller, "overflow-x"), `${fill}`).toBe(
        drawn("table-scroller", "overflow-x-auto", "overflow-x"),
      );
    }
  });
});
