import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  CAPTION_BUTTONS,
  CAPTION_WORD_BUTTONS,
} from "../src/components/caption.ts";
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

const classes = (el: Element | null) => el?.className.split(/\s+/) ?? [];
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
    expect(classes(frame)).toEqual(
      expect.arrayContaining([
        "rounded-frame",
        "bg-card",
        "ring-1",
        "ring-border",
        "shadow-lift",
        "[--background:var(--card)]",
        "marked",
      ]),
    );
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
      const frame = classes(screen.getByTestId(id));
      expect(frame).toEqual(
        expect.arrayContaining(["overflow-clip", "flow-root"]),
      );
      expect(frame).not.toContain("overflow-hidden");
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
    const flex = classes(screen.getByTestId("flex"));
    expect(flex).toContain("flex");
    expect(flex).not.toContain("flow-root");
    const resized = classes(screen.getByTestId("resized"));
    expect(resized).toContain("overflow-hidden");
    expect(resized).not.toContain("overflow-clip");
  });

  it("sets an inset sample on a quiet ground, edged and not lifted", () => {
    render(
      <Frame inset data-testid="frame">
        sample
      </Frame>,
    );
    const frame = screen.getByTestId("frame");
    expect(frame.hasAttribute("data-inset")).toBe(true);
    expect(classes(frame)).toEqual(
      expect.arrayContaining(["rounded-frame", "border", "bg-muted/40"]),
    );
    expect(classes(frame)).not.toContain("shadow-lift");
    expect(classes(frame)).not.toContain("bg-card");
  });

  it("is the caller's element with asChild", () => {
    render(
      <Frame asChild>
        <article aria-label="Comment">body</article>
      </Frame>,
    );
    const article = screen.getByRole("article", { name: "Comment" });
    expect(article.dataset.slot).toBe("frame");
    expect(classes(article)).toContain("ring-border");
    expect(classes(article)).toContain("overflow-clip");
    // The element keeps its own display: Slot joins classes without merging.
    expect(classes(article)).not.toContain("flow-root");
  });

  it("takes a caller's data-slot", () => {
    const { container } = render(<Frame data-slot="content-frame" />);
    expect(container.querySelector("[data-slot=content-frame]")).not.toBeNull();
  });
});

describe("FrameBar", () => {
  it("is an xs toolbar drawn as a raised band whose commands step their keys from it", () => {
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
        "shadow-raised",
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
  ":is(button,a):is([data-variant=ghost],[data-variant=outline]):not([data-intent])";

describe("Frame in an intent", () => {
  it("edges itself in the status colour and lays what it holds on a wash of it, handed down as the ground", () => {
    const { frame } = inIntent("warning");
    expect(frame.dataset.intent).toBe("warning");
    expect(classes(frame)).toEqual(
      expect.arrayContaining([
        "[--intent:var(--warning)]",
        "ring-1",
        "ring-intent-edge",
        "bg-intent-wash",
        "[--background:color-mix(in_oklab,var(--intent)_var(--share-wash),var(--card))]",
        "shadow-lift",
      ]),
    );
    expect(classes(frame)).not.toContain("ring-border");
    expect(classes(frame)).not.toContain("bg-card");
    expect(classes(frame)).not.toContain("[--background:var(--card)]");
  });

  it("draws danger in the palette's destructive", () => {
    const { frame } = inIntent("danger");
    expect(classes(frame)).toContain("[--intent:var(--destructive)]");
  });

  it("is drawn as it was under raymond, where its lid says the status", () => {
    const { frame } = inIntent("success");
    expect(classes(frame)).toEqual(
      expect.arrayContaining([
        "raymond:bg-card",
        "raymond:ring-border",
        "raymond:[--background:var(--card)]",
      ]),
    );
  });

  it("edges an inset sample in it too", () => {
    render(<Frame inset intent="warning" data-testid="sample" />);
    const sample = screen.getByTestId("sample");
    expect(classes(sample)).toEqual(
      expect.arrayContaining([
        "border",
        "border-intent-edge",
        "bg-intent-wash",
        "raymond:border-border",
        "raymond:bg-muted/40",
      ]),
    );
    expect(classes(sample)).not.toContain("bg-muted/40");
  });

  it("draws none of it without one", () => {
    const { frame, lid, foot } = inIntent(undefined);
    expect(frame.hasAttribute("data-intent")).toBe(false);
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
    expect(classes(retry)).toContain("bg-primary");
  });

  it("leaves a frame inside it, and that frame's lid, as they were", () => {
    const { inner, innerLid } = inIntent("danger");
    expect(inner.hasAttribute("data-intent")).toBe(false);
    expect(classes(inner)).toContain("bg-card");
    expect(innerLid.hasAttribute("data-intent")).toBe(false);
    expect(classes(innerLid)).toContain("bg-key");
  });

  it("leaves a FrameBar outside any frame as it was", () => {
    render(<FrameBar aria-label="Alone" />);
    const bar = screen.getByRole("toolbar", { name: "Alone" });
    expect(bar.hasAttribute("data-intent")).toBe(false);
    expect(bar.className).not.toContain("intent");
  });

  // A block's Download and Open in the viewer are links drawn as buttons:
  // under raymond they are the caption's boxes too, while a name that is a
  // link stays words.
  it("draws a link on a caption as the caption's buttons are drawn", () => {
    expect(CAPTION_BUTTONS).toContain(
      "raymond:[&_:is(button,a)[data-size^=icon]]:bg-(--3d-face)",
    );
    expect(CAPTION_WORD_BUTTONS).toContain(
      "raymond:[&_:is(button,:where(a[data-size])):not([data-size^=icon])]:bg-(--3d-face)",
    );
    render(
      <Frame intent="danger">
        <FrameBar aria-label="Lid">
          <ToolbarItem>
            <a href="#build.log">build.log</a>
          </ToolbarItem>
          <ToolbarButton asChild aria-label="Download">
            <a href="#download">
              <svg />
            </a>
          </ToolbarButton>
          <ToolbarItem>
            <ToolbarFocusable link>
              <Button variant="outline" size="sm" asChild>
                <a href="#log">Open log</a>
              </Button>
            </ToolbarFocusable>
          </ToolbarItem>
        </FrameBar>
      </Frame>,
    );
    const icon = ":is(button,a)[data-size^=icon]";
    // :where() matches as :is() does; happy-dom reads the plainer spelling.
    const words = ":is(button,a[data-size]):not([data-size^=icon])";
    const download = screen.getByRole("link", { name: "Download" });
    const open = screen.getByRole("link", { name: "Open log" });
    const name = screen.getByRole("link", { name: "build.log" });
    expect(download.matches(icon)).toBe(true);
    expect(open.matches(words)).toBe(true);
    expect(name.matches(icon) || name.matches(words)).toBe(false);
  });

  it("draws its lid as a caption in the status colour under raymond, with the caption's buttons, and its foot as a plain band", () => {
    const { lid, foot } = inIntent("warning");
    expect(classes(lid)).toEqual(
      expect.arrayContaining([
        "raymond:bg-[linear-gradient(to_right,var(--intent),color-mix(in_oklab,var(--intent),#fff_10%)_60%,color-mix(in_oklab,var(--intent),#fff_20%))]",
        "raymond:text-intent-reversed",
        "raymond:font-bold",
        "raymond:shadow-none",
        "raymond:border-border",
      ]),
    );
    for (const each of `${CAPTION_BUTTONS} ${CAPTION_WORD_BUTTONS}`.split(
      " ",
    )) {
      expect(classes(lid)).toContain(each);
      expect(classes(foot)).not.toContain(each);
    }
    expect(classes(foot)).toEqual(
      expect.arrayContaining([
        "raymond:bg-key",
        "raymond:border-border",
        "raymond:text-muted-foreground",
        "raymond:[--muted-foreground:inherit]",
      ]),
    );
    expect(classes(foot).some((c) => c.includes("linear-gradient"))).toBe(
      false,
    );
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
    expect(classes(set)).toEqual(
      expect.arrayContaining(["ring-border", "bg-card", "gap-0"]),
    );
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
