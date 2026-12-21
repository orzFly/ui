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
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

// What the reorder look draws, read from its CSS (part-css.ts) and held to the classes it was
// written in: the grip in each state, the pair of move buttons, a group holding a lifted row or
// sliding, and the status a screen reader hears. The engine sets the drag's states only while a
// row is dragged or slides, so each case writes them as the row is drawn, in a tree of its own:
// happy-dom keeps a selector's match after an ancestor changes.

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
    expect(partCascaded(grip, "touch-action")).toBe("none");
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
  it("keeps its lifted and sliding looks as classes, over a list row's look", () => {
    const { container } = render(
      <List variant="listbox">
        <Reorder items={["a", "b"]} onMove={() => {}} asChild>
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
          </ul>
        </Reorder>
      </List>,
    );
    const [lifted, shifting] = container.querySelectorAll(
      "li",
    ) as unknown as Element[];
    for (const row of [lifted, shifting] as Element[]) {
      expect(readPart(row, "reorder-item")).toEqual({});
      expect(readPart(row, "list-item")?.variant).toBe("listbox");
    }
    const at = lifted as Element;
    // The open row's fill, and the pointer's tint, give way to the lifted surface.
    for (const hover of [false, true])
      expect(partCascaded(at, "background-color", { hover }), `${hover}`).toBe(
        drawn("reorder-item", "data-lifted:bg-popover", "background-color", {
          attributes: { "data-lifted": "" },
        }),
      );
    expect(partCascaded(at, "z-index")).toBe("10");
    expect(partDeclaration(at, "box-shadow")?.layer).toBe("utilities");
    expect(partCascaded(shifting as Element, "transition-property")).toBe(
      drawn(
        "reorder-item",
        "data-shifting:transition-transform",
        "transition-property",
        {
          attributes: { "data-shifting": "" },
        },
      ),
    );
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
