// What JsonView's look draws in each state of a row, read from its CSS (part-css.ts): what a
// story's screenshots and computed styles miss, a pointer on a row's ⋯ above all.
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  compiledFile,
  type PartQuery,
  partCascaded,
  partDeclaration,
} from "../../ui/test/part-css.ts";
import { JsonView, type JsonViewProps } from "../src/json-view.tsx";
import { type cls, readPart, sel } from "../src/names.ts";
import { WarningStrip } from "../src/warning-strip.tsx";

beforeEach(() => {
  // happy-dom lays nothing out: give the tree a viewport and each row a height.
  const heightOf = (el: Element) =>
    el.getAttribute("role") === "tree" ? 600 : 22;
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      return new DOMRect(0, 0, 800, heightOf(this));
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return heightOf(this);
    },
  );
  return () => vi.restoreAllMocks();
});

type Part = Parameters<typeof cls>[0];

/** The fill of what is picked, opaque: a selection's covers what is under it. */
const CHOSEN = "var(--orz-color-chosen)";
/** What a row stands on: its view's ground, or a card's hover under the pointer. */
const ROW = "var(--orz-json-lit)";

const value = {
  text: "short",
  count: 3,
  on: true,
  none: null,
  closed: { a: 1 },
  list: [1, 2],
};

function view(props: Partial<JsonViewProps> = {}) {
  const given = { value, defaultExpandDepth: 1, ...props } as JsonViewProps;
  render(<JsonView {...given} />);
  const tree = screen.getByRole("tree");
  const row = (path: string) =>
    tree.querySelector(`[data-path='${path}']`) as Element;
  return {
    tree,
    row,
    in: (path: string, part: Part) => row(path).querySelector(sel(part)),
    menu: (path: string) =>
      row(path).querySelector(sel("orz-json-row-menu")) as Element,
  };
}

const read = (el: Element | null, property: string, query?: PartQuery) => {
  if (el === null) throw new Error("no such part");
  return partCascaded(el, property, query);
};

/** The pointer on `row` alone, as a page has it; `hover` in a query puts it on the ⋯ as well. */
function underThePointer<T>(row: Element, read: () => T): T {
  row.setAttribute("data-hover", "");
  try {
    return read();
  } finally {
    row.removeAttribute("data-hover");
  }
}

describe("a row's ⋯", () => {
  it("shows under the pointer, on the row's own ground, and is a block with the pointer on it", () => {
    const { row, menu } = view();
    const more = menu("$.count");
    expect(read(more, "visibility")).toBe("hidden");
    expect(read(more, "background-color")).toBe(ROW);
    expect(read(more, "--orz-json-lit")).toBeUndefined();
    expect(read(row("$.count"), "--orz-json-lit")).toBe(
      "var(--orz-background)",
    );
    underThePointer(row("$.count"), () => {
      expect(read(row("$.count"), "--orz-json-lit")).toBe(
        "var(--orz-color-card-hover)",
      );
      expect(read(row("$.count"), "background-color")).toBe(ROW);
      expect(read(more, "visibility")).toBe("visible");
      expect(read(more, "background-color")).toBe(ROW);
      expect(read(more, "color")).toBe("var(--orz-muted-foreground)");
    });
    // `hover` holds for the ⋯ and everything round it, and `active` the same.
    for (const [query, ground, shadow] of [
      [{ hover: true }, "var(--orz-card)", "var(--orz-shadow-raised)"],
      [
        { hover: true, active: true },
        "var(--orz-color-groove)",
        "var(--orz-shadow-pressed)",
      ],
    ] as const) {
      expect(read(more, "background-color", query)).toBe(ground);
      expect(read(more, "--tw-shadow", query)).toBe(shadow);
      expect(read(more, "color", query)).toBe("var(--orz-foreground)");
    }
  });

  it("stays while its menu is open, held as a key is", () => {
    const { menu } = view();
    const more = menu("$.count");
    more.setAttribute("aria-expanded", "true");
    expect(read(more, "visibility")).toBe("visible");
    expect(read(more, "background-color")).toBe("var(--orz-color-groove)");
    expect(read(more, "--tw-shadow")).toBe("var(--orz-shadow-pressed)");
    expect(read(more, "color")).toBe("var(--orz-foreground)");
  });

  it("shows on the row whose key is selected, and on every row for touch", () => {
    const { menu } = view({
      defaultSelection: { type: "key", path: "$.count" },
    });
    expect(read(menu("$.count"), "visibility")).toBe("visible");
    expect(read(menu("$.text"), "visibility")).toBe("hidden");
    expect(read(menu("$.text"), "visibility", { touch: true })).toBe("visible");
  });

  it("is always there for a selection, on its ground, and held to the corner of the part in view", () => {
    view({ defaultSelection: { type: "value", path: "$.count" } });
    const more = document.querySelector(
      `${sel("orz-json-selection-menu")} > ${sel("orz-json-row-menu")}`,
    );
    expect(read(more, "visibility")).toBeUndefined();
    expect(read(more, "background-color")).toBe(CHOSEN);
    expect(read(more, "background-color", { hover: true })).toBe(
      "var(--orz-card)",
    );
    expect(read(more, "position")).toBe("sticky");
    expect(read(more, "bottom")).toBe("var(--orz-json-hit)");
    expect(read(more, "pointer-events")).toBe("auto");
  });
});

describe("a selection", () => {
  const before = { pseudo: "::before" } as const;
  const after = { pseudo: "::after" } as const;

  it("draws a block from the members' indent, on over the ⋯'s room", () => {
    const { row, in: at } = view({
      defaultSelection: { type: "members", anchor: "$.text", focus: "$.count" },
    });
    expect(row("$.text").getAttribute("data-selected")).toBe("block");
    const piece = at("$.text", "orz-json-view-content");
    expect(read(piece, "background-color", before)).toBe(CHOSEN);
    expect(read(piece, "inset-inline-start", before)).toBe(
      "calc(var(--orz-json-sel-left, 0px) - 2px)",
    );
    expect(read(piece, "inset-inline-end", before)).toBe(
      "calc(-1 * var(--orz-json-slot, 1.625rem))",
    );
    // One the selection goes on below reaches into the next, with no corner between the two.
    expect(read(piece, "bottom", before)).toBe("-1px");
    expect(read(piece, "border-bottom-left-radius", before)).toBe("0");
    const last = at("$.count", "orz-json-view-content");
    expect(read(last, "bottom", before)).toBeUndefined();
    expect(read(last, "inset-block", before)).toBe("0");
    expect(read(last, "border-top-left-radius", before)).toBe("0");
    expect(read(last, "border-bottom-left-radius", before)).toBe(
      "min(var(--orz-radius-chip), 4px)",
    );
    // Nothing else on the row draws a piece, and the pointer adds no wash.
    expect(
      read(at("$.text", "orz-json-view-value-box"), "content", before),
    ).toBe(undefined);
    expect(read(row("$.text"), "background-color", { hover: true })).toBe(
      undefined,
    );
  });

  it("draws a value from where it starts and a key round its words", () => {
    const { row, in: at } = view({
      defaultSelection: { type: "value", path: "$.count" },
    });
    expect(row("$.count").getAttribute("data-selected")).toBe("value");
    const box = at("$.count", "orz-json-view-value-box");
    expect(read(box, "inset-inline-start", before)).toBe("-.125rem");
    expect(read(box, "background-color", before)).toBe(CHOSEN);
    expect(read(row("$.count"), "background-color", { hover: true })).toBe(ROW);

    fireEvent.keyDown(screen.getByRole("tree"), { key: "Escape" });
    row("$.on").setAttribute("data-selected", "key");
    const key = at("$.on", "orz-json-view-key");
    // Within the row's own height, and as far out on the one side as on the other.
    expect(read(key, "inset-block", before)).toBe("0");
    expect(read(key, "inset-inline", before)).toBe("-.125rem");
  });

  it("rings the keyboard's row over it, only while the tree has the keyboard's focus", () => {
    const { tree, row } = view({
      defaultSelection: { type: "value", path: "$.count" },
    });
    const ring = (path: string) => read(row(path), "outline-style", after);
    expect(ring("$.count")).toBeUndefined();
    tree.setAttribute("data-focus-visible", "");
    expect(ring("$.count")).toBe("var(--orz-focus-style)");
    expect(read(row("$.count"), "z-index", after)).toBe("4");
    expect(ring("$.text")).toBeUndefined();
  });
});

describe("a row", () => {
  it("colours each kind of value", () => {
    const { in: at } = view();
    for (const [path, kind, tag] of [
      ["$.text", "string", "teal"],
      ["$.count", "number", "blue"],
      ["$.on", "boolean", "purple"],
      ["$.none", "null", undefined],
      ["$.closed", "object", undefined],
      ["$.list", "array", undefined],
    ] as const) {
      const el = at(path, "orz-json-view-value");
      expect(el && readPart(el, "json-view-value")).toEqual({ kind });
      // A tag's, with a share of the page's ink (json-contrast.test.ts).
      expect(read(el, "color")).toMatch(
        tag === undefined
          ? /^var\(--orz-muted-foreground\)$/
          : /^color-mix\(in oklab, var\(--orz-json-ink\), var\(--orz-foreground\)/,
      );
      expect(read(el, "--orz-json-ink"), kind).toBe(
        tag && `var(--orz-tag-${tag})`,
      );
    }
  });

  it("turns its chevron down while it is open, 12px whatever holds the tree", () => {
    const { in: at } = view({ defaultExpandDepth: 2 });
    fireEvent.click(
      at("$.list", "orz-json-view-chevron-icon")?.parentElement as Element,
    );
    const open = at("$.closed", "orz-json-view-chevron-icon");
    expect(read(open, "rotate")).toBe("90deg");
    const closed = at("$.list", "orz-json-view-chevron-icon");
    expect(read(closed, "rotate")).toBeUndefined();
    expect(read(closed, "width")).toBe(".75rem");
    expect(closed && partDeclaration(closed, "width")?.layer).toBe(
      "orz.context",
    );
  });

  it("lets a press select no text, its look on or off", () => {
    expect(partDeclaration(view().row("$.text"), "user-select")).toMatchObject({
      value: "none",
      layer: "orz.base",
    });
  });

  it("is a line tall, a touch row on touch, and as tall as its lines wrapped", () => {
    const { row } = view();
    const height = (query?: PartQuery) => read(row("$.count"), "height", query);
    expect(height()).toBe("var(--orz-spacing-row-dense, 1.375rem)");
    expect(height({ touch: true })).toBe("var(--orz-spacing-touch, 36px)");
    fireEvent.click(screen.getByRole("button", { name: "Wrap lines" }));
    for (const touch of [false, true]) {
      expect(height({ touch })).toBe("auto");
      expect(read(row("$.count"), "min-height", { touch })).toBe(
        "var(--orz-spacing-row-dense, 1.375rem)",
      );
    }
  });

  it("breaks a wrapped string across lines and cuts a container's, in the ink its end is in", () => {
    const { in: at } = view({
      wrap: true,
      summary: (record: Record<string, unknown>) =>
        "a" in record
          ? { tags: [], name: "a name", args: null, text: null }
          : null,
    });
    const text = at("$.text", "orz-json-view-value");
    expect(read(text, "white-space")).toBe("pre-wrap");
    expect(read(text, "word-break")).toBe("break-all");
    const named = at("$.closed", "orz-json-view-value");
    expect(read(named, "white-space")).toBe("nowrap");
    expect(read(named, "text-overflow")).toBe("ellipsis");
    expect(read(named, "color")).toBe("var(--orz-foreground)");
    expect(read(at("$.list", "orz-json-view-value"), "color")).toBe(
      "var(--orz-muted-foreground)",
    );
  });
});

it("keeps a filled tree in the view, and so windowed, with its look off", () => {
  const { tree } = view({ fill: true });
  const root = tree.closest(sel("orz-json-view")) as Element;
  // In the base file, though in the later layer: a Frame's own `display` is in its look.
  const column = compiledFile("json-view.base.css");
  expect(column).toMatch(/\.orz-json-view \{[^}]*display: flex;/);
  expect(read(root, "display")).toBe("flex");
  for (const [property, value] of [
    ["flex-grow", "1"],
    ["max-height", "100%"],
    ["overflow", "auto"],
  ] as const)
    expect(partDeclaration(tree, property), property).toMatchObject({
      value,
      layer: "orz.base",
    });
});

describe("the warning strip", () => {
  const strip = () => screen.getByRole("status");

  it("makes the room its button would have, and lends the button its colour", () => {
    const { rerender } = render(<WarningStrip>Cut short.</WarningStrip>);
    expect(read(strip(), "padding-top")).toBe(".375rem");
    expect(read(strip(), "padding-right")).toBe(".625rem");
    expect(read(strip(), "padding-left")).toBe(".625rem");
    rerender(
      <WarningStrip dismiss="Dismiss" onDismiss={() => {}}>
        Cut short.
      </WarningStrip>,
    );
    expect(read(strip(), "padding-top")).toBe("3px");
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    expect(read(dismiss, "color")).toBe("inherit");
    expect(read(dismiss, "color", { hover: true })).toBe(
      "var(--orz-foreground)",
    );
    expect(read(dismiss, "margin-top", { touch: true })).toContain(
      "--orz-spacing-hit-field",
    );
  });

  it("makes that room with an action in it too", () => {
    render(
      <WarningStrip action={<button type="button">Retry</button>}>
        No reader.
      </WarningStrip>,
    );
    expect(strip().hasAttribute("data-plain")).toBe(false);
  });
});
