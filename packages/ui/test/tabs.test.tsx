import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FrameBar } from "../src/components/frame.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { Toolbar, ToolbarButton } from "../src/components/toolbar.tsx";
import { type PartInput, partClass, readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000, "tabs-strip");
});
const made: Element[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  layout.restore();
});

const settle = () => act(async () => {});
const TOUCH = { touch: true } as const;

const VIEWS = ["List", "Board", "Insights", "Settings"];

/** List 28, Board 35, Insights 56, Settings 56: 175 in all; the ⋯ 16. */
function Views({
  value,
  disabled,
  variant,
}: {
  value?: string;
  disabled?: string;
  variant?: "pane";
}) {
  return (
    <Tabs variant={variant} defaultValue={value ?? "board"}>
      <TabsList aria-label="Views">
        {VIEWS.map((name) => (
          <TabsTrigger
            key={name}
            value={name.toLowerCase()}
            disabled={name === disabled}
          >
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {VIEWS.map((name) => (
        <TabsContent key={name} value={name.toLowerCase()}>
          The {name.toLowerCase()} panel.
        </TabsContent>
      ))}
    </Tabs>
  );
}

// A folded tab is aria-hidden, which leaves it no accessible name to find it by.
const tab = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=tabs-trigger]")].find(
    (el) => el.textContent === name,
  ) as HTMLElement;
const folded = (name: string) => tab(name).hasAttribute("data-overflowed");
/** Its words end in an ellipsis, as the look draws words cut short. */
const cutShort = (name: string) => {
  const words = tab(name).querySelector("[data-slot=tabs-trigger-text]");
  return words !== null && partCascaded(words, "text-overflow") === "ellipsis";
};
const more = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=tabs-overflow-trigger]",
  ) as HTMLElement;

async function openMore() {
  fireEvent.keyDown(more(), { key: "Enter" });
  await settle();
  return [
    ...document.querySelectorAll<HTMLElement>(
      "[role=menu] [role=menuitemradio]",
    ),
  ];
}

/** An element of `part`, with `input`'s modifiers and `attributes`, under `parent` or the page. */
function bare<P extends "tabs-strip" | "tabs-list" | "tabs-trigger">(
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

describe("TabsList short of room", () => {
  it("folds the tabs that do not fit into the ⋯, from the end, and brings them back", async () => {
    render(<Views />);
    await settle();
    expect(more()).toHaveProperty("inert", true);
    // Settings out leaves 119 and 16; Insights too, 63 and 16.
    await layout.resize(120);
    expect(VIEWS.map(folded)).toEqual([false, false, true, true]);
    expect(tab("Settings")).toHaveProperty("inert", true);
    expect(tab("Settings").getAttribute("aria-hidden")).toBe("true");
    expect(more()).toHaveProperty("inert", false);
    expect(more().getAttribute("aria-label")).toBe("More tabs");
    await layout.resize(1000);
    expect(VIEWS.map(folded)).toEqual([false, false, false, false]);
    expect(more()).toHaveProperty("inert", true);
  });

  it("keeps every tab reachable: the folded ones are choices in the ⋯", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const items = await openMore();
    expect(items.map((item) => item.textContent)).toEqual([
      "Insights",
      "Settings",
    ]);
    expect(items.map((item) => item.getAttribute("aria-checked"))).toEqual([
      "false",
      "false",
    ]);
  });

  it("makes a tab picked in the ⋯ current, its panel shown, and brings it back to the strip", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const [, settings] = await openMore();
    fireEvent.click(settings as HTMLElement);
    await settle();
    expect(screen.getByText("The settings panel.")).toBeTruthy();
    expect(tab("Settings").getAttribute("aria-selected")).toBe("true");
    // The current one stays: Board then Insights fold instead.
    expect(VIEWS.map(folded)).toEqual([false, true, true, false]);
  });

  it("hands the focus the ⋯ held to the current tab once nothing is folded, choosing none", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    act(() => more().focus());
    await layout.resize(1000);
    expect(document.activeElement).toBe(tab("Board"));
    expect(screen.getByText("The board panel.")).toBeTruthy();
  });

  it("cuts the current tab's words short before it folds, and then the ⋯ wears the current mark", async () => {
    render(<Views value="settings" />);
    await settle();
    expect(cutShort("Settings")).toBe(false);
    // Settings cut to two letters and an ellipsis, beside the ⋯, fits.
    await layout.resize(50);
    expect(VIEWS.map(folded)).toEqual([true, true, true, false]);
    expect(cutShort("Settings")).toBe(true);
    expect(more().hasAttribute("data-current")).toBe(false);
    expect(partCascaded(more(), "box-shadow")).toBeUndefined();
    await layout.resize(16);
    expect(folded("Settings")).toBe(true);
    expect(more().hasAttribute("data-current")).toBe(true);
    // Drawn as the line's current tab, beside the list whose variant it reads.
    expect(partCascaded(more(), "box-shadow")).toBe(
      drawn("tabs-overflow-trigger", "tab-line-cue", "box-shadow"),
    );
    expect(more().getAttribute("aria-label")).toBe(
      "More tabs (current: Settings)",
    );
    const items = await openMore();
    expect(
      items.find((item) => item.textContent === "Settings")?.dataset.state,
    ).toBe("checked");
  });

  // The store reads how much the cut words hold from what they clip, so the clip stays with the
  // look off; the ellipsis is the look's.
  it("gives up the cut tab's width down to its words', which clip on one line, but not past the touch spacing on touch", async () => {
    render(<Views value="settings" />);
    await settle();
    await layout.resize(50);
    const cut = tab("Settings");
    expect(cut.hasAttribute("data-cut")).toBe(true);
    expect(partCascaded(cut, "min-width")).toBe("0");
    expect(partCascaded(cut, "flex-shrink")).toBe("1");
    expect(partCascaded(cut, "min-width", TOUCH)).toMatch(
      /^var\(--orz-spacing-touch\b/,
    );
    const words = cut.querySelector("[data-slot=tabs-trigger-text]") as Element;
    expect(words.hasAttribute("data-cut")).toBe(true);
    for (const [property, value, layer] of [
      ["min-width", "0", "orz.base"],
      ["overflow", "hidden", "orz.base"],
      ["white-space", "nowrap", "orz.base"],
      ["text-overflow", "ellipsis", "orz.default"],
    ] as const) {
      const won = partDeclaration(words, property);
      expect(won?.value, property).toBe(value);
      expect(won?.layer, property).toBe(layer);
    }
    // A tab not cut short keeps its width, and its words their own box.
    const whole = tab("List");
    expect(whole.hasAttribute("data-cut")).toBe(false);
    expect(partCascaded(whole, "flex-shrink")).toBe("0");
    const own = whole.querySelector("[data-slot=tabs-trigger-text]") as Element;
    expect(own.hasAttribute("data-cut")).toBe(false);
    expect(partCascaded(own, "text-overflow")).toBeUndefined();
  });

  it("keeps a disabled tab disabled in the ⋯", async () => {
    render(<Views disabled="Settings" />);
    await settle();
    await layout.resize(120);
    const items = await openMore();
    expect(
      items.map((item) => [
        item.textContent,
        item.hasAttribute("data-disabled"),
      ]),
    ).toEqual([
      ["Insights", false],
      ["Settings", true],
    ]);
  });

  it("leaves the tab list holding its tabs alone, the ⋯ beside it", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const list = screen.getByRole("tablist", { name: "Views" });
    expect(within(list).queryAllByRole("button")).toEqual([]);
    expect(list.contains(more())).toBe(false);
    // The folded tabs are out of the tab list a screen reader reads.
    expect(
      within(list)
        .getAllByRole("tab")
        .map((each) => each.textContent),
    ).toEqual(["List", "Board"]);
  });

  it("draws the ⋯ as a tab, its ellipsis 16px, in the foreground while its menu is open", async () => {
    render(<Views />);
    await settle();
    await layout.resize(120);
    const icon = more().querySelector("svg") as Element;
    for (const side of ["width", "height"])
      expect(partCascaded(icon, side), side).toBe(
        drawn("tabs-overflow-trigger", "[&_svg]:size-4", side, {
          inside: "svg",
        }),
      );
    expect(partCascaded(more(), "padding-left")).toBe(
      drawn("tabs-overflow-trigger", "px-3", "padding-left"),
    );
    expect(partCascaded(more(), "color")).toBeUndefined();
    await openMore();
    expect(more().getAttribute("aria-expanded")).toBe("true");
    expect(partCascaded(more(), "color")).toBe(
      drawn("tabs-overflow-trigger", "text-foreground", "color"),
    );
  });
});

const stripOf = (list: Element) =>
  list.closest("[data-slot=tabs-strip]") as Element;

/** What a strip or a tab draws, as the classes it was written in draw it. */
function tabLooks(
  el: Element,
  part: "tabs-strip" | "tabs-trigger",
  rows: readonly (readonly [string, string])[],
) {
  for (const [property, from] of rows)
    expect(partCascaded(el, property), property).toBe(
      drawn(part, from, property),
    );
}

describe("TabsList's strip", () => {
  // The store measures the strip, so how wide it is follows the attributes TabsList writes from
  // it; each form is read here on a bare strip, as the attributes stand in each.
  it("is as wide as its tabs and cut off at its edge until it is measured, then as wide as they measured, down to its least", () => {
    const strip = (attributes: Record<string, string>) =>
      bare("tabs-strip", {}, attributes);
    const before = strip({});
    for (const [property, from] of [
      ["width", "w-fit"],
      ["max-width", "max-w-full"],
      ["min-width", "min-w-0"],
      ["overflow-x", "overflow-x-clip"],
    ] as const)
      expect(partCascaded(before, property), property).toBe(
        drawn("tabs-strip", from, property),
      );
    expect(partCascaded(before, "flex-grow")).toBeUndefined();
    const free = strip({ "data-measured": "" });
    expect(partCascaded(free, "width")).toMatch(/^var\(--orz-tabs-full,/);
    expect(partCascaded(free, "max-width")).toMatch(
      /^min\(var\(--orz-tabs-full,.*\), 100%\)$/,
    );
    expect(partCascaded(free, "min-width")).toMatch(
      /^min\(var\(--orz-tabs-least,.*\), 100%\)$/,
    );
    expect(partCascaded(free, "overflow-x")).toBeUndefined();
    // First claim on what is spare in a row, from nothing; in a column the width alone.
    expect(partCascaded(free, "flex-grow")).toBe("1000");
    expect(partCascaded(free, "flex-basis")).toBe("0");
    const column = strip({ "data-measured": "", "data-column": "" });
    expect(partCascaded(column, "width")).toMatch(/^var\(--orz-tabs-full,/);
    expect(partCascaded(column, "flex-grow")).toBeUndefined();
    expect(partCascaded(column, "flex-basis")).toBeUndefined();
    // On a toolbar's bar it grows into the room the bar leaves it, never past its tabs.
    const bar = strip({ "data-measured": "", "data-in-toolbar": "" });
    expect(partCascaded(bar, "width")).toBeUndefined();
    expect(partCascaded(bar, "min-width")).toBe("0");
    expect(partCascaded(bar, "max-width")).toMatch(/^var\(--orz-tabs-full,/);
    expect(partCascaded(bar, "flex-grow")).toBe("1000");
    expect(partCascaded(bar, "flex-basis")).toBe("0");
    for (const el of [before, free, bar]) {
      expect(partCascaded(el, "display")).toBe("flex");
      expect(partDeclaration(el, "display")?.layer).toBe("orz.base");
    }
  });

  it("marks what it has measured, and never a strip whose tabs run down", async () => {
    render(
      <>
        <Views />
        <Tabs orientation="vertical" defaultValue="a">
          <TabsList aria-label="Down">
            <TabsTrigger value="a">A</TabsTrigger>
          </TabsList>
        </Tabs>
      </>,
    );
    await settle();
    expect(
      stripOf(screen.getByRole("tablist", { name: "Views" })).hasAttribute(
        "data-measured",
      ),
    ).toBe(true);
    const down = stripOf(screen.getByRole("tablist", { name: "Down" }));
    expect(down.hasAttribute("data-measured")).toBe(false);
    expect(partCascaded(down, "overflow-x")).toBe("clip");
    expect(down.hasAttribute("data-in-toolbar")).toBe(false);
  });

  it("is one of a toolbar's parts on its bar, and a line there", async () => {
    render(
      <Tabs defaultValue="a">
        <Toolbar aria-label="Bar">
          <TabsList aria-label="Views">
            <TabsTrigger value="a">A</TabsTrigger>
          </TabsList>
          <ToolbarButton>Share</ToolbarButton>
        </Toolbar>
      </Tabs>,
    );
    await settle();
    const list = screen.getByRole("tablist", { name: "Views" });
    const strip = stripOf(list);
    expect(strip.hasAttribute("data-in-toolbar")).toBe(true);
    expect(strip.hasAttribute("data-pane")).toBe(false);
    expect(readPart(list, "tabs-list")?.variant).toBe("line");
    tabLooks(strip, "tabs-strip", [
      ["border-bottom-width", "border-b"],
      ["margin-bottom", "-mb-px"],
    ]);
  });

  it("lets nothing in the tab list transition in the frame a new layout is drawn in", () => {
    const trigger = (relayout: boolean) =>
      bare(
        "tabs-trigger",
        {},
        {},
        bare("tabs-list", {}, relayout ? { "data-relayout": "" } : {}),
      );
    expect(partCascaded(trigger(true), "transition-property")).toBe("none");
    expect(partCascaded(trigger(false), "transition-property")).toBe(
      drawn("tabs-trigger", "transition-colors", "transition-property"),
    );
  });
});

describe("Tabs filling a pane", () => {
  it("fills the rest of its column, its strip a line across the whole row with its panel flush under it", async () => {
    render(
      <Tabs variant="pane" defaultValue="a" data-testid="tabs">
        <TabsList aria-label="Views">
          <TabsTrigger value="a">A</TabsTrigger>
          <TabsTrigger value="b">B</TabsTrigger>
        </TabsList>
        <TabsContent value="a">panel</TabsContent>
      </Tabs>,
    );
    await settle();
    const set = screen.getByTestId("tabs");
    expect(readPart(set, "tabs")?.variant).toBe("pane");
    expect(partCascaded(set, "min-height")).toBe(
      drawn("tabs", "min-h-0", "min-height"),
    );
    expect(partCascaded(set, "flex-grow")).toBe("1");
    expect(partCascaded(set, "gap")).toBe(drawn("tabs", "gap-0", "gap"));
    const list = screen.getByRole("tablist");
    const strip = stripOf(list);
    expect(readPart(list, "tabs-list")?.variant).toBe("line");
    expect(strip.hasAttribute("data-pane")).toBe(true);
    for (const [property, from] of [
      ["width", "w-full"],
      ["border-bottom-width", "border-b"],
      ["flex-shrink", "shrink-0"],
    ] as const)
      expect(partCascaded(strip, property), property).toBe(
        drawn("tabs-strip", from, property),
      );
    // Its rule is the only one there: it lays it on no bar's, and is not
    // sized to its tabs.
    expect(partCascaded(strip, "margin-bottom")).toBeUndefined();
    expect(partCascaded(strip, "width")).not.toMatch(/--orz-tabs-full/);
    const current = screen.getByRole("tab", { name: "A" });
    expect(current.hasAttribute("data-current")).toBe(true);
    expect(partCascaded(current, "box-shadow")).toBe(
      drawn("tabs-trigger", "tab-line-cue", "box-shadow"),
    );
    // Under its words on a masthead, which has no rule to press on (UI-522).
    expect(partCascaded(current, "background-image")).toBe(
      drawn("tabs-trigger", "tab-word-cue", "background-image"),
    );
    // Cut out of the pane's band into the panel's ground, edged at its sides; the other keeps
    // the edges' width, in no colour.
    expect(partCascaded(current, "background-color")).toBe(
      drawn("tabs-trigger", "bg-background", "background-color"),
    );
    expect(partCascaded(current, "border-left-color")).toBe(
      drawn("tabs-trigger", "border-border", "border-left-color"),
    );
    const other = screen.getByRole("tab", { name: "B" });
    expect(partCascaded(other, "border-left-width")).toBe("1px");
    expect(partCascaded(other, "border-left-color")).toBe(
      drawn("tabs-trigger", "border-transparent", "border-left-color"),
    );
    expect(partCascaded(other, "box-shadow")).toBeUndefined();
  });

  it("scrolls the current panel on its own, its ring drawn inside the pane's edges", () => {
    render(
      <Tabs variant="pane" defaultValue="a">
        <TabsList aria-label="Views">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">panel</TabsContent>
      </Tabs>,
    );
    const panel = screen.getByRole("tabpanel");
    for (const [property, from] of [
      ["min-height", "min-h-0"],
      ["flex-grow", "flex-1"],
      ["overflow-y", "overflow-y-auto"],
    ] as const)
      expect(partCascaded(panel, property), property).toBe(
        drawn("tabs-content", from, property),
      );
    const focused = { focusVisible: true } as const;
    expect(partCascaded(panel, "outline-offset", focused)).toBe(
      drawn(
        "tabs-content",
        "focus-visible:focus-ring-inset",
        "outline-offset",
        focused,
      ),
    );
    expect(partCascaded(panel, "outline-offset", focused)).not.toBe(
      drawn(
        "tabs-content",
        "focus-visible:focus-ring",
        "outline-offset",
        focused,
      ),
    );
    expect(partCascaded(panel, "border-radius")).toBeUndefined();
  });

  // Its panel fills what is left of the set and scrolls, which takes a set that is a column. With
  // the look off and the column in it, a pane that does not scroll itself cut the panel off.
  it("stays a column, its panel scrolling, with the look off", () => {
    const column = ["display", "flex-direction"] as const;
    const setOf = (variant?: "pane" | "framed") => {
      const { container, unmount } = render(
        <Tabs variant={variant} defaultValue="a">
          <TabsContent value="a">panel</TabsContent>
        </Tabs>,
      );
      const set = container.firstElementChild as Element;
      const won = column.map((property) => partDeclaration(set, property));
      unmount();
      return won;
    };
    const values = ["flex", "column"];
    expect(setOf("pane").map((each) => each?.value)).toEqual(values);
    expect(setOf("pane").map((each) => each?.layer)).toEqual([
      "orz.base",
      "orz.base",
    ]);
    // A framed set is a Frame too, whose look a base rule would lose to: its column stays the look's.
    for (const variant of [undefined, "framed"] as const) {
      expect(setOf(variant).map((each) => each?.value)).toEqual(values);
      expect(setOf(variant).map((each) => each?.layer)).toEqual([
        "orz.default",
        "orz.default",
      ]);
    }
  });

  it("folds its tabs against the pane's row as any strip does", async () => {
    render(<Views variant="pane" />);
    await settle();
    await layout.resize(120);
    expect(VIEWS.map(folded)).toEqual([false, false, true, true]);
    await layout.resize(1000);
    expect(VIEWS.map(folded)).toEqual([false, false, false, false]);
  });

  it("leaves a set nested in its panel a set of its own", () => {
    render(
      <Tabs variant="pane" defaultValue="a">
        <TabsList aria-label="Outer">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">
          <Tabs defaultValue="x">
            <TabsList aria-label="Inner">
              <TabsTrigger value="x">X</TabsTrigger>
            </TabsList>
            <TabsContent value="x">inner panel</TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>,
    );
    const inner = stripOf(screen.getByRole("tablist", { name: "Inner" }));
    expect(inner.hasAttribute("data-pane")).toBe(false);
    expect(partCascaded(inner, "width")).not.toBe(
      drawn("tabs-strip", "w-full", "width"),
    );
    expect(partCascaded(inner, "margin-bottom")).toBe(
      drawn("tabs-strip", "-mb-px", "margin-bottom"),
    );
    const tab = screen.getByRole("tab", { name: "X" });
    expect(partCascaded(tab, "background-color")).toBeUndefined();
    const panel = screen.getByText("inner panel");
    expect(partCascaded(panel, "overflow-y")).toBeUndefined();
    expect(partCascaded(panel, "min-height")).toBeUndefined();
    expect(partCascaded(panel, "border-radius")).toBe(
      drawn("tabs-content", "rounded-item", "border-radius"),
    );
    const focused = { focusVisible: true } as const;
    expect(partCascaded(panel, "outline-offset", focused)).toBe(
      drawn(
        "tabs-content",
        "focus-visible:focus-ring",
        "outline-offset",
        focused,
      ),
    );
    // The outer panel is still the pane's.
    const outer = screen.getByRole("tabpanel", { name: "A" });
    expect(partCascaded(outer, "overflow-y")).toBe("auto");
    expect(partCascaded(outer, "border-radius")).toBeUndefined();
  });

  // A panel reads the set it is in, however deep: the demo pages wrap theirs in a box of their
  // own, and a pane set in a default set's panel is the pane's.
  it("reaches its panels wrapped in a box, and a pane set's in another set's panel", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList aria-label="Outer">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
        <TabsContent value="a">
          outer panel
          <Tabs variant="pane" defaultValue="x">
            <TabsList aria-label="Inner">
              <TabsTrigger value="x">X</TabsTrigger>
            </TabsList>
            <div>
              <TabsContent value="x">inner panel</TabsContent>
            </div>
          </Tabs>
        </TabsContent>
      </Tabs>,
    );
    const inner = screen.getByText("inner panel");
    for (const [property, from] of [
      ["min-height", "min-h-0"],
      ["overflow-y", "overflow-y-auto"],
    ] as const)
      expect(partCascaded(inner, property), property).toBe(
        drawn("tabs-content", from, property),
      );
    expect(partCascaded(inner, "border-radius")).toBeUndefined();
    const outer = screen.getByRole("tabpanel", { name: "A" });
    expect(partCascaded(outer, "overflow-y")).toBeUndefined();
    expect(partCascaded(outer, "border-radius")).toBe(
      drawn("tabs-content", "rounded-item", "border-radius"),
    );
    expect(
      stripOf(screen.getByRole("tablist", { name: "Inner" })).hasAttribute(
        "data-pane",
      ),
    ).toBe(true);
  });

  // A strip reads the list it holds, a tab the list it stands in, the ⋯ the list beside it and a
  // panel its set, so a band's rules and a line's never reach the other set nested in a panel.
  it("keeps a line in a band's panel, and a band in a line's, each to its own look", () => {
    render(
      <>
        <Tabs variant="framed" defaultValue="a">
          <FrameBar aria-label="Band bar">
            <TabsList aria-label="Band">
              <TabsTrigger value="a">Band tab</TabsTrigger>
            </TabsList>
          </FrameBar>
          <TabsContent value="a">
            band panel
            <Tabs defaultValue="x">
              <TabsList aria-label="Line in band">
                <TabsTrigger value="x">Line tab in band</TabsTrigger>
              </TabsList>
              <TabsContent value="x">line panel in band</TabsContent>
            </Tabs>
          </TabsContent>
        </Tabs>
        <Tabs defaultValue="a">
          <TabsList aria-label="Line">
            <TabsTrigger value="a">Line tab</TabsTrigger>
          </TabsList>
          <TabsContent value="a">
            line panel
            <Tabs variant="framed" defaultValue="x">
              <FrameBar aria-label="Band in line bar">
                <TabsList aria-label="Band in line">
                  <TabsTrigger value="x">Band tab in line</TabsTrigger>
                </TabsList>
              </FrameBar>
              <TabsContent value="x">band panel in line</TabsContent>
            </Tabs>
          </TabsContent>
        </Tabs>
      </>,
    );
    const parts = (name: string) => {
      const list = screen.getByRole("tablist", { name });
      const strip = stripOf(list);
      return {
        list,
        strip,
        tab: within(list).getByRole("tab"),
        more: strip.querySelector(
          "[data-slot=tabs-overflow-trigger]",
        ) as Element,
      };
    };
    for (const name of ["Band", "Band in line"]) {
      const { list, strip, tab, more } = parts(name);
      expect(readPart(list, "tabs-list")?.variant, name).toBe("default");
      expect(partCascaded(strip, "margin-top"), name).toBe(
        drawn("tabs-strip", "-my-0.5", "margin-top"),
      );
      expect(partCascaded(strip, "border-bottom-width"), name).toBeUndefined();
      expect(tab.hasAttribute("data-current"), name).toBe(true);
      expect(partCascaded(tab, "background-color"), name).toBe(
        drawn("tabs-trigger", "bg-background", "background-color"),
      );
      expect(partCascaded(tab, "box-shadow"), name).toBeUndefined();
      for (const el of [tab, more]) {
        expect(partCascaded(el, "min-height"), name).toMatch(
          /^var\(--orz-spacing-row\b/,
        );
        expect(partCascaded(el, "min-height", { touch: true }), name).toMatch(
          /^var\(--orz-spacing-touch\b/,
        );
      }
      expect(partCascaded(more, "border-left-width"), name).toBe(
        drawn("tabs-overflow-trigger", "border-x", "border-left-width"),
      );
    }
    for (const name of ["Line in band", "Line"]) {
      const { list, strip, tab, more } = parts(name);
      expect(readPart(list, "tabs-list")?.variant, name).toBe("line");
      expect(partCascaded(strip, "border-bottom-width"), name).toBe(
        drawn("tabs-strip", "border-b", "border-bottom-width"),
      );
      expect(partCascaded(strip, "margin-top"), name).toBeUndefined();
      expect(tab.hasAttribute("data-current"), name).toBe(true);
      expect(partCascaded(tab, "box-shadow"), name).toBe(
        drawn("tabs-trigger", "tab-line-cue", "box-shadow"),
      );
      expect(partCascaded(tab, "background-color"), name).toBeUndefined();
      expect(partCascaded(tab, "border-left-width"), name).toBeUndefined();
      expect(partCascaded(tab, "min-height"), name).toMatch(
        /^var\(--orz-spacing-control\b/,
      );
      expect(partCascaded(more, "border-left-width"), name).toBeUndefined();
    }
    // A framed set's panel runs square, a default set's has the item's corners, whichever holds
    // the other.
    for (const panel of ["band panel", "band panel in line"])
      expect(
        partCascaded(screen.getByText(panel), "border-radius"),
        panel,
      ).toBe(drawn("tabs-content", "rounded-none", "border-radius"));
    for (const panel of ["line panel in band", "line panel"])
      expect(
        partCascaded(screen.getByText(panel), "border-radius"),
        panel,
      ).toBe(drawn("tabs-content", "rounded-item", "border-radius"));
  });
});
