import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { List, ListItem, ListLabel } from "../src/components/list.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

// A row's states and what each draws, read from the list look's CSS (part-css.ts) and held to
// the classes it was written in. Each case renders a tree of its own: happy-dom keeps a
// selector's match after an ancestor changes.

function row(
  props: React.ComponentProps<typeof ListItem>,
  variant: React.ComponentProps<typeof List>["variant"] = "listbox",
): HTMLElement {
  const { container } = render(
    <List variant={variant}>
      <ListItem {...props} />
    </List>,
  );
  // biome-ignore lint/style/noNonNullAssertion: the list renders its one row
  return container.querySelector('[data-slot="list-item"]')!;
}

const STATES = ["current", "selected", "highlighted"] as const;

const PICK_CUE = () => drawn("list-item", "pick-cue", "background-image");
const STATE_CUE = () => drawn("list-item", "state-cue", "background-image");
const ACCENT = () => drawn("list-item", "bg-accent", "background-color");

describe("a listbox row's states", () => {
  it.each(STATES)("writes data-%s only when it is set", (state) => {
    expect(row({}).hasAttribute(`data-${state}`)).toBe(false);
    const el = row({ [state]: true });
    for (const each of STATES) {
      expect(el.hasAttribute(`data-${each}`), each).toBe(each === state);
    }
  });

  // An open or highlighted row draws as that even when it is picked too: two
  // looks on one row would fight over its fill and its cue.
  it("draws a picked row only when it is neither open nor highlighted", () => {
    expect(partCascaded(row({}), "background-image")).toBeUndefined();
    const picked = row({ selected: true });
    expect(partCascaded(picked, "background-image")).toBe(PICK_CUE());
    expect(partCascaded(picked, "background-color")).toBeUndefined();
    for (const state of ["current", "highlighted"] as const) {
      const el = row({ selected: true, [state]: true });
      expect(partCascaded(el, "background-image"), state).toBe(STATE_CUE());
      expect(partCascaded(el, "background-color"), state).toBe(ACCENT());
      expect(partCascaded(el, "color"), state).toBe(
        drawn("list-item", "text-accent-foreground", "color"),
      );
    }
  });

  it("tints the row under the pointer, and keeps an open or highlighted row's own fill there", () => {
    expect(partCascaded(row({}), "background-color")).toBeUndefined();
    expect(partCascaded(row({}), "background-color", { hover: true })).toBe(
      drawn("list-item", "bg-accent/60", "background-color"),
    );
    for (const state of ["current", "highlighted"] as const)
      expect(
        partCascaded(row({ [state]: true }), "background-color", {
          hover: true,
        }),
        state,
      ).toBe(ACCENT());
  });

  it("stacks the open row over the rows round it", () => {
    expect(partCascaded(row({}), "z-index")).toBeUndefined();
    const open = row({ current: true });
    expect(partCascaded(open, "position")).toBe("relative");
    expect(partCascaded(open, "z-index")).toBe("1");
  });
});

describe("a menu's row", () => {
  it("takes the accent and the cue under the pointer or the keyboard's focus, and marks no pick", () => {
    expect(partCascaded(row({}, "menu"), "background-color")).toBeUndefined();
    for (const state of [{ hover: true }, { focusVisible: true }]) {
      const el = row({}, "menu");
      expect(partCascaded(el, "background-color", state)).toBe(ACCENT());
      expect(partCascaded(el, "background-image", state)).toBe(STATE_CUE());
    }
    expect(
      partCascaded(row({ selected: true }, "menu"), "background-image"),
    ).toBeUndefined();
  });
});

describe("a list's rows", () => {
  it("carry their List's variant and orientation as classes, not attributes", () => {
    const { container } = render(
      <List variant="menu" orientation="horizontal">
        <ListItem>Row</ListItem>
      </List>,
    );
    const list = container.querySelector('[data-slot="list"]') as Element;
    const item = container.querySelector('[data-slot="list-item"]') as Element;
    expect(readPart(list, "list")).toEqual({
      variant: "menu",
      orientation: "horizontal",
    });
    expect(readPart(item, "list-item")).toEqual({
      variant: "menu",
      orientation: "horizontal",
    });
    for (const name of ["data-variant", "data-orientation"])
      expect(list.hasAttribute(name), name).toBe(false);
  });

  it("are parted by a rule in a collection, across a list down the page and down one along it", () => {
    for (const orientation of ["vertical", "horizontal"] as const) {
      const { container } = render(
        <List variant="collection" orientation={orientation}>
          <ListItem>First</ListItem>
          <ListItem>Second</ListItem>
        </List>,
      );
      const [first, second] = container.querySelectorAll(
        '[data-slot="list-item"]',
      ) as unknown as Element[];
      const [rule, none] =
        orientation === "vertical"
          ? ["border-top-width", "border-left-width"]
          : ["border-left-width", "border-top-width"];
      expect(partCascaded(first as Element, rule), orientation).toBeUndefined();
      expect(partCascaded(second as Element, rule), orientation).toBe("1px");
      expect(
        partCascaded(second as Element, none),
        orientation,
      ).toBeUndefined();
    }
  });

  // A row draws for the nearest List: the outer list's variant never reaches the rows of a list
  // set in one of its own rows.
  it("of a list in another list's row draw for their own list", () => {
    const { container } = render(
      <List variant="collection">
        <ListItem data-testid="outer-first">Outer</ListItem>
        <ListItem data-testid="outer">
          <List variant="listbox">
            <ListItem data-testid="inner-first" current>
              Open
            </ListItem>
            <ListItem data-testid="inner">Rest</ListItem>
          </List>
        </ListItem>
      </List>,
    );
    const at = (id: string) =>
      container.querySelector(`[data-testid="${id}"]`) as Element;
    expect(readPart(at("outer"), "list-item")?.variant).toBe("collection");
    expect(readPart(at("inner"), "list-item")?.variant).toBe("listbox");
    expect(partCascaded(at("outer"), "border-top-width")).toBe("1px");
    expect(partCascaded(at("inner"), "border-top-width")).toBeUndefined();
    expect(partCascaded(at("inner-first"), "background-color")).toBe(ACCENT());
    expect(
      partCascaded(at("outer-first"), "background-color", { hover: true }),
    ).toBeUndefined();
  });
});

describe("a list's frame", () => {
  it("sets the UI's text, and draws its own edge and corner only when framed", () => {
    const plain = render(
      <List variant="listbox">
        <ListItem>Row</ListItem>
      </List>,
    ).container.querySelector('[data-slot="list"]') as Element;
    expect(plain.hasAttribute("data-framed")).toBe(false);
    expect(partCascaded(plain, "font-size")).toBe(
      drawn("list", "text-ui", "font-size"),
    );
    for (const property of ["border-width", "border-radius", "overflow"])
      expect(partCascaded(plain, property), property).toBeUndefined();

    const framed = render(
      <List variant="listbox" framed>
        <ListItem>Row</ListItem>
      </List>,
    ).container.querySelector('[data-slot="list"]') as Element;
    expect(framed.hasAttribute("data-framed")).toBe(true);
    for (const [property, cls] of [
      ["border-width", "border"],
      ["border-radius", "rounded-frame"],
      ["overflow", "overflow-hidden"],
    ] as const)
      expect(partCascaded(framed, property), property).toBe(
        drawn("list", cls, property),
      );
  });

  it("sets a heading between its groups as a group's heading", () => {
    const { container } = render(
      <List variant="menu">
        <ListLabel>Folders</ListLabel>
      </List>,
    );
    const label = container.querySelector(
      '[data-slot="list-label"]',
    ) as Element;
    expect(readPart(label, "list-label")).toEqual({});
    for (const [property, cls] of [
      ["font-size", "text-ui-sm"],
      ["font-weight", "font-medium"],
      ["color", "text-muted-foreground"],
    ] as const)
      expect(partCascaded(label, property), property).toBe(
        drawn("list-label", cls, property),
      );
  });
});
