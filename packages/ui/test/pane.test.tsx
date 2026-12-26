import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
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

/**
 * Where the line a pane is ruled off with lies at each width in `widths`: the edge it runs along,
 * or none, where it draws nothing.
 */
const edge = (el: Element, widths: Width[] = WIDTHS) =>
  widths.map((width) => {
    const size = partCascaded(el, "--orz-pane-line", { width });
    if (size === undefined || size === "0 0") return "none";
    const at = partCascaded(el, "--orz-pane-line-at", { width }) ?? "";
    const side = {
      "center top": "top",
      "center bottom": "bottom",
      "var(--orz-pane-start) center": "start",
      "var(--orz-pane-end) center": "end",
    }[at];
    // Short of both corners, one pixel thick.
    expect(size).toBe(
      side === "top" || side === "bottom"
        ? "calc(100% - 18px) 1px"
        : "1px calc(100% - 18px)",
    );
    return side;
  });

const SIDEBAR = drawn("pane", "bg-sidebar", "background-color");
const UNFILLED = drawn("pane", "bg-transparent", "background-color");

describe("Pane", () => {
  it("draws a line along the edge it is given, in its background, so it takes no room", () => {
    const toolbar = pane({ variant: "toolbar", edge: "bottom" });
    expect(edge(toolbar)).toEqual(WIDTHS.map(() => "bottom"));
    expect(partCascaded(toolbar, "background-size")).toBe(
      "var(--orz-pane-line)",
    );
    expect(partCascaded(toolbar, "background-position")).toBe(
      "var(--orz-pane-line-at)",
    );
    expect(partCascaded(toolbar, "border-bottom-width")).toBeUndefined();
    expect(edge(pane({}))).toEqual(WIDTHS.map(() => "none"));
  });

  it("moves its edge from one breakpoint up, taking the earlier one away", () => {
    expect(edge(pane({ edge: { initial: "bottom", md: "end" } }))).toEqual([
      "bottom",
      "bottom",
      "end",
      "end",
      "end",
    ]);
    // From `sm` alone, which holds below `md`.
    expect(edge(pane({ edge: { initial: "bottom", sm: "end" } }))).toEqual([
      "bottom",
      "end",
      "end",
      "end",
      "end",
    ]);
    // A later step that moves it back draws it again, and one that takes it away draws none.
    expect(
      edge(pane({ edge: { initial: "end", md: "none", xl: "start" } })),
    ).toEqual(["end", "end", "none", "none", "start"]);
  });

  it("draws no edge below the first breakpoint it is given at", () => {
    const late = pane({ edge: { md: "end" } });
    expect(readPart(late, "pane")).toEqual({ "edge-md": "end" });
    expect(edge(late)).toEqual(["none", "none", "end", "end", "end"]);
  });

  // Its variables are its own: a pane in one that is ruled off would draw its line too.
  it("draws no line for the edge of a pane it stands in", () => {
    render(
      <Pane edge="bottom">
        <Pane data-testid="inner" />
      </Pane>,
    );
    expect(edge(screen.getByTestId("inner"))).toEqual(WIDTHS.map(() => "none"));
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
    // The shell's colour parts it from what it stands beside; above the rest it is ruled off.
    expect(
      WIDTHS.map((width) =>
        partCascaded(above, "--orz-pane-line-ink", { width }),
      ),
    ).toEqual([
      "transparent",
      "transparent",
      "transparent",
      "var(--orz-color-hairline)",
      "var(--orz-color-hairline)",
    ]);
    expect(edge(above).slice(3)).toEqual(["top", "top"]);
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
    expect(at("--orz-background")).toEqual([
      undefined,
      undefined,
      "var(--orz-sidebar)",
      "var(--orz-sidebar)",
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

  /** Which of `tiled`'s regions are sheets of paper: what is read and worked on, and its bars. */
  const PAPERS = [true, true, false, true, false, false, true, false, false];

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
  const PAPER = drawn("pane", "bg-background", "background-color");

  it("is the shell from md up, its regions tiled a seam apart with no padding", () => {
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
      expect(partCascaded(el, "background-color", { width })).toBe(SIDEBAR);
    }
    // On a phone it is one sheet of paper. Its regions take the page's ground at every width.
    expect(partCascaded(el, "background-color")).toBe(PAPER);
    for (const width of WIDTHS)
      expect(partCascaded(el, "--orz-background", { width })).toBeUndefined();
  });

  it("draws the seam round every sheet of paper, in place of its own edge, and none round what is the shell", () => {
    const children = tiled();
    expect(children).toHaveLength(9);
    const seamed = (looks: PartLooks) =>
      children.map((child) => {
        const won = partDeclaration(child, "--tw-shadow", looks);
        return won?.layer === "orz.context" && won.value === SEAM;
      });
    expect(seamed({ wide: true })).toEqual(PAPERS);
    expect(seamed({ width: "xl" })).toEqual(seamed({ wide: true }));
    expect(seamed({ width: "sm" })).toEqual(children.map(() => false));
    // Its own edge stands for the seam from md up; below md it is drawn.
    const ruled = children[6];
    expect(edge(ruled, [undefined])).toEqual(["end"]);
    expect(partCascaded(ruled, "background-image", { wide: true })).toBe(
      "none",
    );
    // A window keeps its lip.
    expect(
      partCascaded(children[5], "border-bottom-width", { wide: true }),
    ).toBe(
      drawn(
        "window",
        "border-(length:--orz-spacing-lip)",
        "border-bottom-width",
      ),
    );
  });

  it("lays each pane and bar on the page's own ground, but for the shell's own: a sidebar, a status bar, a banner and a masthead", () => {
    const children = tiled();
    // The toolbar's own slot wins over the Pane it is drawn as, so its
    // variant is what tells it apart.
    expect(children[3].dataset.slot).toBe("toolbar");
    expect(readPart(children[3], "pane")?.variant).toBe("toolbar");
    const onPaper = (looks: PartLooks) =>
      children.map((child) => {
        const won = partDeclaration(child, "background-color", looks);
        return won?.layer === "orz.context" && won.value === PAPER;
      });
    expect(onPaper({ wide: true })).toEqual(PAPERS);
    expect(onPaper({})).toEqual(children.map(() => false));
    // Whatever a region hands down off a group, a Card its own colour, a sheet is the page's.
    expect(partCascaded(children[0], "--orz-background", { wide: true })).toBe(
      "inherit",
    );
    // The shell shows through what is the shell.
    for (const at of [2, 4])
      expect(
        partCascaded(children[at], "background-color", { wide: true }),
      ).toBe(UNFILLED);
  });

  // The paper meets the shell on two sides there.
  it("turns the corner of the sheet that follows a sidebar, from md up, and no other's", () => {
    const { container } = render(
      <PaneGroup>
        <Pane variant="sidebar" />
        <Pane />
        <Pane />
        <Pane variant="sidebar" />
        <Pane variant="statusbar" />
      </PaneGroup>,
    );
    const children = [...(container.firstElementChild?.children ?? [])];
    const corner = (looks: PartLooks) =>
      children.map((child) =>
        partCascaded(child, "border-top-left-radius", looks),
      );
    const square = drawn("pane", "rounded-none", "border-top-left-radius");
    expect(corner({ wide: true })).toEqual([
      square,
      "var(--orz-radius-paper)",
      square,
      square,
      square,
    ]);
    expect(corner({})).toEqual(children.map(() => undefined));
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

  it("tells what stands in a sidebar of the shell, and hands it the sidebar's state fill", () => {
    const sidebar = tiled()[2];
    const at = (property: string) =>
      partCascaded(sidebar, property, { wide: true });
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
  // rule by layer, whatever the frame's weighs, and below md the frame's fill stands. The frame's
  // ground is not its panes': they are paper, as in any group.
  it.each([
    ["raised", false],
    ["inset", true],
  ])("is the %s frame's block, the shell from md up", (_, inset) => {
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
    expect(partCascaded(el, "--orz-background")).toBe(
      inset ? "var(--orz-frame-floor)" : "var(--orz-card)",
    );
    for (const width of ["md", "lg", "xl"] as const) {
      expect(partDeclaration(el, "background-color", { width })).toMatchObject({
        layer: "orz.context",
        value: SIDEBAR,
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
    ).toBe(PAPER);
  });
});

describe("A status bar", () => {
  it("is the shell's foot along its pane's, in quiet small words, wherever it stands", () => {
    const bar = pane({ variant: "statusbar" });
    for (const width of WIDTHS) {
      expect(partCascaded(bar, "background-color", { width })).toBe(SIDEBAR);
      expect(partCascaded(bar, "--orz-background", { width })).toBe(
        "var(--orz-sidebar)",
      );
      expect(partCascaded(bar, "color", { width })).toBe(
        drawn("pane", "text-muted-foreground", "color"),
      );
      expect(partCascaded(bar, "font-size", { width })).toBe(
        drawn("pane", "text-ui-sm", "font-size"),
      );
    }
    // Its colour parts it from what it stands under.
    expect(edge(bar)).toEqual(WIDTHS.map(() => "none"));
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
