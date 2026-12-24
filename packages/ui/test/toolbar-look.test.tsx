import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "../src/components/dropdown-menu.tsx";
import { Frame, FrameBar } from "../src/components/frame.tsx";
import { Input } from "../src/components/input.tsx";
import { Pane, PaneGroup } from "../src/components/pane.tsx";
import {
  OverflowLabel,
  OverflowName,
  OverflowValue,
} from "../src/components/toolbar/overflow.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarItem,
  ToolbarItemText,
  ToolbarLabel,
  ToolbarMenu,
  ToolbarMenuButton,
  ToolbarOverflow,
  ToolbarSearch,
  ToolbarSeparator,
  ToolbarSpacer,
} from "../src/components/toolbar.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import {
  type PartInput,
  type PartName,
  partClass,
  readPart,
  sel,
} from "../src/names/index.ts";
import { type ButtonQuery, buttonCascaded } from "./button-css.ts";
import { matches, rulesOf } from "./cascade.ts";
import { compiledParts } from "./compiled-selectors.ts";
import { drawnBy } from "./drawn-by.ts";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded, partDeclaration, putAway } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

// What the toolbar look draws, read from its CSS (part-css.ts) and held to the classes it was
// written in: the bar and its row, the parts the solver measures, a group's toggles, a search
// holding the bar, the ⋯ and its menu, a menu button, the search's field, and what the bar
// draws on another family's part.

// Compiled as the file loads: compiledParts compiles every look in src/css/.
const PARTS = compiledParts();

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
  // A floating ⋯ menu, not a phone's sheet.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  layout.restore();
});

const settle = () => act(async () => {});
const Icon = () => <svg aria-hidden />;
const TOUCH = { touch: true } as const;

/** An element of `part`, with `input`'s modifiers and `attributes`, under `parent` or the page. */
function bare<P extends PartName>(
  part: P,
  input: PartInput<P> = {},
  attributes: Record<string, string> = {},
  parent?: Element,
) {
  const el = document.createElement("div");
  el.className = partClass(part, input);
  for (const [name, value] of Object.entries(attributes))
    el.setAttribute(name, value);
  if (parent) parent.append(el);
  else {
    document.body.append(el);
    made.push(el);
  }
  return el;
}

const slot = (name: string) => {
  const el = document.querySelector(`[data-slot="${name}"]`);
  if (el === null) throw new Error(`no ${name}`);
  return el;
};

const named = (name: string) => {
  const el = document.querySelector(`[aria-label="${name}"]`);
  if (el === null) throw new Error(`no ${name}`);
  return el;
};

describe("Toolbar's look", () => {
  it("draws the bar as a row of its parts, 2px apart in 4px of room, across their middle", async () => {
    render(
      <Toolbar aria-label="Thread">
        <ToolbarGroup label="Move">
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarItem>Status</ToolbarItem>
      </Toolbar>,
    );
    await settle();
    const bar = screen.getByRole("toolbar");
    for (const [property, from] of [
      ["display", "flex"],
      ["align-items", "items-center"],
      ["gap", "gap-0.5"],
      ["padding-top", "p-1"],
      ["padding-left", "p-1"],
    ] as const)
      expect(partCascaded(bar, property), property).toBe(
        drawn("toolbar", from, property),
      );
    // The row and a group hand the bar's gap on; the row is a flex line in the base.
    for (const part of ["toolbar-row", "toolbar-group"] as const) {
      const el = slot(part);
      expect(partCascaded(el, "display"), part).toBe("flex");
      expect(partCascaded(el, "align-items"), part).toBe("center");
      expect(partCascaded(el, "gap"), part).toBe("inherit");
    }
    expect(partDeclaration(slot("toolbar-row"), "display")?.layer).toBe(
      "orz.base",
    );
    expect(partCascaded(slot("toolbar-row"), "position")).toBe("relative");
    // As a block, with the look off, the bar never settled on what its text holds back.
    expect(partDeclaration(slot("toolbar-item"), "display")).toMatchObject({
      value: "flex",
      layer: "orz.base",
    });
  });

  // The solver measures each part at the width it keeps, so how they shrink and grow is the
  // base's, and a flex item's rule outweighs the shrink every item keeps.
  it("keeps a group, an item and a label at their width, and lets a flex item and a spacer take the room left from nothing", async () => {
    render(
      <Toolbar aria-label="Header">
        <ToolbarItem flex data-testid="flex">
          <ToolbarItemText>a.md</ToolbarItemText>
        </ToolbarItem>
        <ToolbarSpacer data-testid="spacer" />
        <ToolbarItem data-testid="fixed">Status</ToolbarItem>
        <ToolbarGroup label="Move" data-testid="group">
          <ToolbarButton>
            <Icon />
            <ToolbarLabel>Archive</ToolbarLabel>
          </ToolbarButton>
        </ToolbarGroup>
      </Toolbar>,
    );
    await settle();
    const flex = screen.getByTestId("flex");
    expect(flex.hasAttribute("data-flex")).toBe(true);
    for (const el of [flex, screen.getByTestId("spacer")]) {
      expect(partCascaded(el, "flex-grow")).toBe("1");
      expect(partCascaded(el, "flex-shrink")).toBe("1");
      expect(partCascaded(el, "flex-basis")).toBe("0%");
      expect(partCascaded(el, "min-width")).toBe("0");
      expect(partDeclaration(el, "flex-shrink")?.layer).toBe("orz.base");
    }
    for (const id of ["fixed", "group"]) {
      const el = screen.getByTestId(id);
      expect(el.hasAttribute("data-flex"), id).toBe(false);
      expect(partCascaded(el, "flex-shrink"), id).toBe("0");
      expect(partCascaded(el, "flex-grow"), id).toBeUndefined();
    }
    expect(partCascaded(slot("toolbar-label"), "white-space")).toBe("nowrap");
  });

  it("cuts an item's text short on one line, with an ellipsis", async () => {
    render(
      <Toolbar aria-label="Header">
        <ToolbarItem flex>
          <ToolbarItemText>compose.yaml</ToolbarItemText>
        </ToolbarItem>
      </Toolbar>,
    );
    await settle();
    const text = slot("toolbar-item-text");
    for (const [property, value, layer] of [
      ["min-width", "0", "orz.base"],
      ["overflow", "hidden", "orz.base"],
      ["white-space", "nowrap", "orz.base"],
      ["text-overflow", "ellipsis", "orz.default"],
    ] as const) {
      const won = partDeclaration(text, property);
      expect(won?.value, property).toBe(value);
      expect(won?.layer, property).toBe(layer);
    }
  });

  // A Toolbar's root is a toolbar Pane too: the two looks set different properties on it, so
  // neither depends on which file or layer the other is in.
  it("sets no property a toolbar Pane draws on the same root", async () => {
    const edges = [
      "top",
      "bottom",
      "start",
      "end",
      "none",
      { initial: "bottom", md: "start", lg: "none" },
    ] as const;
    render(
      <PaneGroup>
        <Pane variant="sidebar" />
        {edges.map((edge, i) => (
          <Toolbar
            key={typeof edge === "string" ? edge : "responsive"}
            aria-label={`Bar ${i}`}
            edge={edge}
            size={(["xs", "sm", "default"] as const)[i % 3]}
            fit={i % 2 === 0}
          >
            <ToolbarButton aria-label={`Archive ${i}`}>
              <Icon />
            </ToolbarButton>
          </Toolbar>
        ))}
      </PaneGroup>,
    );
    await settle();
    const family = (property: string) =>
      property
        .replace(/^(row|column)-gap$/, "gap")
        .replace(
          /-(top|right|bottom|left|inline|block|start|end|x|y)(?=-|$)/g,
          "",
        );
    const set = (files: string[], root: Element) =>
      new Set(
        files.flatMap((file) =>
          rulesOf(PARTS.get(file) ?? "")
            .filter((rule) => matches(root, rule.selector))
            .flatMap((rule) => Object.keys(rule.declarations).map(family)),
        ),
      );
    for (const root of screen.getAllByRole("toolbar")) {
      expect(readPart(root, "pane")?.variant).toBe("toolbar");
      // Each of the toolbar's own rules on the root holds on one of these.
      root.setAttribute("data-scrollable", "");
      root.setAttribute("data-search-takeover", "");
      const pane = set(["pane.css", "pane.base.css"], root);
      const own = set(["toolbar.css", "toolbar.base.css"], root);
      expect(pane.size, root.getAttribute("aria-label") ?? "").toBeGreaterThan(
        0,
      );
      expect(own).toEqual(
        new Set(
          [
            "display",
            "align-items",
            "gap",
            "padding",
            "min-width",
            "overflow",
          ].concat(
            root.hasAttribute("data-fit") ? ["width", "max-width"] : [],
            readPart(root, "toolbar")?.size === "default"
              ? []
              : ["--orz-toolbar-row-cap"],
          ),
        ),
      );
      expect([...own].filter((property) => pane.has(property))).toEqual([]);
    }
  });
});

describe("Toolbar's row", () => {
  it("hides every other part of the row while a search holds the bar, and only those", () => {
    const root = bare("toolbar");
    const row = bare("toolbar-row", {}, {}, root);
    const icon = { variant: "ghost", size: "icon" } as const;
    const command = bare("button", icon, {}, row);
    const item = bare("toolbar-item", {}, {}, row);
    const overflow = bare("toolbar-overflow", {}, {}, row);
    const search = bare("toolbar-search", {}, {}, row);
    const rulers = bare(
      "toolbar-rulers",
      {},
      { "data-toolbar-internal": "" },
      row,
    );
    // Only what stands in the row itself: a command in an item goes with the item.
    const inner = bare("button", icon, {}, item);
    const more = bare("button", icon, {}, overflow);
    const parts = { command, item, overflow, search, rulers, inner, more };
    for (const [name, el] of Object.entries(parts))
      expect(putAway(el), name).toBe(false);
    root.setAttribute("data-search-takeover", "");
    for (const [name, el] of Object.entries({ command, item, overflow }))
      expect(putAway(el), name).toBe(true);
    // The ⋯'s own place is no box to hold out: its trigger is.
    expect(putAway(more)).toBe(true);
    expect(putAway(search)).toBe(false);
    expect(putAway(rulers)).toBe(false);
    expect(putAway(inner)).toBe(false);
  });

  it("lets nothing in the row transition in the frame a new layout is drawn in", () => {
    const row = bare("toolbar-row");
    const command = bare(
      "button",
      { variant: "ghost" },
      {},
      bare("toolbar-item", {}, {}, row),
    );
    expect(buttonCascaded(command, "transition")).toContain("box-shadow");
    row.setAttribute("data-relayout", "");
    expect(buttonCascaded(command, "transition-property")).toBe("none");
  });
});

describe("Toolbar's toggles", () => {
  /** What a block that stays down draws. */
  const HELD = "border-transparent bg-pressed text-foreground shadow-pressed";
  const CUE = ["border-color", "background-color", "color", "--tw-shadow"];
  const STATES: ButtonQuery[] = [{}, { hover: true }, { active: true }];
  const looks = (el: Element) =>
    STATES.map((state) =>
      CUE.map((property) => buttonCascaded(el, property, state)),
    );
  const cue = () =>
    STATES.map((state) =>
      CUE.map((property) =>
        drawnBy(HELD, property, {
          ...state,
          attributes: { "data-state": "on" },
        }),
      ),
    );

  it.each([
    ["on a bar", true],
    ["alone", false],
  ])(
    "holds a group's toggle down while it is on, under the pointer and held too, %s",
    async (_, inBar) => {
      const group = (
        <ToolbarGroup label="Align" selection="single" defaultValue="left">
          <ToolbarButton value="left" aria-label="Left">
            <Icon />
          </ToolbarButton>
          <ToolbarButton value="right" aria-label="Right">
            <Icon />
          </ToolbarButton>
        </ToolbarGroup>
      );
      render(inBar ? <Toolbar aria-label="Format">{group}</Toolbar> : group);
      await settle();
      const on = named("Left");
      expect(on.getAttribute("data-state")).toBe("on");
      expect(readPart(on, "toolbar-button")).not.toBeNull();
      expect(looks(on)).toEqual(cue());
      // The one that is off is a ghost command, as one of no group is.
      const off = named("Right");
      expect(off.getAttribute("data-state")).toBe("off");
      expect(buttonCascaded(off, "background-color")).toBeUndefined();
    },
  );
});

describe("Toolbar's menu button", () => {
  it("draws its words quiet beside its value, and its ▾ quiet unless it is in an intent", async () => {
    render(
      <Toolbar aria-label="Issues">
        <ToolbarMenu icon={<Icon />} label="Status" value="Open">
          <DropdownMenuItem>Open</DropdownMenuItem>
        </ToolbarMenu>
        <ToolbarMenu icon={<Icon />} label="Labels">
          <DropdownMenuItem>Bug</DropdownMenuItem>
        </ToolbarMenu>
        <ToolbarMenuButton
          icon={<Icon />}
          label="Owner"
          value="Alice"
          intent="danger"
        />
      </Toolbar>,
    );
    await settle();
    const muted = drawn("toolbar-label", "text-muted-foreground", "color");
    const button = (name: string) =>
      [...document.querySelectorAll("[data-slot=toolbar-menu]")].find((el) =>
        el.textContent?.startsWith(name),
      ) as Element;
    const part = (el: Element, name: string) =>
      el.querySelector(`[data-slot=${name}]`) as Element;
    const status = button("Status");
    expect(status.hasAttribute("data-valued")).toBe(true);
    expect(partCascaded(part(status, "toolbar-label"), "color")).toBe(muted);
    expect(partCascaded(part(status, "toolbar-menu-chevron"), "color")).toBe(
      muted,
    );
    const labels = button("Labels");
    expect(labels.hasAttribute("data-valued")).toBe(false);
    expect(
      partCascaded(part(labels, "toolbar-label"), "color"),
    ).toBeUndefined();
    expect(partCascaded(part(labels, "toolbar-menu-chevron"), "color")).toBe(
      muted,
    );
    // In an intent its icons take the colour, the ▾ among them.
    const owner = button("Owner");
    const chevron = part(owner, "toolbar-menu-chevron");
    expect(partCascaded(chevron, "color")).not.toBe(muted);
    expect(partCascaded(chevron, "color")).toBe(
      partCascaded(owner.querySelector("svg") as Element, "color"),
    );
    // A value cut short across only, its glyphs' overhang kept by padding the margin takes back.
    const value = part(status, "toolbar-menu-value");
    for (const [property, from] of [
      ["min-width", "min-w-0"],
      ["overflow-x", "overflow-x-clip"],
      ["text-overflow", "text-ellipsis"],
      ["margin-left", "-mx-0.5"],
      ["padding-left", "px-0.5"],
    ] as const)
      expect(partCascaded(value, property), property).toBe(
        drawn("toolbar-menu-value", from, property),
      );
  });
});

describe("Toolbar's separator", () => {
  it("stands upright in the middle of the row, 20px tall, 4px either side", async () => {
    render(
      <Toolbar aria-label="Format">
        <ToolbarButton aria-label="Bold">
          <Icon />
        </ToolbarButton>
        <ToolbarSeparator />
        <ToolbarButton aria-label="Link">
          <Icon />
        </ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const rule = slot("toolbar-separator");
    expect(readPart(rule, "separator")?.orientation).toBe("vertical");
    for (const [property, from] of [
      ["margin-left", "mx-1.5"],
      ["margin-right", "mx-1.5"],
      ["height", "h-4.5"],
      ["align-self", "self-center"],
    ] as const) {
      const won = partDeclaration(rule, property);
      expect(won?.value, property).toBe(drawn("separator", from, property));
      expect(won?.layer, property).toBe("orz.context");
    }
  });
});

describe("Toolbar's ⋯", () => {
  function Layout() {
    return (
      <Toolbar aria-label="Layout">
        <ToolbarButton aria-label="Archive">
          <Icon />
        </ToolbarButton>
        <ToolbarGroup
          label="Alignment"
          selection="single"
          defaultValue="right"
          active
        >
          <ToolbarButton value="left" aria-label="Left">
            <Icon />
          </ToolbarButton>
          <ToolbarButton value="right" aria-label="Right">
            <Icon />
          </ToolbarButton>
        </ToolbarGroup>
        <ToolbarButton aria-label="Delete">
          <Icon />
        </ToolbarButton>
      </Toolbar>
    );
  }

  it("is as wide as it holds beside a count, with no room beside it, the count a marker 16px tall", async () => {
    render(<Layout />);
    await settle();
    const more = () => slot("toolbar-overflow-trigger");
    // Holding parts at their defaults, no count: an icon button, its room beside it.
    await layout.resize(100);
    expect(more().hasAttribute("data-counted")).toBe(false);
    expect(buttonCascaded(more(), "margin-left", TOUCH)).toBe(
      "var(--orz-hit-room)",
    );
    await layout.resize(50);
    // The rulers measure the counted ⋯ drawn as the ⋯ is.
    const counted = [
      more(),
      ...document.querySelectorAll(
        `[data-toolbar-internal] ${sel("orz-toolbar-overflow-trigger")}`,
      ),
    ];
    expect(counted).toHaveLength(3);
    for (const el of counted) {
      expect(el.hasAttribute("data-counted")).toBe(true);
      for (const touch of [false, true]) {
        for (const property of ["margin-left", "margin-right"])
          expect(buttonCascaded(el, property, { touch }), property).toBe("0");
        expect(buttonCascaded(el, "width", { touch })).toBe("auto");
        expect(buttonCascaded(el, "padding-left", { touch })).toBe(
          drawnBy("px-1", "padding-left"),
        );
        expect(buttonCascaded(el, "gap", { touch })).toBe("3px");
      }
      const count = el.querySelector("[data-slot=toolbar-overflow-count]");
      expect(readPart(count as Element, "badge")?.variant).toBe("marker");
      for (const [property, from] of [
        ["height", "h-4"],
        ["min-width", "min-w-4"],
        ["padding-left", "px-1"],
        ["padding-top", "py-0"],
        ["line-height", "leading-none"],
        ["font-variant-numeric", "tabular-nums"],
      ] as const)
        expect(partCascaded(count as Element, property), property).toBe(
          drawn("badge", from, property),
        );
    }
  });

  it("opens a menu as wide as its rows and at least 11rem, a picker's rows among them, unless the caller gives it a width", async () => {
    const open = async (contentClassName?: string) => {
      const view = render(
        <Toolbar aria-label="Thread">
          <ToolbarButton aria-label="Archive">
            <Icon />
          </ToolbarButton>
          <ToolbarOverflow contentClassName={contentClassName}>
            <DropdownMenuRadioGroup value="newest">
              <DropdownMenuRadioItem value="newest">
                Newest
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </ToolbarOverflow>
        </Toolbar>,
      );
      await settle();
      fireEvent.keyDown(slot("toolbar-overflow-trigger"), { key: "Enter" });
      await settle();
      const menu = slot("toolbar-overflow-content");
      return { menu, view };
    };
    const { menu, view } = await open();
    expect(readPart(menu, "dropdown-menu-content")).not.toBeNull();
    expect(menu.getAttribute("data-form")).not.toBe("sheet");
    expect(partCascaded(menu, "width")).toBe("auto");
    expect(partCascaded(menu, "min-width")).toBe(
      drawn("dropdown-menu-content", "min-w-44", "min-width"),
    );
    view.unmount();
    const given = await open("w-44");
    expect(partCascaded(given.menu, "width")).toBe(
      drawn("dropdown-menu-content", "w-44", "width"),
    );
  });

  it("marks a part set away from its default in its rows", () => {
    const { container } = render(
      <div>
        <OverflowName marked={false}>Labels</OverflowName>
        <OverflowName marked>Starred</OverflowName>
        <OverflowValue active={false}>Any</OverflowValue>
        <OverflowValue active>Open</OverflowValue>
        <OverflowLabel active={false}>Sort</OverflowLabel>
        <OverflowLabel active>Alignment</OverflowLabel>
      </div>,
    );
    const [plainName, markedName] = container.querySelectorAll(
      "[data-slot=toolbar-overflow-name]",
    );
    const [restValue, activeValue] = container.querySelectorAll(
      "[data-slot=toolbar-overflow-value]",
    );
    const [plainLabel, activeLabel] = container.querySelectorAll(
      "[data-slot=dropdown-menu-label]",
    );
    const marks = (el: Element) =>
      el.querySelectorAll("[data-slot=toolbar-active-mark]").length;
    // The name takes the row's room; marked, its mark follows it.
    for (const name of [plainName, markedName] as Element[])
      expect(partCascaded(name, "flex-grow")).toBe("1");
    expect(marks(plainName as Element)).toBe(0);
    expect(marks(markedName as Element)).toBe(1);
    expect(partCascaded(markedName as Element, "display")).toBe("flex");
    expect(partCascaded(markedName as Element, "gap")).toBe(
      drawn("toolbar-overflow-name", "gap-1.5", "gap"),
    );
    // A value is quiet until it is set away, and then in the row's colour after its mark.
    expect(partCascaded(restValue as Element, "color")).toBe(
      drawn("toolbar-overflow-value", "text-muted-foreground", "color"),
    );
    expect(marks(activeValue as Element)).toBe(1);
    expect(partCascaded(activeValue as Element, "color")).toBeUndefined();
    expect(partCascaded(activeValue as Element, "display")).toBe("inline-flex");
    // A heading: its mark after its name.
    expect(
      readPart(activeLabel as Element, "toolbar-overflow-label"),
    ).not.toBeNull();
    expect(marks(plainLabel as Element)).toBe(0);
    expect(marks(activeLabel as Element)).toBe(1);
    expect(partCascaded(activeLabel as Element, "display")).toBe("flex");
    expect(partCascaded(plainLabel as Element, "display")).toBeUndefined();
    const mark = container.querySelector(
      "[data-slot=toolbar-active-mark]",
    ) as Element;
    for (const [property, from] of [
      ["width", "size-1.5"],
      ["height", "size-1.5"],
      ["flex-shrink", "shrink-0"],
      ["background-color", "bg-current"],
    ] as const)
      expect(partCascaded(mark, property), property).toBe(
        drawn("toolbar-active-mark", from, property),
      );
  });
});

describe("ToolbarSearch's look", () => {
  const SIZES = ["xs", "sm", "default"] as const;

  async function search(size: (typeof SIZES)[number], value = "bug") {
    const view = render(
      <Toolbar aria-label="Issues" size={size}>
        <ToolbarSearch label="Search issues" defaultValue={value} />
      </Toolbar>,
    );
    await settle();
    const field = screen.getByRole("searchbox");
    const glass = slot("toolbar-search-glass");
    const clear = screen.queryByRole("button", { name: "Clear" });
    return { view, field, glass, clear };
  }

  it.each(SIZES)(
    "leaves room in a %s bar's field for the magnifier, and for the clear button while it shows",
    async (size) => {
      const filled = await search(size);
      expect(readPart(filled.field, "toolbar-search-input")).not.toBeNull();
      const room = (from: string, property: string, touch = false) =>
        drawn("input", from, property, { touch });
      // The magnifier's room, and the clear button's.
      expect(partCascaded(filled.field, "padding-left")).toBe(
        room(size === "xs" ? "ps-6" : "ps-8", "padding-left"),
      );
      expect(partCascaded(filled.field, "padding-left", TOUCH)).toBe(
        room("ps-8", "padding-left"),
      );
      expect(partCascaded(filled.field, "padding-right")).toBe(
        room(size === "xs" ? "pe-6" : "pe-8", "padding-right"),
      );
      expect(partCascaded(filled.field, "padding-right", TOUCH)).toBe(
        room("pe-8", "padding-right"),
      );
      expect(partCascaded(filled.field, "color")).toBe(
        room("text-foreground", "color"),
      );
      filled.view.unmount();
      const empty = await search(size, "");
      expect(empty.clear).toBeNull();
      expect(partCascaded(empty.field, "padding-right")).toBe(
        drawn("input", "px-2.5", "padding-right"),
      );
    },
  );

  // The words narrow what is under the bar, as a SearchInput's do, so its field is a groove as well;
  // on a frame's lid, a groove itself, it stays a field, or only its words would show it.
  it("is a groove on a bar, as a SearchInput is, and a field on a frame's lid", async () => {
    const field = async (bar: ReactElement) => {
      const view = render(bar);
      await settle();
      const el = screen.getByRole("searchbox");
      const drawnAs = {
        fill: partCascaded(el, "background-color"),
        shadow: partCascaded(el, "--tw-shadow"),
        rim: partCascaded(el, "--tw-inset-ring-color"),
        rimUnderPointer: partCascaded(el, "--tw-inset-ring-color", {
          hover: true,
        }),
        typing: partCascaded(el, "background-color", {
          focusVisible: true,
        }),
      };
      view.unmount();
      return drawnAs;
    };
    const search = <ToolbarSearch label="Search issues" />;
    const bar = await field(<Toolbar aria-label="Issues">{search}</Toolbar>);
    const lid = await field(
      <Frame>
        <FrameBar aria-label="Issues">{search}</FrameBar>
      </Frame>,
    );
    const plain = await field(<Input type="search" />);
    expect(lid).toEqual(plain);
    expect(bar).toEqual({
      fill: drawn("search-input", "bg-groove", "background-color"),
      shadow: drawn("search-input", "shadow-groove", "--tw-shadow"),
      rim: "transparent",
      rimUnderPointer: "transparent",
      // The fill any field takes as it is typed in, which the Input's own look sets.
      typing: expect.stringMatching(/^var\(--orz-field-typing[,)]/),
    });
    expect(plain.typing).toBe("var(--orz-field-typing)");
    expect(bar.fill).not.toBe(plain.fill);
  });

  it.each(SIZES)(
    "places the magnifier on the field's leading edge in a %s bar",
    async (size) => {
      const { glass } = await search(size);
      expect(readPart(glass, "toolbar-search-glass")).not.toBeNull();
      for (const [property, from] of [
        ["position", "absolute"],
        ["pointer-events", "pointer-events-none"],
        ["color", "text-muted-foreground"],
      ] as const)
        expect(partCascaded(glass, property), property).toBe(
          drawn("toolbar-search-glass", from, property),
        );
      // At the well's lit middle, below the box's (the base reads the token with its fallback).
      expect(partCascaded(glass, "top")).toMatch(
        /^calc\(50% \+ var\(--orz-sunken-centre[,)]/,
      );
      expect(partCascaded(glass, "translate")).toBe("0 -50%");
      expect(partCascaded(glass, "inset-inline-start")).toBe(
        drawn(
          "toolbar-search-glass",
          size === "xs" ? "start-2" : "start-2.5",
          "inset-inline-start",
        ),
      );
      expect(partCascaded(glass, "inset-inline-start", TOUCH)).toBe(
        drawn("toolbar-search-glass", "start-2.5", "inset-inline-start"),
      );
      // As small as an xs command's icon, and on touch a field's own.
      expect(drawnIconSize(glass)).toBe(size === "xs" ? "size-3" : "size-4");
      expect(drawnIconSize(glass, { touch: true })).toBe("size-4");
    },
  );

  it.each(SIZES)(
    "lays the clear button over a %s bar's field at its end, still while held",
    async (size) => {
      const { clear } = await search(size);
      const button = clear as HTMLElement;
      expect(readPart(button, "toolbar-search-clear")).not.toBeNull();
      expect(readPart(button, "field-button")).not.toBeNull();
      for (const active of [false, true]) {
        const looks = { active };
        expect(buttonCascaded(button, "position", looks)).toBe("absolute");
        expect(buttonCascaded(button, "top", looks)).toBe(
          drawnBy("top-1/2", "top"),
        );
        expect(buttonCascaded(button, "inset-inline-end", looks)).toBe(
          drawnBy("end-1", "inset-inline-end"),
        );
        expect(buttonCascaded(button, "--tw-translate-y", looks)).toBe(
          drawnBy("-translate-y-1/2", "--tw-translate-y"),
        );
      }
      const icon = button.querySelector("svg") as Element;
      expect(partCascaded(icon, "--tw-translate-y")).toBe(
        "var(--orz-sunken-centre)",
      );
      // In an xs field as tall as its inside, which an `icon-xs` button would overflow; on touch
      // an xs button in any field, the xs bar's written back over its own size. The button's own
      // is its base's, which has the token's value for a page without theme.css.
      const own = "var(--orz-spacing-control-xs, 1.375rem)";
      expect(buttonCascaded(button, "height")).toBe(
        size === "xs"
          ? drawnBy("size-[calc(var(--orz-spacing-control-xs)-2px)]", "height")
          : own,
      );
      const touch = partDeclaration(button, "height", TOUCH);
      expect(touch?.value).toBe(
        size === "xs" ? drawnBy("size-control-xs", "height") : own,
      );
      expect(touch?.layer).toBe(size === "xs" ? "orz.context" : "orz.base");
    },
  );
});

describe("Toolbar on a frame's lid in an intent", () => {
  // A name written in the foreground inside the item's text takes the text's colour, the lid's
  // ink (the frame-bar's intent, css/frame.css).
  it("hands an item's words their colour as the foreground", () => {
    const text = (intent?: "success" | "warning" | "danger") =>
      bare(
        "toolbar-item-text",
        {},
        {},
        bare("toolbar-item", {}, {}, bare("frame-bar", { intent })),
      );
    for (const intent of ["success", "warning", "danger"] as const)
      expect(partCascaded(text(intent), "--orz-foreground"), intent).toBe(
        "currentColor",
      );
    expect(partCascaded(text(), "--orz-foreground")).toBeUndefined();
  });
});
