import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { Frame, FrameBar, frameBarClass } from "../src/components/frame.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarGroup,
  ToolbarItem,
} from "../src/components/toolbar.tsx";
import { CONTRACT } from "../src/contract.ts";
import { readPart, sel } from "../src/names/index.ts";
import { buttonCascaded, buttonDeclaration } from "./button-css.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

const classes = (el: Element | null) => el?.className.split(/\s+/) ?? [];

/** Each property the frame's look draws, as the classes it was written in draw it. */
function looks(el: Element, rows: readonly (readonly [string, string])[]) {
  for (const [property, from] of rows)
    expect(partCascaded(el, property), property).toBe(
      drawn("frame", from, property),
    );
}

/** A raised frame's own fill, edge and lift. */
const RAISED = [
  ["border-radius", "rounded-frame"],
  ["background-color", "bg-card"],
  ["--tw-ring-shadow", "ring-1"],
  ["--tw-ring-color", "ring-border"],
  ["--tw-shadow", "shadow-lift"],
  ["--orz-background", "[--orz-background:var(--orz-card)]"],
] as const;
/** The strip a tab list stands in, which draws its band or its rule. */
const strip = (list: Element) => list.closest("[data-slot=tabs-strip]");

/** Each property a frame's lid or foot draws, as the classes it was written in draw it. */
function bars(
  el: Element,
  rows: readonly (readonly [string, string])[],
  touch = false,
) {
  for (const [property, from] of rows)
    expect(partCascaded(el, property, { touch }), property).toBe(
      drawn("frame-bar", from, property, { touch }),
    );
}

/** The band's colour, a key's stepped from the frame's card. */
const KEY_BAND =
  "[--orz-frame-band:oklch(from_var(--orz-card)_calc(l_+_var(--orz-step-key))_var(--orz-ground-c,c)_var(--orz-ground-h,h))]";

/** A lid's band: a raised grey band, its words quiet, a row tall. */
const BAND = [
  ["border-bottom-color", "border-border"],
  ["background-color", "bg-key"],
  ["font-size", "text-ui-sm"],
  ["color", "text-muted-foreground"],
  ["--tw-shadow", "shadow-lid"],
  ["user-select", "select-none"],
  ["min-height", "min-h-row"],
  ["--orz-frame-band", KEY_BAND],
] as const;

/** The row a bar's parts stand in, the bar's own child. */
const rowOf = (bar: Element) =>
  bar.querySelector(":scope > [data-slot=toolbar-row]") as Element;

describe("Frame", () => {
  it("draws the card's colour in the hairline rule, lifted, handing the card down as the ground", () => {
    render(
      <Frame data-testid="frame" className="marked">
        body
      </Frame>,
    );
    const frame = screen.getByTestId("frame");
    expect(frame.dataset.slot).toBe("frame");
    expect(readPart(frame, "frame")).toEqual({});
    expect(classes(frame)).toContain("marked");
    looks(frame, RAISED);
    expect(frame.hasAttribute("data-inset")).toBe(false);
  });

  // A hidden overflow would make it a scroll container that never scrolls:
  // a sticky part inside would stick to it rather than to the page.
  it("clips what it holds without being a scroller, keeping its margins inside", () => {
    render(
      <>
        <Frame data-testid="raised" />
        <Frame inset data-testid="inset" />
      </>,
    );
    for (const id of ["raised", "inset"]) {
      const frame = screen.getByTestId(id);
      looks(frame, [
        ["overflow", "overflow-clip"],
        ["display", "flow-root"],
      ]);
      expect(partCascaded(frame, "overflow"), id).not.toBe(
        drawn("frame", "overflow-hidden", "overflow"),
      );
    }
  });

  it("takes a caller's display and overflow over its own", () => {
    render(
      <>
        <Frame data-testid="flex" className="flex flex-col" />
        <Frame
          data-testid="resized"
          inset
          className="resize-x overflow-hidden"
        />
      </>,
    );
    const flex = screen.getByTestId("flex");
    expect(partDeclaration(flex, "display")?.layer).toBe("utilities");
    expect(partCascaded(flex, "display")).toBe(
      drawn("frame", "flex", "display"),
    );
    const resized = screen.getByTestId("resized");
    expect(partDeclaration(resized, "overflow")?.layer).toBe("utilities");
    expect(partCascaded(resized, "overflow")).toBe(
      drawn("frame", "overflow-hidden", "overflow"),
    );
  });

  it("sets an inset sample on a quiet ground, edged and not lifted", () => {
    render(
      <Frame inset data-testid="frame">
        sample
      </Frame>,
    );
    const frame = screen.getByTestId("frame");
    expect(frame.hasAttribute("data-inset")).toBe(true);
    looks(frame, [
      ["border-radius", "rounded-frame"],
      ["border-width", "border"],
      ["background-color", "bg-muted/40"],
    ]);
    expect(partCascaded(frame, "--tw-shadow")).toBeUndefined();
    expect(partCascaded(frame, "--tw-ring-shadow")).toBeUndefined();
    // A sample hands down no ground of its own.
    expect(partCascaded(frame, "--orz-background")).toBeUndefined();
  });

  it("is the caller's element with asChild", () => {
    render(
      <>
        <Frame asChild>
          <article aria-label="Comment">body</article>
        </Frame>
        <Frame asChild>
          <section aria-label="Grid" className="grid">
            body
          </section>
        </Frame>
      </>,
    );
    const article = screen.getByRole("article", { name: "Comment" });
    expect(article.dataset.slot).toBe("frame");
    looks(article, [
      ["--tw-ring-color", "ring-border"],
      ["overflow", "overflow-clip"],
      ["display", "flow-root"],
    ]);
    // The frame's display weighs nothing: the element's own wins over it, as
    // another part's look would (a Pane's grid).
    expect(partDeclaration(article, "display")?.weight).toEqual([0, 0, 0]);
    const section = screen.getByRole("region", { name: "Grid" });
    expect(partCascaded(section, "display")).toBe(
      drawn("frame", "grid", "display"),
    );
  });

  it("takes a caller's data-slot", () => {
    const { container } = render(<Frame data-slot="content-frame" />);
    expect(container.querySelector("[data-slot=content-frame]")).not.toBeNull();
  });
});

describe("FrameBar", () => {
  it("is an xs toolbar drawn as a lit band, its light inside its box, whose commands step their keys from it", () => {
    render(
      <FrameBar aria-label="Comment">
        <ToolbarButton aria-label="Edit">E</ToolbarButton>
      </FrameBar>,
    );
    const bar = screen.getByRole("toolbar", { name: "Comment" });
    expect(bar.dataset.slot).toBe("frame-bar");
    expect(readPart(bar, "toolbar")?.size).toBe("xs");
    expect(readPart(bar, "frame-bar")).toEqual({ side: "top" });
    bars(bar, [["border-bottom-width", "border-b"], ...BAND]);
    bars(bar, [["min-height", "touch:min-h-touch"]], true);
    // What stands on it steps its keys from the band (`*:[--orz-card:…]`).
    expect(partCascaded(rowOf(bar), "--orz-card")).toBe(
      "var(--orz-frame-band)",
    );
  });

  it("works the band out with a valid calc(), spaces round its +", () => {
    for (const side of ["top", "bottom"] as const) {
      render(<FrameBar side={side} aria-label={side} />);
      const bar = screen.getByRole("toolbar", { name: side });
      expect(partCascaded(bar, "--orz-frame-band"), side).toContain(
        "calc(l + var(--orz-step-key))",
      );
    }
  });

  it("rules its foot off along its top rather than its foot", () => {
    render(<FrameBar side="bottom" aria-label="Reply" />);
    const bar = screen.getByRole("toolbar", { name: "Reply" });
    expect(readPart(bar, "frame-bar")).toEqual({ side: "bottom" });
    bars(bar, [["border-top-width", "border-t"]]);
    expect(partCascaded(bar, "border-bottom-width")).not.toBe(
      drawn("frame-bar", "border-b", "border-bottom-width"),
    );
  });

  it("keeps its part where a caller names its slot", () => {
    render(<FrameBar data-slot="content-header" aria-label="a.md" />);
    const bar = screen.getByRole("toolbar", { name: "a.md" });
    expect(bar.dataset.slot).toBe("content-header");
    expect(readPart(bar, "frame-bar")).toEqual({ side: "top" });
    bars(bar, BAND);
  });

  it("is the same band as a strip that is not a toolbar, which keeps its own room", () => {
    render(
      <>
        <FrameBar aria-label="Lid" />
        <button type="button" className={frameBarClass("bottom")}>
          Show all
        </button>
      </>,
    );
    const bar = screen.getByRole("toolbar", { name: "Lid" });
    const cut = screen.getByRole("button", { name: "Show all" });
    expect(readPart(cut, "frame-bar")).toEqual({ side: "bottom" });
    for (const touch of [false, true])
      for (const property of [
        "background-color",
        "border-top-color",
        "color",
        "font-size",
        "--tw-shadow",
        "user-select",
        "min-height",
        "--orz-frame-band",
      ])
        expect(partCascaded(cut, property, { touch }), property).toBe(
          partCascaded(bar, property, { touch }),
        );
    bars(cut, [["border-top-width", "border-t"]]);
    // A FrameBar's padding is its toolbar's: a strip of its own lays itself out.
    bars(bar, [
      ["padding-top", "py-0.5"],
      ["padding-bottom", "py-0.5"],
      ["padding-right", "pr-1"],
      ["padding-left", "pl-2"],
    ]);
    for (const side of ["top", "right", "bottom", "left"])
      expect(partCascaded(cut, `padding-${side}`), side).toBeUndefined();
  });
});

/** A frame in `intent` with a lid holding a command of each kind, and a foot. */
function inIntent(intent: "success" | "warning" | "danger" | undefined) {
  render(
    <Frame intent={intent} data-testid="frame">
      <FrameBar aria-label="Lid">
        <ToolbarButton aria-label="Copy">C</ToolbarButton>
        <ToolbarItem>
          <ToolbarFocusable>
            <Button variant="outline" size="sm">
              Open log
            </Button>
          </ToolbarFocusable>
        </ToolbarItem>
        <ToolbarItem>
          <ToolbarFocusable>
            <Button size="sm">Retry</Button>
          </ToolbarFocusable>
        </ToolbarItem>
      </FrameBar>
      <Frame data-testid="inner">
        <FrameBar aria-label="Inner lid" />
      </Frame>
      <FrameBar side="bottom" aria-label="Foot" />
    </Frame>,
  );
  return {
    frame: screen.getByTestId("frame"),
    lid: screen.getByRole("toolbar", { name: "Lid" }),
    foot: screen.getByRole("toolbar", { name: "Foot" }),
    inner: screen.getByTestId("inner"),
    innerLid: screen.getByRole("toolbar", { name: "Inner lid" }),
  };
}

/** A lid's or a foot's tint in the frame's status colour, its words in the colour's ink. */
const TINT = [
  ["border-top-color", "border-intent-edge"],
  ["background-color", "bg-intent-tint"],
  ["color", "text-intent-ink"],
  [
    "--orz-frame-band",
    "[--orz-frame-band:color-mix(in_oklab,var(--orz-intent)_var(--orz-share-tint),var(--orz-card))]",
  ],
  [
    "--orz-muted-foreground",
    "[--orz-muted-foreground:oklch(from_color-mix(in_oklab,var(--orz-intent),var(--orz-foreground)_35%)_clamp(var(--orz-tint-ink-least),l,var(--orz-tint-ink-most))_c_h)]",
  ],
] as const;

describe("Frame in an intent", () => {
  it("edges itself in the status colour and lays what it holds on a wash of it, handed down as the ground", () => {
    const { frame } = inIntent("warning");
    expect(readPart(frame, "frame")).toEqual({ intent: "warning" });
    looks(frame, [
      ["--orz-intent", "[--orz-intent:var(--orz-warning)]"],
      ["--tw-ring-shadow", "ring-1"],
      ["--tw-ring-color", "ring-intent-edge"],
      ["background-color", "bg-intent-wash"],
      [
        "--orz-background",
        "[--orz-background:color-mix(in_oklab,var(--orz-intent)_var(--orz-share-wash),var(--orz-card))]",
      ],
      ["--tw-shadow", "shadow-lift"],
    ]);
    for (const [property, from] of [
      ["--tw-ring-color", "ring-border"],
      ["background-color", "bg-card"],
      ["--orz-background", "[--orz-background:var(--orz-card)]"],
    ] as const)
      expect(partCascaded(frame, property), property).not.toBe(
        drawn("frame", from, property),
      );
  });

  it("draws danger in the palette's destructive", () => {
    const { frame } = inIntent("danger");
    expect(partCascaded(frame, "--orz-intent")).toBe(
      drawn("frame", "[--orz-intent:var(--orz-destructive)]", "--orz-intent"),
    );
  });

  it("edges an inset sample in it too", () => {
    render(<Frame inset intent="warning" data-testid="sample" />);
    const sample = screen.getByTestId("sample");
    looks(sample, [
      ["border-width", "border"],
      ["border-color", "border-intent-edge"],
      ["background-color", "bg-intent-wash"],
    ]);
    expect(partCascaded(sample, "background-color")).not.toBe(
      drawn("frame", "bg-muted/40", "background-color"),
    );
    // Nor the raised form's ground or lift.
    expect(partCascaded(sample, "--orz-background")).toBeUndefined();
    expect(partCascaded(sample, "--tw-shadow")).toBeUndefined();
  });

  it("draws none of it without one", () => {
    const { frame, lid, foot } = inIntent(undefined);
    expect(readPart(frame, "frame")).toEqual({});
    expect(partCascaded(frame, "--orz-intent")).toBeUndefined();
    for (const el of [frame, lid, foot]) {
      expect(el.className).not.toContain("intent");
    }
    expect(readPart(lid, "frame-bar")).toEqual({ side: "top" });
    expect(readPart(foot, "frame-bar")).toEqual({ side: "bottom" });
  });

  it("tints its lid and its foot, their words in the ink, the band stepped from the tint", () => {
    const { lid, foot } = inIntent("warning");
    for (const bar of [lid, foot]) {
      expect(readPart(bar, "frame-bar")?.intent).toBe("warning");
      // The bar's own colour, whatever frame it stands in.
      expect(partCascaded(bar, "--orz-intent")).toBe(
        drawn("frame-bar", "[--orz-intent:var(--orz-warning)]", "--orz-intent"),
      );
      bars(bar, TINT);
      for (const [property, from] of [
        ["background-color", "bg-key"],
        ["color", "text-muted-foreground"],
        ["--orz-frame-band", KEY_BAND],
      ] as const)
        expect(partCascaded(bar, property), property).not.toBe(
          drawn("frame-bar", from, property),
        );
      expect(partCascaded(rowOf(bar), "--orz-card")).toBe(
        "var(--orz-frame-band)",
      );
    }
  });

  it("gives its flat and outline commands the foreground and leaves a default button its own", () => {
    const { lid } = inIntent("danger");
    const foreground = drawn("button", "text-foreground", "color");
    const copy = screen.getByRole("button", { name: "Copy" });
    const open = screen.getByRole("button", { name: "Open log" });
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(buttonCascaded(copy, "color")).toBe(foreground);
    expect(buttonCascaded(open, "color")).toBe(foreground);
    expect(buttonCascaded(retry, "color")).not.toBe(foreground);
    expect(lid.contains(retry)).toBe(true);
    // bg-primary, from the Button's CSS.
    expect(buttonCascaded(retry, "background-color")).toBe(
      "var(--orz-primary)",
    );
  });

  it("leaves a flat command with an intent of its own its colour", () => {
    render(
      <Frame intent="danger">
        <FrameBar aria-label="Lid">
          <ToolbarButton intent="success" aria-label="Approve">
            A
          </ToolbarButton>
        </FrameBar>
      </Frame>,
    );
    const approve = screen.getByRole("button", { name: "Approve" });
    expect(readPart(approve, "button")?.variant).toBe("ghost");
    expect(buttonCascaded(approve, "color")).toBe(
      drawn("button", "text-(--orz-button-ink)", "color"),
    );
  });

  // Two rules in orz.context from two files meet on a toggle held on in an intent's lid: the lid's
  // weighs nothing, so the toggle's own wins by weight, not by which file came last.
  it("leaves a toggle held on in its lid to the toggle's own look", () => {
    render(
      <Frame intent="warning">
        <FrameBar aria-label="Lid">
          <ToolbarGroup label="View" selection="single" defaultValue="list">
            <ToolbarButton value="list" aria-label="List">
              L
            </ToolbarButton>
            <ToolbarButton value="grid" aria-label="Grid">
              G
            </ToolbarButton>
          </ToolbarGroup>
        </FrameBar>
      </Frame>,
    );
    const on = screen.getByRole("radio", { name: "List" });
    const off = screen.getByRole("radio", { name: "Grid" });
    expect(on.getAttribute("data-state")).toBe("on");
    const lid = buttonDeclaration(off, "color");
    expect(lid?.selector).toContain("frame-bar--intent");
    // Less than one class: no other file's rule on a command ties with it.
    expect(lid?.weight.slice(0, 2)).toEqual([0, 0]);
    const held = buttonDeclaration(on, "color");
    expect(held?.layer).toBe("orz.context");
    expect(held?.selector).not.toContain("frame-bar--intent");
  });

  it("leaves a frame inside it, and that frame's lid, as they were", () => {
    const { inner, innerLid } = inIntent("danger");
    expect(readPart(inner, "frame")).toEqual({});
    looks(inner, RAISED);
    expect(readPart(innerLid, "frame-bar")).toEqual({ side: "top" });
    bars(innerLid, BAND);
  });

  it("takes the intents a card takes, and its bars the frame's", () => {
    expect(CONTRACT.frame.intent.values).toEqual(CONTRACT.card.intent.values);
    expect(CONTRACT["frame-bar"].intent.values).toEqual(
      CONTRACT.frame.intent.values,
    );
  });

  it("leaves a FrameBar outside any frame as it was", () => {
    render(<FrameBar aria-label="Alone" />);
    const bar = screen.getByRole("toolbar", { name: "Alone" });
    expect(readPart(bar, "frame-bar")).toEqual({ side: "top" });
    expect(bar.className).not.toContain("intent");
    bars(bar, BAND);
  });
});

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

describe("Tabs on a Frame", () => {
  it("draws a framed set as a Frame, its strip on the frame's lid", () => {
    render(
      <Tabs variant="framed" defaultValue="a" data-testid="tabs">
        <FrameBar aria-label="Views">
          <TabsList>
            <TabsTrigger value="a">Preview</TabsTrigger>
            <TabsTrigger value="b">Code</TabsTrigger>
          </TabsList>
        </FrameBar>
        <TabsContent value="a">panel</TabsContent>
      </Tabs>,
    );
    const set = screen.getByTestId("tabs");
    expect(set.dataset.slot).toBe("tabs");
    expect(readPart(set, "tabs")?.variant).toBe("framed");
    expect(readPart(set, "frame")).toEqual({});
    looks(set, [
      ["--tw-ring-color", "ring-border"],
      ["background-color", "bg-card"],
      ["gap", "gap-0"],
    ]);
    // A column of its strip and panels, though a frame is a flow root: the set's display wins
    // over the frame's, which weighs nothing.
    expect(partCascaded(set, "display")).toBe("flex");
    expect(partCascaded(set, "flex-direction")).toBe("column");
    const list = screen.getByRole("tablist");
    expect(list.closest(sel("orz-frame-bar"))).not.toBeNull();
    // On the bar the band is the bar's: the strip stands in it at its full
    // height, and draws no band, edge or fill of its own.
    expect(readPart(list, "tabs-list")?.variant).toBe("default");
    const band = strip(list) as Element;
    tabLooks(band, "tabs-strip", [
      ["margin-top", "-my-0.5"],
      ["margin-bottom", "-my-0.5"],
      ["align-self", "self-stretch"],
    ]);
    for (const property of [
      "border-bottom-width",
      "border-top-width",
      "background-color",
      "box-shadow",
      "border-radius",
    ])
      expect(partCascaded(band, property), property).toBeUndefined();
    // The panel runs square to the frame's edges, its ring drawn round it.
    const panel = screen.getByRole("tabpanel");
    expect(partCascaded(panel, "border-radius")).toBe(
      drawn("tabs-content", "rounded-none", "border-radius"),
    );
    expect(partCascaded(panel, "outline-offset", { focusVisible: true })).toBe(
      drawn("tabs-content", "focus-visible:focus-ring", "outline-offset", {
        focusVisible: true,
      }),
    );
  });

  it("cuts the current tab out of the frame's bar into the panel's ground, in the frame's hairline", () => {
    render(
      <Tabs variant="framed" defaultValue="a">
        <FrameBar aria-label="Views">
          <TabsList>
            <TabsTrigger value="a">Current</TabsTrigger>
            <TabsTrigger value="b">Other</TabsTrigger>
          </TabsList>
        </FrameBar>
      </Tabs>,
    );
    expect(readPart(screen.getByRole("tablist"), "tabs-list")?.variant).toBe(
      "default",
    );
    const tab = screen.getByRole("tab", { name: "Current" });
    expect(tab.hasAttribute("data-current")).toBe(true);
    tabLooks(tab, "tabs-trigger", [
      ["border-left-width", "border-x"],
      ["border-right-width", "border-x"],
      ["margin-bottom", "-mb-px"],
      ["border-left-color", "border-border"],
      ["border-right-color", "border-border"],
      ["background-color", "bg-background"],
      ["font-weight", "font-semibold"],
    ]);
    expect(partCascaded(tab, "box-shadow")).toBeUndefined();
    // Each other tab keeps the edges' width, in no colour, so none moves.
    const other = screen.getByRole("tab", { name: "Other" });
    tabLooks(other, "tabs-trigger", [
      ["border-left-width", "border-x"],
      ["border-left-color", "border-transparent"],
      ["font-weight", "font-medium"],
    ]);
    expect(partCascaded(other, "background-color")).toBeUndefined();
  });

  // A band whose current tab is cut out into the page, with no panel under it, reads as a tab
  // with nothing to show.
  it("draws a strip off a frame's lid as a line, whatever it asks for", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList>
          <TabsTrigger value="a">Current</TabsTrigger>
        </TabsList>
        <TabsContent value="a">panel</TabsContent>
      </Tabs>,
    );
    const list = screen.getByRole("tablist");
    expect(readPart(list, "tabs-list")?.variant).toBe("line");
    const line = strip(list) as Element;
    tabLooks(line, "tabs-strip", [["border-bottom-width", "border-b"]]);
    expect(partCascaded(line, "background-color")).toBeUndefined();
    const tab = screen.getByRole("tab");
    tabLooks(tab, "tabs-trigger", [["box-shadow", "tab-line-cue"]]);
    expect(partCascaded(tab, "border-left-color")).toBeUndefined();
  });

  it("leaves a line's tabs underlined, with no band", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList variant="line">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    const line = strip(screen.getByRole("tablist")) as Element;
    expect(partCascaded(line, "background-color")).toBeUndefined();
    const tab = screen.getByRole("tab");
    tabLooks(tab, "tabs-trigger", [["box-shadow", "tab-line-cue"]]);
    expect(partCascaded(tab, "border-left-color")).toBeUndefined();
  });

  it("draws a line on a frame's bar when asked", () => {
    render(
      <Tabs variant="framed" defaultValue="a">
        <FrameBar aria-label="Views">
          <TabsList variant="line">
            <TabsTrigger value="a">A</TabsTrigger>
          </TabsList>
        </FrameBar>
      </Tabs>,
    );
    const list = screen.getByRole("tablist");
    expect(readPart(list, "tabs-list")?.variant).toBe("line");
    const line = strip(list) as Element;
    tabLooks(screen.getByRole("tab"), "tabs-trigger", [
      ["box-shadow", "tab-line-cue"],
    ]);
    // It lays its rule on the bar's, and draws none of its own there.
    tabLooks(line, "tabs-strip", [
      ["border-bottom-width", "border-b-0"],
      ["margin-bottom", "-mb-px"],
    ]);
  });
});
