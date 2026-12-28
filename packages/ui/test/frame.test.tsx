import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { Frame, FrameBar, frameBarClass } from "../src/components/frame.tsx";
import { MediaControls } from "../src/components/media-controls.tsx";
import { SelectButton } from "../src/components/select.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarGroup,
  ToolbarItem,
} from "../src/components/toolbar.tsx";
import { CONTRACT } from "../src/contract.ts";
import { readPart, sel } from "../src/names/index.ts";
import { buttonCascaded, buttonDeclaration } from "./button-css.ts";
import {
  drawn,
  partCascaded,
  partDeclaration,
  partPx,
  px,
} from "./part-css.ts";

const classes = (el: Element | null) => el?.className.split(/\s+/) ?? [];

/** Each property the frame's look draws, as the classes it was written in draw it. */
function looks(el: Element, rows: readonly (readonly [string, string])[]) {
  for (const [property, from] of rows)
    expect(partCascaded(el, property), property).toBe(
      drawn("frame", from, property),
    );
}

/** A raised frame's own block, and the groove round it. */
const RAISED = [
  ["background-color", "bg-card"],
  ["--orz-background", "[--orz-background:var(--orz-card)]"],
  ["border-top-width", "border-(length:--orz-spacing-lip)"],
  ["border-top-color", "border-transparent"],
] as const;
/** The floor of a groove, in the property a frame and its bars paint it from. */
const FLOOR = "--orz-frame-floor";
const PLAIN_FLOOR = "var(--orz-color-groove)";
const TINTED_FLOOR = "var(--orz-groove-tint)";
/** The strip a tab list stands in. */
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

/** A lid: the groove's floor, its words quiet, a row tall, with no rule. */
const BAND = [
  ["font-size", "text-ui-sm"],
  ["color", "text-muted-foreground"],
  ["user-select", "select-none"],
  ["min-height", "min-h-row"],
] as const;
function band(el: Element, touch = false) {
  bars(el, BAND, touch);
  expect(partCascaded(el, "background-color")).toBe(`var(${FLOOR})`);
  expect(partCascaded(el, FLOOR)).toBe(PLAIN_FLOOR);
  for (const side of ["top", "bottom"])
    expect(partCascaded(el, `border-${side}-width`)).toBeUndefined();
}

/** The row a bar's parts stand in, the bar's own child. */
const rowOf = (bar: Element) =>
  bar.querySelector(":scope > [data-slot=toolbar-row]") as Element;

describe("Frame", () => {
  it("draws a block in the card's colour in a groove, handing the card down as the ground", () => {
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
    expect(partCascaded(frame, FLOOR)).toBe(PLAIN_FLOOR);
    // The groove is under the border, the block's own colour kept off it: the clip of the last
    // layer is the colour's.
    expect(partCascaded(frame, "background-clip")).toMatch(/, padding-box$/);
    // Concentric: the block's corners are the frame's less the lip.
    expect(partCascaded(frame, "border-radius")).toBe(
      "calc(var(--orz-radius-frame) + var(--orz-spacing-lip))",
    );
  });

  // Between two of the screen's pixels each layer is rounded for itself: a corner that ended where a
  // strip begins left a line of the block's colour across it.
  it("runs the block's corners under the strips of the groove beside them", () => {
    render(<Frame data-testid="frame" />);
    const frame = screen.getByTestId("frame");
    const layers = (property: string) =>
      (partCascaded(frame, property) ?? "").replace(/\s+/g, " ").split(", ");
    const tile = "calc(var(--orz-radius-frame) + 1px)";
    expect(layers("background-size").slice(5, 9)).toEqual(
      Array(4).fill(`${tile} ${tile}`),
    );
    const past = "calc(100% + 1px)";
    expect(layers("background-position").slice(5, 9)).toEqual([
      "-1px -1px",
      `${past} -1px`,
      `-1px ${past}`,
      `${past} ${past}`,
    ]);
  });

  // A fill of the caller's, or of another look's drawn on a frame (a player's `bg-black`), is the
  // block's, and leaves the groove as it is.
  it("takes a caller's fill as its block's", () => {
    render(<Frame data-testid="frame" className="bg-foreground" />);
    const frame = screen.getByTestId("frame");
    expect(partDeclaration(frame, "background-color")?.layer).toBe("utilities");
    expect(partCascaded(frame, "background-image")).toContain(`var(${FLOOR})`);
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

  it("sets an inset sample on the floor of the groove, with no block", () => {
    render(
      <Frame inset data-testid="frame">
        sample
      </Frame>,
    );
    const frame = screen.getByTestId("frame");
    expect(frame.hasAttribute("data-inset")).toBe(true);
    // The groove alone: what it holds lies on the floor, which it hands down.
    for (const property of ["background-color", "--orz-background"])
      expect(partCascaded(frame, property), property).toBe(`var(${FLOOR})`);
    expect(partCascaded(frame, FLOOR)).toBe(PLAIN_FLOOR);
    expect(partCascaded(frame, "background-clip")).toBeUndefined();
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
      ["background-color", "bg-card"],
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
  it("is an xs toolbar drawn as the groove itself, whose commands stand on it as blocks of the card's colour", () => {
    render(
      <FrameBar aria-label="Comment">
        <ToolbarButton aria-label="Edit">E</ToolbarButton>
      </FrameBar>,
    );
    const bar = screen.getByRole("toolbar", { name: "Comment" });
    expect(bar.dataset.slot).toBe("frame-bar");
    expect(readPart(bar, "toolbar")?.size).toBe("xs");
    expect(readPart(bar, "frame-bar")).toEqual({ side: "top" });
    band(bar);
    expect(partCascaded(rowOf(bar), "--orz-card")).toBe(
      "var(--orz-frame-band)",
    );
    expect(partCascaded(bar, "--orz-frame-band")).toBe("var(--orz-card)");
  });

  // The block's corners are cut round where a bar meets it, over whatever it holds.
  it("keeps the lip between it and the block, whose corners it cuts, on the side it stands on", () => {
    for (const [side, lip, clear, away] of [
      ["top", "padding-bottom", "padding-top", "top"],
      ["bottom", "padding-top", "padding-bottom", "bottom"],
    ] as const) {
      render(<FrameBar side={side} aria-label={side} />);
      const bar = screen.getByRole("toolbar", { name: side });
      expect(readPart(bar, "frame-bar")).toEqual({ side });
      bars(bar, [
        [lip, "p-lip"],
        [clear, "p-0.5"],
      ]);
      const corners = { pseudo: "::before" } as const;
      expect(partCascaded(bar, away, corners), side).toBe("100%");
      expect(partCascaded(bar, "pointer-events", corners), side).toBe("none");
      expect(partCascaded(bar, "background-image", corners), side).toContain(
        `var(${FLOOR},`,
      );
      // Each runs 1px past the bar's end and under the bar, as the frame's own do: rounded to the
      // screen's pixels one that ended there left a column of what it holds showing (UI-711).
      const layers = (property: string) =>
        (partCascaded(bar, property, corners) ?? "")
          .replace(/\s+/g, " ")
          .split(", ");
      const tile = "calc(var(--orz-radius-frame) + 1px)";
      const at = side === "top" ? "100%" : "0";
      expect(layers("background-size"), side).toEqual([`${tile} ${tile}`]);
      expect(layers("background-position"), side).toEqual([
        `-1px ${at}`,
        `calc(100% + 1px) ${at}`,
      ]);
      expect(partCascaded(bar, "inset-inline", corners), side).toBe("0");
      // One that scrolls would scroll down to them.
      bar.setAttribute("data-scrollable", "");
      expect(partCascaded(bar, "content", corners), side).toBeUndefined();
    }
  });

  // The frame clips at the round of its block's corners, through which the block's own colour would
  // show along the cut of a bar: a bright hair in each corner (UI-708).
  it("has the floor whole under each corner a bar lies on, the frame's other end's too where nothing parts them", () => {
    const lid = <FrameBar aria-label="Lid">Words</FrameBar>;
    const foot = (
      <FrameBar side="bottom" aria-label="Foot">
        Words
      </FrameBar>
    );
    const player = (
      <MediaControls
        playing={false}
        time={0}
        duration={60}
        speed={1}
        onToggle={() => {}}
        onSeek={() => {}}
        onSpeed={() => {}}
      />
    );
    // A sound's, whose element is after the bar and draws nothing.
    const sound = <span hidden />;
    const block = <div>A block</div>;
    const floor = "var(--orz-frame-floor)";
    const lit = partCascaded(
      render(<Frame>{block}</Frame>).container.firstElementChild as Element,
      "box-shadow",
      { dark: true },
    );
    for (const [name, held, top, bottom] of [
      ["a block", [block], false, false],
      ["a lid over a block", [lid, block], true, false],
      ["a block over a foot", [block, foot], false, true],
      ["a block over a player's bar", [block, player], false, true],
      ["a lid and a foot", [lid, foot], true, true],
      ["a lid alone", [lid], true, true],
      ["a foot alone", [foot], true, true],
      ["a player's bar alone", [player], true, true],
      ["a sound's bar", [player, sound], true, true],
      ["a sound's bar under a lid", [lid, player, sound], true, true],
      ["a sound's bar under a block", [block, player, sound], false, true],
    ] as const) {
      const { container, unmount } = render(
        createElement(Frame, null, ...held),
      );
      const frame = container.firstElementChild as Element;
      expect(partCascaded(frame, "--orz-frame-lid"), name).toBe(
        top ? floor : "transparent",
      );
      expect(partCascaded(frame, "--orz-frame-foot"), name).toBe(
        bottom ? floor : "transparent",
      );
      // The light along the block's upper edge, which a bar there lies over.
      expect(
        partCascaded(frame, "box-shadow", { dark: true }) === lit,
        name,
      ).toBe(!top);
      unmount();
    }
  });

  it("is placed at no weight, so a strip that sticks still does", () => {
    render(<FrameBar aria-label="Lid" className="sticky top-0" />);
    const bar = screen.getByRole("toolbar", { name: "Lid" });
    expect(partCascaded(bar, "position")).toBe("sticky");
    bar.classList.remove("sticky");
    expect(partDeclaration(bar, "position")).toMatchObject({
      value: "relative",
      layer: "orz.base",
      weight: [0, 0, 0],
    });
  });

  it("keeps its part where a caller names its slot", () => {
    render(<FrameBar data-slot="content-header" aria-label="a.md" />);
    const bar = screen.getByRole("toolbar", { name: "a.md" });
    expect(bar.dataset.slot).toBe("content-header");
    expect(readPart(bar, "frame-bar")).toEqual({ side: "top" });
    band(bar);
  });

  it("is the same strip as one that is not a toolbar, which keeps its own room at its ends", () => {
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
        "color",
        "font-size",
        "user-select",
        "min-height",
        FLOOR,
        "--orz-frame-band",
      ])
        expect(partCascaded(cut, property, { touch }), property).toBe(
          partCascaded(bar, property, { touch }),
        );
    // The room at a FrameBar's ends is its toolbar's: a strip of its own lays itself out along its
    // line, and both keep the lip.
    bars(bar, [
      ["padding-right", "pr-0.5"],
      ["padding-left", "pl-[9px]"],
    ]);
    for (const side of ["right", "left"])
      expect(partCascaded(cut, `padding-${side}`), side).toBeUndefined();
    bars(cut, [["padding-top", "p-lip"]]);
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

/** The words of a lid or a foot in the frame's status colour. */
const INK = [
  ["color", "text-intent-ink"],
  [
    "--orz-muted-foreground",
    "[--orz-muted-foreground:oklch(from_color-mix(in_oklab,var(--orz-intent),var(--orz-foreground)_35%)_clamp(var(--orz-tint-ink-least),l,var(--orz-tint-ink-most))_c_h)]",
  ],
] as const;

describe("Frame in an intent", () => {
  it("takes the status colour in its groove, and leaves the block it holds the card's", () => {
    const { frame } = inIntent("warning");
    expect(readPart(frame, "frame")).toEqual({ intent: "warning" });
    looks(frame, [
      ["--orz-intent", "[--orz-intent:var(--orz-warning)]"],
      ...RAISED,
    ]);
    expect(partCascaded(frame, FLOOR)).toBe(TINTED_FLOOR);
    expect(partCascaded(frame, "--orz-groove-tint")).toContain(
      "var(--orz-intent)",
    );
  });

  it("draws danger in the palette's destructive", () => {
    const { frame } = inIntent("danger");
    expect(partCascaded(frame, "--orz-intent")).toBe(
      drawn("frame", "[--orz-intent:var(--orz-destructive)]", "--orz-intent"),
    );
  });

  it("tints an inset sample's floor, which it hands down", () => {
    render(<Frame inset intent="warning" data-testid="sample" />);
    const sample = screen.getByTestId("sample");
    for (const property of ["background-color", "--orz-background"])
      expect(partCascaded(sample, property), property).toBe(`var(${FLOOR})`);
    expect(partCascaded(sample, FLOOR)).toBe(TINTED_FLOOR);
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

  it("tints its lid and its foot, their words in the ink", () => {
    const { lid, foot } = inIntent("warning");
    for (const bar of [lid, foot]) {
      expect(readPart(bar, "frame-bar")?.intent).toBe("warning");
      // The bar's own colour, whatever frame it stands in.
      expect(partCascaded(bar, "--orz-intent")).toBe(
        drawn("frame-bar", "[--orz-intent:var(--orz-warning)]", "--orz-intent"),
      );
      bars(bar, INK);
      expect(partCascaded(bar, FLOOR)).toBe(TINTED_FLOOR);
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
    expect(partCascaded(inner, FLOOR)).toBe(PLAIN_FLOOR);
    expect(readPart(innerLid, "frame-bar")).toEqual({ side: "top" });
    band(innerLid);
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
    band(bar);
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
      ["background-color", "bg-card"],
      ["gap", "gap-0"],
    ]);
    // A column of its strip and panels, though a frame is a flow root: the set's display wins
    // over the frame's, which weighs nothing.
    expect(partCascaded(set, "display")).toBe("flex");
    expect(partCascaded(set, "flex-direction")).toBe("column");
    const list = screen.getByRole("tablist");
    expect(list.closest(sel("orz-frame-bar"))).not.toBeNull();
    // The strip draws no band, rule or fill of its own.
    expect(readPart(list, "tabs-list")?.variant).toBe("default");
    const band = strip(list) as Element;
    for (const property of [
      "border-bottom-width",
      "border-top-width",
      "background-color",
      "box-shadow",
      "border-radius",
      "margin-bottom",
    ])
      expect(partCascaded(band, property), property).toBeUndefined();
    // The panel's corners are the block's, and its ring is drawn inside, as the frame clips.
    const panel = screen.getByRole("tabpanel");
    expect(partCascaded(panel, "border-radius")).toBe(
      drawn("tabs-content", "rounded-frame", "border-radius"),
    );
    expect(partCascaded(panel, "outline-offset", { focusVisible: true })).toBe(
      drawn(
        "tabs-content",
        "focus-visible:focus-ring-inset",
        "outline-offset",
        {
          focusVisible: true,
        },
      ),
    );
  });

  // A block wherever the strip stands, so the list's two variants draw alike.
  it.each([
    ["on the lid", "default"],
    ["on the lid, asked for a line", "line"],
  ] as const)(
    "stands the current tab as a block in the groove, %s, its corners a small block's",
    (_, variant) => {
      render(
        <Tabs variant="framed" defaultValue="a">
          <FrameBar aria-label="Views">
            <TabsList variant={variant}>
              <TabsTrigger value="a">Current</TabsTrigger>
              <TabsTrigger value="b">Other</TabsTrigger>
            </TabsList>
          </FrameBar>
        </Tabs>,
      );
      expect(readPart(screen.getByRole("tablist"), "tabs-list")?.variant).toBe(
        variant,
      );
      const tab = screen.getByRole("tab", { name: "Current" });
      expect(tab.hasAttribute("data-current")).toBe(true);
      tabLooks(tab, "tabs-trigger", [
        ["background-color", "bg-[var(--orz-color-current,var(--orz-card))]"],
        ["--tw-shadow", "shadow-raised"],
        ["font-weight", "font-semibold"],
        ["border-radius", "rounded-chip"],
      ]);
      const other = screen.getByRole("tab", { name: "Other" });
      tabLooks(other, "tabs-trigger", [["font-weight", "font-medium"]]);
      for (const property of ["background-color", "box-shadow"])
        expect(partCascaded(other, property), property).toBeUndefined();
    },
  );

  it("draws a strip off a frame's lid as a line, whatever it asks for, and the line with no rule", () => {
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
    for (const property of ["border-bottom-width", "background-color"])
      expect(partCascaded(line, property), property).toBeUndefined();
    tabLooks(screen.getByRole("tab"), "tabs-trigger", [
      ["background-color", "bg-[var(--orz-color-current,var(--orz-card))]"],
      ["--tw-shadow", "shadow-raised"],
      ["border-radius", "rounded-control"],
    ]);
  });
});

// The frame clips at its block's edge, and a bar's own box clips at its two ends. A control as tall
// as the bar leaves stands 2px inside both, so a ring held off it lost the side it stood nearest:
// its right end on a lid, its foot on a foot (UI-608).
describe("the focus ring of what stands on a bar", () => {
  /** How far a control's ring reaches past it while it has the keyboard's focus, in px. */
  const reach = (el: Element, touch: boolean) => {
    const focused = { touch, focusVisible: true };
    const length = (property: string) =>
      px(
        partCascaded(el, property, focused) ?? "none",
        (name) => partCascaded(el, name, focused) ?? TOKENS[name],
      );
    return length("outline-width") + length("outline-offset");
  };
  const TOKENS: Record<string, string> = {
    "--orz-focus-width": "2px",
    "--orz-focus-offset": "2px",
  };

  const controls = (
    <>
      <ToolbarButton>Ghost</ToolbarButton>
      <ToolbarItem>
        <Button size="sm">Solid</Button>
        <Button size="sm" variant="destructive">
          Destructive
        </Button>
        <Toggle>Toggle</Toggle>
        <SelectButton size="sm">Select</SelectButton>
      </ToolbarItem>
      <TabsList>
        <TabsTrigger value="a">Tab</TabsTrigger>
      </TabsList>
    </>
  );

  it.each([
    ["a lid", "top", false],
    ["a lid, on touch", "top", true],
    ["a foot", "bottom", false],
    ["a foot, on touch", "bottom", true],
  ] as const)("fits in the room %s keeps at the clip", (_, side, touch) => {
    render(
      <Tabs defaultValue="a">
        <Frame>
          <FrameBar side={side} aria-label="Bar">
            {controls}
          </FrameBar>
        </Frame>
      </Tabs>,
    );
    const bar = screen.getByRole("toolbar", { name: "Bar" });
    const room = Math.min(
      partPx(bar, `padding-${side}`, { touch }),
      partPx(bar, "padding-right", { touch }),
      partPx(bar, "padding-left", { touch }),
    );
    expect(room).toBe(2);
    for (const name of ["Ghost", "Solid", "Destructive", "Toggle", "Select"])
      expect(
        reach(screen.getByRole("button", { name }), touch),
        name,
      ).toBeLessThanOrEqual(room);
    expect(
      reach(screen.getByRole("tab", { name: "Tab" }), touch),
    ).toBeLessThanOrEqual(room);
  });

  it("parts from a face in its own colour by a line of the floor inside the edge", () => {
    render(
      <>
        <Frame>
          <FrameBar side="bottom" aria-label="Foot">
            <ToolbarItem>
              <Button>Solid</Button>
              <Button variant="secondary">Card</Button>
            </ToolbarItem>
          </FrameBar>
        </Frame>
        <Button>Elsewhere</Button>
      </>,
    );
    const gap = (name: string, focusVisible = true) => {
      const el = screen.getByRole("button", { name });
      return ["--tw-inset-ring-shadow", "--tw-inset-ring-color"].map(
        (property) => partCascaded(el, property, { focusVisible }),
      );
    };
    expect(gap("Solid")).toEqual([
      expect.stringMatching(/^inset 0 0 0 2px /),
      // The groove where an app has turned the frame's look off.
      expect.stringMatching(
        /^var\(--orz-frame-floor, ?var\(--orz-color-groove\)\)$/,
      ),
    ]);
    const none = [undefined, undefined];
    expect(gap("Solid", false)).toEqual(none);
    expect(gap("Card")).toEqual(none);
    expect(gap("Elsewhere")).toEqual(none);
  });
});
