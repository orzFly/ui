import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FRAME_BAR, Frame, FrameBar } from "../src/components/frame.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { ToolbarButton } from "../src/components/toolbar.tsx";

const classes = (el: Element | null) => el?.className.split(/\s+/) ?? [];
/** The strip a tab list stands in, which draws its band or its rule. */
const strip = (list: Element) => list.closest("[data-slot=tabs-strip]");

describe("Frame", () => {
  it("draws the card's colour in a key's edge, lifted, handing the card down as the ground", () => {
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
        "ring-key-edge",
        "shadow-lift",
        "overflow-hidden",
        "[--background:var(--card)]",
        "marked",
      ]),
    );
    expect(frame.hasAttribute("data-inset")).toBe(false);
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
    expect(classes(article)).toContain("ring-key-edge");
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
        "border-key-edge",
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
      expect.arrayContaining(["ring-key-edge", "bg-card", "gap-0"]),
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

  it("cuts the current tab out of the frame's bar into the panel's ground, in a key's edge", () => {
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
        "data-current:border-key-edge",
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
    expect(classes(tab)).not.toContain("data-current:border-key-edge");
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
    expect(classes(tab)).not.toContain("data-current:border-key-edge");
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
