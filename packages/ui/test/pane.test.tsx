import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { Banner } from "../src/components/banner.tsx";
import { Frame } from "../src/components/frame.tsx";
import { Masthead } from "../src/components/masthead.tsx";
import { Pane, PaneGroup } from "../src/components/pane.tsx";
import { Toolbar, ToolbarButton } from "../src/components/toolbar.tsx";
import { Window } from "../src/components/window.tsx";
import { readPart } from "../src/names/index.ts";
import {
  drawn,
  type PartLooks,
  partCascaded,
  partDeclaration,
} from "./part-css.ts";

type Width = PartLooks["width"];

/** Below every breakpoint, then from each one up. */
const WIDTHS: Width[] = [undefined, "sm", "md", "lg", "xl"];
const SIDES = ["top", "right", "bottom", "left"];

const pane = (props: ComponentProps<typeof Pane>) =>
  render(<Pane {...props} />).container.firstElementChild as HTMLElement;

/** A border's width at each width in `widths`, from orz's CSS and the pane's own classes. */
const edge = (el: Element, side: string, widths: Width[] = WIDTHS) =>
  widths.map((width) => partCascaded(el, `border-${side}-width`, { width }));

const ON = drawn("pane", "border-b", "border-bottom-width");
const OFF = drawn("pane", "border-b-0", "border-bottom-width");
const SIDEBAR = drawn("pane", "bg-sidebar", "background-color");
const UNFILLED = drawn("pane", "bg-transparent", "background-color");

describe("Pane", () => {
  it("rules off the edge it is given", () => {
    const toolbar = pane({ variant: "toolbar", edge: "bottom" });
    expect(edge(toolbar, "bottom")).toEqual([ON, ON, ON, ON, ON]);
    expect(edge(toolbar, "top")).toEqual(WIDTHS.map(() => undefined));
    const plain = pane({});
    for (const side of SIDES)
      expect(edge(plain, side), side).toEqual(WIDTHS.map(() => undefined));
  });

  it("moves its edge from one breakpoint up, taking the earlier one away", () => {
    const moved = pane({ edge: { initial: "bottom", md: "end" } });
    expect(edge(moved, "bottom")).toEqual([ON, ON, OFF, OFF, OFF]);
    expect(edge(moved, "right")).toEqual([undefined, undefined, ON, ON, ON]);
    // From `sm` alone, which holds below `md`.
    const early = pane({ edge: { initial: "bottom", sm: "end" } });
    expect(edge(early, "bottom")).toEqual([ON, OFF, OFF, OFF, OFF]);
    expect(edge(early, "right")).toEqual([undefined, ON, ON, ON, ON]);
    // A later step that moves it back draws it again.
    const back = pane({ edge: { initial: "end", md: "top", xl: "end" } });
    expect(edge(back, "right")).toEqual([ON, ON, OFF, OFF, ON]);
    expect(edge(back, "top")).toEqual([undefined, undefined, ON, ON, OFF]);
  });

  it("draws no edge below the first breakpoint it is given at", () => {
    const late = pane({ edge: { md: "end" } });
    expect(readPart(late, "pane")).toEqual({ "edge-md": "end" });
    expect(edge(late, "right")).toEqual([undefined, undefined, ON, ON, ON]);
    for (const side of ["top", "bottom", "left"])
      expect(edge(late, side), side).toEqual(WIDTHS.map(() => undefined));
  });

  it("fills a sidebar only where it stands beside the rest", () => {
    const fill = (props: ComponentProps<typeof Pane>) => {
      const el = pane({ variant: "sidebar", ...props });
      return WIDTHS.map((width) =>
        partCascaded(el, "background-color", { width }),
      );
    };
    expect(fill({ edge: { initial: "bottom", md: "end" } })).toEqual([
      undefined,
      undefined,
      SIDEBAR,
      SIDEBAR,
      SIDEBAR,
    ]);
    expect(fill({})).toEqual(WIDTHS.map(() => undefined));
    expect(fill({ edge: { initial: "end", lg: "top" } })).toEqual([
      SIDEBAR,
      SIDEBAR,
      SIDEBAR,
      UNFILLED,
      UNFILLED,
    ]);
    const above = pane({
      variant: "sidebar",
      edge: { initial: "end", lg: "top" },
    });
    expect(edge(above, "top")).toEqual([
      undefined,
      undefined,
      undefined,
      ON,
      ON,
    ]);
    expect(edge(above, "right")).toEqual([ON, ON, ON, OFF, OFF]);
    // Only a sidebar fills.
    const plain = pane({ edge: "end" });
    expect(partCascaded(plain, "background-color")).toBeUndefined();
  });

  it("hands a filled sidebar's state fill to what it holds, and the page's back where it stops", () => {
    const filled = pane({
      variant: "sidebar",
      edge: { initial: "bottom", md: "end", xl: "top" },
    });
    const at = (property: string) =>
      WIDTHS.map((width) => partCascaded(filled, property, { width }));
    expect(at("--orz-accent")).toEqual([
      undefined,
      undefined,
      "var(--orz-sidebar-accent)",
      "var(--orz-sidebar-accent)",
      "inherit",
    ]);
    expect(at("--orz-accent-foreground")).toEqual([
      undefined,
      undefined,
      "var(--orz-sidebar-accent-foreground)",
      "var(--orz-sidebar-accent-foreground)",
      "inherit",
    ]);
    expect(at("color")).toEqual([
      undefined,
      undefined,
      drawn("pane", "text-sidebar-foreground", "color"),
      drawn("pane", "text-sidebar-foreground", "color"),
      "inherit",
    ]);
  });

  it("hands a filled sidebar's fill to a tree as the ground its pins paint", () => {
    const filled = pane({
      variant: "sidebar",
      edge: { initial: "bottom", md: "end", xl: "top" },
    });
    expect(
      WIDTHS.map((width) =>
        partCascaded(filled, "--orz-tree-ground", { width }),
      ),
    ).toEqual([
      undefined,
      undefined,
      "var(--orz-sidebar)",
      "var(--orz-sidebar)",
      "inherit",
    ]);
  });

  it("carries its variant and its edge's steps as classes, and writes no data-variant", () => {
    const { container } = render(
      <>
        <Pane />
        <Pane variant="statusbar" />
        <Pane variant="sidebar" edge={{ initial: "bottom", md: "end" }} />
      </>,
    );
    const [plain, statusbar, sidebar] = [
      ...container.children,
    ] as HTMLElement[];
    expect(plain.dataset.slot).toBe("pane");
    expect(readPart(plain, "pane")).toEqual({ edge: "none" });
    expect(readPart(statusbar, "pane")).toEqual({
      variant: "statusbar",
      edge: "none",
    });
    expect(readPart(sidebar, "pane")).toEqual({
      variant: "sidebar",
      edge: "bottom",
      "edge-md": "end",
    });
    for (const el of [plain, statusbar, sidebar])
      expect(el.hasAttribute("data-variant")).toBe(false);
  });
});

describe("PaneGroup", () => {
  const group = () =>
    render(<PaneGroup />).container.firstElementChild as HTMLElement;

  const tiled = () => {
    const { container } = render(
      <PaneGroup>
        <Pane />
        <div />
        <Pane variant="sidebar" />
        <Toolbar aria-label="Actions">
          <ToolbarButton>Reply</ToolbarButton>
        </Toolbar>
        <Pane variant="statusbar" />
        <Window />
        <Pane edge="end" />
        <Masthead />
        <Banner />
      </PaneGroup>,
    );
    const el = container.firstElementChild as HTMLElement;
    return [...el.children] as HTMLElement[];
  };

  const SEAM = drawn("pane", "shadow-seam", "--tw-shadow");
  const CARD = drawn("pane", "bg-card", "background-color");

  it("tiles from md up: no gap but the seam's pixel, and no padding", () => {
    const el = group();
    expect(partCascaded(el, "gap")).toBeUndefined();
    for (const width of ["md", "lg", "xl"] as const) {
      expect(partCascaded(el, "gap", { width })).toBe(
        drawn("pane-group", "gap-px", "gap"),
      );
      for (const side of SIDES)
        expect(
          partCascaded(el, `padding-${side}`, { width }),
          side,
        ).toBeUndefined();
      // The room the regions leave shows the page's ground, not a block of the rule's colour.
      expect(partCascaded(el, "background-color", { width })).toBe(
        drawn("pane-group", "bg-background", "background-color"),
      );
    }
    // On a phone it is one sheet, on the card.
    expect(partCascaded(el, "background-color")).toBe(CARD);
    expect(partCascaded(el, "--orz-background")).toBe("var(--orz-card)");
    expect(partCascaded(el, "--orz-background", { wide: true })).toBe(
      "inherit",
    );
  });

  it("draws the seam round every region but a window and a masthead, in place of their own edges", () => {
    const children = tiled();
    expect(children).toHaveLength(9);
    const seamed = (looks: PartLooks) =>
      children.map((child) => {
        const won = partDeclaration(child, "--tw-shadow", looks);
        return won?.layer === "orz.context" && won.value === SEAM;
      });
    expect(seamed({ wide: true })).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      true,
      false,
      true,
    ]);
    expect(seamed({ width: "xl" })).toEqual(seamed({ wide: true }));
    expect(seamed({ width: "sm" })).toEqual(children.map(() => false));
    // Its own edge stands for the seam from md up; below md it is drawn.
    const ruled = children[6];
    expect(partCascaded(ruled, "border-right-width")).toBe(ON);
    expect(partCascaded(ruled, "border-right-width", { wide: true })).toBe(
      drawn("pane", "border-0", "border-right-width"),
    );
    // A banner's rule along its foot gives way to the seam; a window keeps its frame.
    const [window, banner] = [children[5], children[8]];
    expect(partCascaded(banner, "border-bottom-width", { wide: true })).toBe(
      drawn("pane", "border-0", "border-bottom-width"),
    );
    expect(partCascaded(window, "border-bottom-width", { wide: true })).toBe(
      drawn("window", "border", "border-bottom-width"),
    );
  });

  it("puts each pane and bar on the card, but the sidebar and the status bar, which keep their own fills, and a window", () => {
    const children = tiled();
    // The toolbar's own slot wins over the Pane it is drawn as, so its
    // variant is what tells it apart.
    expect(children[3].dataset.slot).toBe("toolbar");
    expect(readPart(children[3], "pane")?.variant).toBe("toolbar");
    const onCard = (looks: PartLooks) =>
      children.map((child) => {
        const won = partDeclaration(child, "background-color", looks);
        return won?.layer === "orz.context" && won.value === CARD;
      });
    expect(onCard({ wide: true })).toEqual([
      true,
      true,
      false,
      true,
      false,
      false,
      true,
      false,
      false,
    ]);
    expect(onCard({})).toEqual(children.map(() => false));
    expect(partCascaded(children[0], "--orz-background", { wide: true })).toBe(
      "var(--orz-card)",
    );
    expect(partCascaded(children[4], "background-color", { wide: true })).toBe(
      drawn("pane", "bg-muted", "background-color"),
    );
  });

  it("clips what each pane holds to its tile, but not a sidebar's, a bar's or a window's", () => {
    const children = tiled();
    // orz's CSS alone: the Toolbar clips its own row.
    const clipped = children.map(
      (child) =>
        partCascaded(child, "overflow", { wide: true, utilities: false }) ===
        drawn("pane", "overflow-clip", "overflow"),
    );
    expect(clipped).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      true,
      false,
      false,
    ]);
    expect(
      children.map((child) =>
        partCascaded(child, "overflow", { utilities: false }),
      ),
    ).toEqual(children.map(() => undefined));
  });

  it("fills a sidebar and hands it the sidebar's state fill", () => {
    const sidebar = tiled()[2];
    const at = (property: string) =>
      partCascaded(sidebar, property, { wide: true });
    expect(at("background-color")).toBe(SIDEBAR);
    expect(at("color")).toBe(drawn("pane", "text-sidebar-foreground", "color"));
    expect(at("--orz-accent")).toBe("var(--orz-sidebar-accent)");
    expect(at("--orz-accent-foreground")).toBe(
      "var(--orz-sidebar-accent-foreground)",
    );
    expect(at("--orz-tree-ground")).toBe("var(--orz-sidebar)");
    expect(at("--orz-background")).toBe("var(--orz-sidebar)");
    // On a phone it is no column.
    expect(partCascaded(sidebar, "background-color")).toBeUndefined();
  });

  // Frame's Slot hands the group its look; the group's ground from md up wins over every frame
  // rule by layer, whatever the frame's weighs, and below md the frame's fill stands.
  it.each([
    ["raised", false],
    ["inset", true],
  ])(
    "takes the %s frame's fill below md and tiles on its own ground from md up",
    (_, inset) => {
      const { container } = render(
        <Frame inset={inset} asChild>
          <PaneGroup>
            <Pane />
          </PaneGroup>
        </Frame>,
      );
      const el = container.firstElementChild as HTMLElement;
      expect(readPart(el, "pane-group")).not.toBeNull();
      expect(readPart(el, "frame")).not.toBeNull();
      expect(partDeclaration(el, "background-color")?.selector).toMatch(
        /\.orz-frame/,
      );
      expect(partCascaded(el, "--orz-background")).toBe("var(--orz-card)");
      for (const width of ["md", "lg", "xl"] as const) {
        expect(
          partDeclaration(el, "background-color", { width }),
        ).toMatchObject({
          layer: "orz.context",
          value: drawn("pane-group", "bg-background", "background-color"),
        });
        expect(partCascaded(el, "--orz-background", { width })).toBe("inherit");
        expect(partCascaded(el, "gap", { width })).toBe(
          drawn("pane-group", "gap-px", "gap"),
        );
      }
      // What it holds tiles as in any group.
      expect(
        partCascaded(el.firstElementChild as Element, "background-color", {
          wide: true,
        }),
      ).toBe(CARD);
    },
  );
});

describe("A status bar", () => {
  it("is a quiet band along its pane's foot wherever it stands", () => {
    const bar = pane({ variant: "statusbar" });
    for (const width of WIDTHS) {
      expect(partCascaded(bar, "border-top-width", { width })).toBe(
        drawn("pane", "border-t", "border-top-width"),
      );
      expect(partCascaded(bar, "background-color", { width })).toBe(
        drawn("pane", "bg-muted", "background-color"),
      );
      expect(partCascaded(bar, "color", { width })).toBe(
        drawn("pane", "text-muted-foreground", "color"),
      );
      expect(partCascaded(bar, "font-size", { width })).toBe(
        drawn("pane", "text-ui-sm", "font-size"),
      );
    }
  });

  // Its own rule is taken away with an edge that moves off the top, as the
  // edge's own would be; an edge that moves elsewhere leaves it.
  it("keeps its own rule along its top, unless its edge moves off the top", () => {
    const beside = pane({
      variant: "statusbar",
      edge: { initial: "bottom", md: "end" },
    });
    expect(edge(beside, "top")).toEqual([ON, ON, ON, ON, ON]);
    expect(edge(beside, "bottom")).toEqual([ON, ON, OFF, OFF, OFF]);
    const moved = pane({
      variant: "statusbar",
      edge: { initial: "top", md: "bottom" },
    });
    expect(edge(moved, "top")).toEqual([ON, ON, OFF, OFF, OFF]);
    expect(edge(moved, "bottom")).toEqual([undefined, undefined, ON, ON, ON]);
  });
});

describe("Pane without a frame round the window (UI-522)", () => {
  it("has no viewport", () => {
    const source = readFileSync(
      join(import.meta.dirname, "../src/components/pane.tsx"),
      "utf8",
    );
    expect(source).not.toMatch(/viewport/);
  });
});
