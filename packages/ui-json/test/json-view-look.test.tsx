// What JsonView's look draws in each state of a row, read from its CSS (part-css.ts): what a
// story's screenshots and computed styles miss, a pointer on a row's ⋯ above all.
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  compiledFile,
  drawn,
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

const WASH = drawn(
  "button",
  "bg-[color-mix(in_oklab,var(--muted)_70%,var(--background))]",
  "background-color",
);

describe("a row's ⋯", () => {
  it("shows under the pointer, on the row's own grey, the pointer on it too", () => {
    const { row, menu } = view();
    const more = menu("$.count");
    expect(read(more, "visibility")).toBe("hidden");
    expect(read(more, "background-color")).toBe("var(--background)");
    underThePointer(row("$.count"), () => {
      expect(read(more, "visibility")).toBe("visible");
      expect(read(more, "background-color")).toBe(WASH);
      expect(read(more, "color")).toBe("var(--muted-foreground)");
    });
    // `hover` holds for the ⋯ and everything round it, and `active` the same.
    for (const query of [{ hover: true }, { hover: true, active: true }]) {
      expect(read(more, "background-color", query)).toBe(WASH);
      expect(read(more, "color", query)).toBe("var(--foreground)");
    }
  });

  it("stays while its menu is open, held as a key is", () => {
    const { menu } = view();
    const more = menu("$.count");
    more.setAttribute("aria-expanded", "true");
    expect(read(more, "visibility")).toBe("visible");
    expect(read(more, "background-color")).toBe(
      drawn("button", "bg-key-held", "background-color"),
    );
    expect(read(more, "color")).toBe("var(--foreground)");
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
    expect(read(more, "background-color")).toBe("var(--accent)");
    expect(read(more, "background-color", { hover: true })).toBe(
      drawn("button", "bg-key", "background-color"),
    );
    expect(read(more, "position")).toBe("sticky");
    expect(read(more, "bottom")).toBe("var(--json-hit)");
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
    expect(read(piece, "border-left-color", before)).toBe("var(--primary)");
    expect(read(piece, "background-color", after)).toBe("var(--accent)");
    for (const side of [before, after]) {
      expect(read(piece, "left", side)).toBe(
        "calc(var(--json-sel-left, 0px) - 1px)",
      );
      expect(read(piece, "right", side)).toBe(
        "calc(-1 * var(--json-slot, 1.625rem))",
      );
    }
    // The fill of a row the selection goes on below reaches over the next one's edge.
    expect(read(piece, "bottom", after)).toBe("-3px");
    const last = at("$.count", "orz-json-view-content");
    expect(read(last, "bottom", after)).toBeUndefined();
    expect(read(last, "inset-block", after)).toBe("-1px");
    // Nothing else on the row draws a piece, and the pointer adds no wash.
    expect(
      read(at("$.text", "orz-json-view-value-box"), "content", before),
    ).toBe(undefined);
    expect(read(row("$.text"), "background-color", { hover: true })).toBe(
      undefined,
    );
  });

  it("draws a value from where it starts and a key inside its own room", () => {
    const { row, in: at } = view({
      defaultSelection: { type: "value", path: "$.count" },
    });
    expect(row("$.count").getAttribute("data-selected")).toBe("value");
    const box = at("$.count", "orz-json-view-value-box");
    expect(read(box, "left", before)).toBe("-1px");
    expect(read(box, "background-color", after)).toBe("var(--accent)");
    expect(read(row("$.count"), "background-color", { hover: true })).toBe(
      drawn("card", "bg-muted/70", "background-color"),
    );

    fireEvent.keyDown(screen.getByRole("tree"), { key: "Escape" });
    row("$.on").setAttribute("data-selected", "key");
    const key = at("$.on", "orz-json-view-key");
    expect(read(key, "inset", before)).toBe("0");
    expect(read(key, "padding-left")).toBe(read(key, "padding-right"));
    expect(read(key, "margin-left")).toBe("-.125rem");
  });

  it("rings the keyboard's row over it, while the tree has the keyboard's focus", () => {
    const { tree, row } = view({
      defaultSelection: { type: "value", path: "$.count" },
    });
    const ring = (path: string) => read(row(path), "outline-style", after);
    // First: happy-dom keeps what a selector matched when an ancestor's attribute changes.
    tree.setAttribute("data-focus-visible", "");
    expect(ring("$.count")).toBe("var(--focus-style)");
    expect(read(row("$.count"), "z-index", after)).toBe("4");
    expect(ring("$.text")).toBeUndefined();
  });

  it("draws no ring while something else has it", () => {
    const { row } = view({
      defaultSelection: { type: "value", path: "$.count" },
    });
    expect(read(row("$.count"), "outline-style", after)).toBeUndefined();
  });
});

describe("a row", () => {
  it("colours each kind of value", () => {
    const { in: at } = view();
    for (const [path, kind, token] of [
      ["$.text", "string", "--warning"],
      ["$.count", "number", "--success"],
      ["$.on", "boolean", "--primary"],
      ["$.none", "null", "--muted-foreground"],
      ["$.closed", "object", "--muted-foreground"],
      ["$.list", "array", "--muted-foreground"],
    ] as const) {
      const el = at(path, "orz-json-view-value");
      expect(el && readPart(el, "json-view-value")).toEqual({ kind });
      expect(read(el, "color")).toBe(`var(${token})`);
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
    expect(height()).toBe("var(--spacing-row-dense, 1.375rem)");
    expect(height({ touch: true })).toBe("var(--spacing-touch, 36px)");
    fireEvent.click(screen.getByRole("button", { name: "Wrap lines" }));
    for (const touch of [false, true]) {
      expect(height({ touch })).toBe("auto");
      expect(read(row("$.count"), "min-height", { touch })).toBe(
        "var(--spacing-row-dense, 1.375rem)",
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
    expect(read(named, "color")).toBe("var(--foreground)");
    expect(read(at("$.list", "orz-json-view-value"), "color")).toBe(
      "var(--muted-foreground)",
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
    expect(read(strip(), "padding-top")).toBe(".25rem");
    expect(read(strip(), "padding-right")).toBe(".5rem");
    expect(read(strip(), "padding-left")).toBe(".5rem");
    rerender(
      <WarningStrip dismiss="Dismiss" onDismiss={() => {}}>
        Cut short.
      </WarningStrip>,
    );
    expect(read(strip(), "padding-top")).toBe(".125rem");
    const dismiss = screen.getByRole("button", { name: "Dismiss" });
    expect(read(dismiss, "color")).toBe("inherit");
    expect(read(dismiss, "color", { hover: true })).toBe("var(--foreground)");
    expect(read(dismiss, "margin-top", { touch: true })).toContain(
      "--spacing-hit-field",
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
