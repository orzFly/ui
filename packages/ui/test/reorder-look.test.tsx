import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { List, ListItem } from "../src/components/list.tsx";
import {
  Reorder,
  ReorderButtons,
  ReorderGroup,
  ReorderHandle,
  ReorderItem,
} from "../src/components/reorder.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "../src/components/table.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

// What the reorder look draws, read from its CSS (part-css.ts) and held to the classes it was
// written in: the grip in each state, the pair of move buttons, a group holding a lifted row or
// sliding, a row lifted or sliding over a list's or a table's row, and the status a screen reader
// hears. The engine sets the drag's states only while a row is dragged or slides, so each case
// writes them as the row is drawn.

const slot = (container: Element, name: string) => {
  const el = container.querySelector(`[data-slot="${name}"]`);
  if (el === null) throw new Error(`no ${name}`);
  return el;
};

/** Two rows, the second of which never moves, each with a grip; the rows' own props `row` gives. */
function rows(row: Record<string, string> = {}) {
  return render(
    <Reorder items={["a", "b"]} onMove={() => {}} canMove={(id) => id === "a"}>
      {["a", "b"].map((id) => (
        <ReorderItem key={id} id={id} name={id} data-testid={id} {...row}>
          <ReorderHandle />
          <ReorderButtons />
        </ReorderItem>
      ))}
    </Reorder>,
  ).container;
}

const handleOf = (id: string) =>
  screen
    .getByTestId(id)
    .querySelector('[data-slot="reorder-handle"]') as Element;

describe("a row's grip", () => {
  it("is muted, comes up under the pointer and shows a hand ready to grab", () => {
    rows();
    const grip = handleOf("a");
    expect(readPart(grip, "reorder-handle")).toEqual({});
    expect(partCascaded(grip, "color")).toBe(
      drawn("reorder-handle", "text-muted-foreground", "color"),
    );
    expect(partCascaded(grip, "color", { hover: true })).toBe(
      drawn("reorder-handle", "text-foreground", "color"),
    );
    expect(partCascaded(grip, "cursor")).toBe("grab");
    expect(partCascaded(grip, "opacity")).toBeUndefined();
  });

  it("once it moves nothing, shows an arrow, fades to half and stays muted under the pointer", () => {
    rows();
    const grip = handleOf("b");
    expect(grip.hasAttribute("data-disabled")).toBe(true);
    expect(partCascaded(grip, "cursor")).toBe("default");
    expect(partCascaded(grip, "opacity")).toBe(
      drawn("reorder-handle", "opacity-50", "opacity"),
    );
    expect(partCascaded(grip, "color", { hover: true })).toBe(
      drawn("reorder-handle", "text-muted-foreground", "color"),
    );
  });

  it("grabs while its row is lifted, unless it moves nothing", () => {
    rows({ "data-lifted": "" });
    const grip = handleOf("a");
    expect(partCascaded(grip, "cursor")).toBe("grabbing");
    expect(partCascaded(grip, "color")).toBe(
      drawn("reorder-handle", "text-foreground", "color"),
    );
    expect(partCascaded(handleOf("b"), "cursor")).toBe("default");
  });

  it("is a column as tall as its row, its icon 14px", () => {
    rows();
    const grip = handleOf("a");
    expect(partCascaded(grip, "display")).toBe("flex");
    expect(partCascaded(grip, "align-self")).toBe("stretch");
    expect(partCascaded(grip, "flex-shrink")).toBe("0");
    // What a finger's drag needs stays with the look off (UI-733).
    for (const property of ["touch-action", "user-select"])
      expect(partDeclaration(grip, property), property).toMatchObject({
        value: "none",
        layer: "orz.base",
      });
    const icon = grip.querySelector("svg") as Element;
    for (const side of ["width", "height"])
      expect(partCascaded(icon, side), side).toBe(
        drawn("reorder-handle", "[&_svg]:size-3.5", side, { inside: "svg" }),
      );
  });
});

describe("a row's move buttons", () => {
  it("stand side by side, 2px apart, and never shrink", () => {
    const pair = slot(rows(), "reorder-buttons");
    expect(readPart(pair, "reorder-buttons")).toEqual({});
    expect(partCascaded(pair, "display")).toBe("flex");
    expect(partCascaded(pair, "flex-shrink")).toBe("0");
    expect(partCascaded(pair, "gap")).toBe(
      drawn("reorder-buttons", "gap-0.5", "gap"),
    );
  });
});

describe("a group of rows", () => {
  function group(state: Record<string, string>) {
    return slot(
      render(
        <Reorder groups={[{ id: "g", items: ["a"] }]} onMove={() => {}}>
          <ReorderGroup id="g" name="Group" {...state}>
            <ReorderItem id="a" name="a">
              <ReorderHandle />
            </ReorderItem>
          </ReorderGroup>
        </Reorder>,
      ).container,
      "reorder-group",
    );
  }

  it("draws nothing of its own at rest", () => {
    const at = group({});
    expect(readPart(at, "reorder-group")).toEqual({});
    for (const property of [
      "position",
      "z-index",
      "transition-property",
      "background-color",
      "padding-top",
    ])
      expect(partCascaded(at, property), property).toBeUndefined();
  });

  it("stacks over the groups round it while it holds the lifted row", () => {
    const at = group({ "data-has-lifted": "" });
    expect(partCascaded(at, "position")).toBe("relative");
    expect(partCascaded(at, "z-index")).toBe("10");
  });

  it("slides as one while a row crosses it", () => {
    const at = group({ "data-shifting": "" });
    for (const [property, cls] of [
      ["transition-property", "transition-transform"],
      ["transition-duration", "duration-150"],
      ["transition-timing-function", "ease-out"],
    ] as const)
      expect(partCascaded(at, property), property).toBe(
        drawn("reorder-group", cls, property),
      );
  });
});

describe("a row", () => {
  const surface = (row: Element) => {
    for (const hover of [false, true])
      expect(
        partCascaded(row, "background-color", { hover }),
        `background-color ${hover}`,
      ).toBe(drawn("reorder-item", "bg-popover", "background-color"));
    expect(partCascaded(row, "color")).toBe(
      drawn("reorder-item", "text-popover-foreground", "color"),
    );
    expect(partCascaded(row, "--tw-shadow")).toBe(
      drawn("reorder-item", "shadow-overlay", "--tw-shadow"),
    );
    expect(partDeclaration(row, "box-shadow")?.layer).toBe("orz.context");
  };
  const slides = (row: Element) => {
    for (const [property, cls] of [
      ["transition-property", "transition-transform"],
      ["transition-duration", "duration-150"],
      ["transition-timing-function", "ease-out"],
    ] as const)
      expect(partCascaded(row, property), property).toBe(
        drawn("reorder-item", cls, property),
      );
  };

  it("lifted and sliding, draws over a list row's look", () => {
    const { container } = render(
      <List variant="listbox">
        <Reorder items={["a", "b", "c"]} onMove={() => {}} asChild>
          <ul>
            <ListItem asChild current>
              <ReorderItem id="a" name="a" asChild>
                <li data-lifted="">a</li>
              </ReorderItem>
            </ListItem>
            <ListItem asChild>
              <ReorderItem id="b" name="b" asChild>
                <li data-shifting="">b</li>
              </ReorderItem>
            </ListItem>
            <ListItem asChild current>
              <ReorderItem id="c" name="c" asChild>
                <li>c</li>
              </ReorderItem>
            </ListItem>
          </ul>
        </Reorder>
      </List>,
    );
    const [lifted, shifting, current] = container.querySelectorAll(
      "li",
    ) as unknown as Element[];
    for (const row of [lifted, shifting, current] as Element[]) {
      expect(readPart(row, "reorder-item")).toEqual({});
      expect(readPart(row, "list-item")?.variant).toBe("listbox");
    }
    // The open row's fill, and the pointer's tint, give way to the lifted surface.
    surface(lifted as Element);
    slides(shifting as Element);
    // Stacked over the open row's own stacking, which weighs a class less whichever file loads
    // first (list.base.css).
    const lift = partDeclaration(lifted as Element, "z-index");
    const open = partDeclaration(current as Element, "z-index");
    expect(lift?.value).toBe("10");
    expect(open?.value).toBe("1");
    expect(lift?.layer).toBe(open?.layer);
    expect(lift?.weight).toEqual([0, 2, 0]);
    expect(open?.weight).toEqual([0, 1, 0]);
    expect(partCascaded(lifted as Element, "position")).toBe("relative");
  });

  it("lifted and sliding, draws over a table row's look, its hover and current fills and its transition", () => {
    const { container } = render(
      <Table>
        <Reorder items={["a", "b", "c"]} onMove={() => {}} asChild>
          <TableBody>
            <ReorderItem id="a" name="a" asChild>
              <TableRow aria-current="true" data-lifted="">
                <TableCell>a</TableCell>
              </TableRow>
            </ReorderItem>
            <ReorderItem id="b" name="b" asChild>
              <TableRow data-shifting="">
                <TableCell>b</TableCell>
              </TableRow>
            </ReorderItem>
            <ReorderItem id="c" name="c" asChild>
              <TableRow aria-current="true">
                <TableCell>c</TableCell>
              </TableRow>
            </ReorderItem>
          </TableBody>
        </Reorder>
      </Table>,
    );
    const [lifted, shifting, current] = container.querySelectorAll(
      "tr",
    ) as unknown as Element[];
    for (const row of [lifted, shifting, current] as Element[]) {
      expect(readPart(row, "reorder-item")).toEqual({});
      expect(readPart(row, "table-row")).toEqual({});
    }
    surface(lifted as Element);
    // The cells paint the row, and take its ground and corners at once, with no ease.
    const cell = (lifted as Element).querySelector("td") as Element;
    expect(partCascaded(cell, "background-color")).toBe("var(--orz-table-row)");
    expect(partCascaded(cell, "transition-property")).toBe("none");
    for (const hover of [false, true])
      for (const [property, value] of [
        ["--orz-table-row", "var(--orz-popover)"],
        ["--orz-radius-row-top", "var(--orz-radius-control)"],
        ["--orz-radius-row-end", "var(--orz-radius-control)"],
      ] as const)
        expect(
          partCascaded(lifted as Element, property, { hover }),
          `${property} ${hover}`,
        ).toBe(value);
    // Over the row's own colour transition.
    slides(shifting as Element);
    // Stacked over a current row's own stacking (table.base.css), which weighs a class less.
    const lift = partDeclaration(lifted as Element, "z-index");
    const open = partDeclaration(current as Element, "z-index");
    expect(lift?.value).toBe("10");
    expect(open?.value).toBe("1");
    expect(lift?.layer).toBe(open?.layer);
    expect(lift?.weight).toEqual([0, 2, 0]);
    expect(open?.weight).toEqual([0, 1, 0]);
  });

  it("draws nothing of its own at rest", () => {
    const at = slot(rows(), "reorder-item");
    for (const property of [
      "position",
      "z-index",
      "background-color",
      "box-shadow",
      "transition-property",
    ])
      expect(partCascaded(at, property), property).toBeUndefined();
  });
});

describe("the move's status", () => {
  it("is read out and drawn nowhere, outside any utility", () => {
    rows();
    const region = document.querySelector('[data-slot="reorder-status"]');
    if (region === null) throw new Error("no status");
    expect(region.getAttribute("role")).toBe("status");
    expect(readPart(region, "reorder-status")).toEqual({});
    expect(region.classList.contains("sr-only")).toBe(false);
    for (const property of [
      "position",
      "width",
      "height",
      "margin-top",
      "overflow",
      "clip-path",
      "white-space",
    ])
      expect(partCascaded(region, property), property).toBe(
        drawn("reorder-status", "sr-only", property),
      );
  });
});
