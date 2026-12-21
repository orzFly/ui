import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import { FRAME_BAR, Frame, FrameBar } from "../src/components/frame.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import {
  ToolbarButton,
  ToolbarFocusable,
  ToolbarItem,
} from "../src/components/toolbar.tsx";
import { CONTRACT } from "../src/contract.ts";
import { readPart } from "../src/names/index.ts";
import { buttonCascaded } from "./button-css.ts";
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
  ["--background", "[--background:var(--card)]"],
] as const;
/** The strip a tab list stands in, which draws its band or its rule. */
const strip = (list: Element) => list.closest("[data-slot=tabs-strip]");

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
    expect(partCascaded(frame, "--background")).toBeUndefined();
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
    expect(bar.dataset.size).toBe("xs");
    expect(bar.dataset.frameBar).toBe("top");
    expect(classes(bar)).toEqual(
      expect.arrayContaining([
        "border-b",
        "border-border",
        "bg-key",
        "shadow-lid",
        "text-muted-foreground",
        "min-h-row",
        "touch:min-h-touch",
        "[--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))]",
        "*:[--card:var(--frame-band)]",
      ]),
    );
  });

  it("works the band out with a valid calc(), spaces round its +", () => {
    for (const side of ["top", "bottom"] as const) {
      expect(FRAME_BAR[side]).toContain("calc(l_+_var(--step-key))");
    }
  });

  it("rules its foot off along its top rather than its foot", () => {
    render(<FrameBar side="bottom" aria-label="Reply" />);
    const bar = screen.getByRole("toolbar", { name: "Reply" });
    expect(bar.dataset.frameBar).toBe("bottom");
    expect(classes(bar)).toContain("border-t");
    expect(classes(bar)).not.toContain("border-b");
  });

  it("keeps its mark where a caller names its slot", () => {
    render(<FrameBar data-slot="content-header" aria-label="a.md" />);
    const bar = screen.getByRole("toolbar", { name: "a.md" });
    expect(bar.dataset.slot).toBe("content-header");
    expect(bar.dataset.frameBar).toBe("top");
  });

  it("is the same band as a strip that is not a toolbar", () => {
    const { container } = render(<FrameBar aria-label="Lid" />);
    const bar = container.querySelector("[data-slot=frame-bar]");
    for (const each of FRAME_BAR.top.split(" ")) {
      expect(classes(bar)).toContain(each);
    }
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

// The rule a lid's and a foot's flat and outline commands take their
// foreground by: the part inside `[&_…]`.
const COMMAND =
  ":is(button,a):is(.orz-button--variant-ghost,.orz-button--variant-outline):not(.orz-button--intent-success,.orz-button--intent-warning,.orz-button--intent-danger)";

describe("Frame in an intent", () => {
  it("edges itself in the status colour and lays what it holds on a wash of it, handed down as the ground", () => {
    const { frame } = inIntent("warning");
    expect(readPart(frame, "frame")).toEqual({ intent: "warning" });
    looks(frame, [
      ["--intent", "[--intent:var(--warning)]"],
      ["--tw-ring-shadow", "ring-1"],
      ["--tw-ring-color", "ring-intent-edge"],
      ["background-color", "bg-intent-wash"],
      [
        "--background",
        "[--background:color-mix(in_oklab,var(--intent)_var(--share-wash),var(--card))]",
      ],
      ["--tw-shadow", "shadow-lift"],
    ]);
    for (const [property, from] of [
      ["--tw-ring-color", "ring-border"],
      ["background-color", "bg-card"],
      ["--background", "[--background:var(--card)]"],
    ] as const)
      expect(partCascaded(frame, property), property).not.toBe(
        drawn("frame", from, property),
      );
  });

  it("draws danger in the palette's destructive", () => {
    const { frame } = inIntent("danger");
    expect(partCascaded(frame, "--intent")).toBe(
      drawn("frame", "[--intent:var(--destructive)]", "--intent"),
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
    expect(partCascaded(sample, "--background")).toBeUndefined();
    expect(partCascaded(sample, "--tw-shadow")).toBeUndefined();
  });

  it("draws none of it without one", () => {
    const { frame, lid, foot } = inIntent(undefined);
    expect(readPart(frame, "frame")).toEqual({});
    expect(partCascaded(frame, "--intent")).toBeUndefined();
    for (const el of [frame, lid, foot]) {
      expect(el.className).not.toContain("intent");
    }
  });

  it("tints its lid and its foot, their words in the ink and their flat and outline commands in the foreground", () => {
    const { lid, foot } = inIntent("warning");
    for (const bar of [lid, foot]) {
      expect(bar.dataset.intent).toBe("warning");
      expect(classes(bar)).toEqual(
        expect.arrayContaining([
          "bg-intent-tint",
          "border-intent-edge",
          "text-intent-ink",
          "[--frame-band:color-mix(in_oklab,var(--intent)_var(--share-tint),var(--card))]",
          "[--muted-foreground:oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)]",
          `[&_${COMMAND}]:text-foreground`,
          "*:[--card:var(--frame-band)]",
        ]),
      );
      expect(classes(bar)).not.toContain("bg-key");
      expect(classes(bar)).not.toContain("text-muted-foreground");
    }
  });

  it("gives its flat and outline commands the foreground and leaves a default button its own", () => {
    const { lid } = inIntent("danger");
    const copy = screen.getByRole("button", { name: "Copy" });
    const open = screen.getByRole("button", { name: "Open log" });
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(copy.matches(COMMAND)).toBe(true);
    expect(open.matches(COMMAND)).toBe(true);
    expect(retry.matches(COMMAND)).toBe(false);
    expect(lid.contains(retry)).toBe(true);
    // bg-primary, from the Button's CSS.
    expect(buttonCascaded(retry, "background-color")).toBe("var(--primary)");
  });

  it("leaves a frame inside it, and that frame's lid, as they were", () => {
    const { inner, innerLid } = inIntent("danger");
    expect(readPart(inner, "frame")).toEqual({});
    looks(inner, RAISED);
    expect(innerLid.hasAttribute("data-intent")).toBe(false);
    expect(classes(innerLid)).toContain("bg-key");
  });

  it("takes the intents a card takes", () => {
    expect(CONTRACT.frame.intent.values).toEqual(CONTRACT.card.intent.values);
  });

  it("leaves a FrameBar outside any frame as it was", () => {
    render(<FrameBar aria-label="Alone" />);
    const bar = screen.getByRole("toolbar", { name: "Alone" });
    expect(bar.hasAttribute("data-intent")).toBe(false);
    expect(bar.className).not.toContain("intent");
  });
});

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
    expect(set.dataset.variant).toBe("framed");
    expect(readPart(set, "frame")).toEqual({});
    looks(set, [
      ["--tw-ring-color", "ring-border"],
      ["background-color", "bg-card"],
      ["gap", "gap-0"],
    ]);
    const list = screen.getByRole("tablist");
    expect(list.closest("[data-frame-bar]")).not.toBeNull();
    // On the bar the band is the bar's: the strip stands in it at its full
    // height.
    expect(classes(strip(list))).toEqual(
      expect.arrayContaining([
        "in-data-frame-bar:-my-0.5",
        "in-data-frame-bar:border-0",
        "in-data-frame-bar:bg-transparent",
      ]),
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
    expect(screen.getByRole("tablist").dataset.variant).toBe("default");
    const tab = screen.getByRole("tab", { name: "Current" });
    expect(classes(tab)).toEqual(
      expect.arrayContaining([
        "border-x",
        "border-transparent",
        "-mb-px",
        "data-current:border-border",
        "in-data-frame-bar:data-current:bg-background",
        "data-current:font-semibold",
      ]),
    );
    expect(classes(tab)).not.toContain("data-current:tab-line-cue");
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
    expect(list.dataset.variant).toBe("line");
    expect(classes(strip(list))).toContain("border-b");
    expect(classes(strip(list))).not.toContain("bg-key");
    const tab = screen.getByRole("tab");
    expect(classes(tab)).toContain("data-current:tab-line-cue");
    expect(classes(tab)).not.toContain("data-current:border-border");
  });

  it("leaves a line's tabs underlined, with no band", () => {
    render(
      <Tabs defaultValue="a">
        <TabsList variant="line">
          <TabsTrigger value="a">A</TabsTrigger>
        </TabsList>
      </Tabs>,
    );
    expect(classes(strip(screen.getByRole("tablist")))).not.toContain("bg-key");
    const tab = screen.getByRole("tab");
    expect(classes(tab)).toContain("data-current:tab-line-cue");
    expect(classes(tab)).not.toContain("data-current:border-border");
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
    expect(screen.getByRole("tablist").dataset.variant).toBe("line");
    expect(classes(screen.getByRole("tab"))).toContain(
      "data-current:tab-line-cue",
    );
  });
});
