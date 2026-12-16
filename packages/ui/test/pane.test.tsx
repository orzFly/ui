import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { Pane, PaneGroup } from "../src/components/pane.tsx";
import { Toolbar, ToolbarButton } from "../src/components/toolbar.tsx";
import { Window } from "../src/components/window.tsx";

const classes = (props: ComponentProps<typeof Pane>) => {
  const { container } = render(<Pane {...props} />);
  return (container.firstElementChild as HTMLElement).className.split(/\s+/);
};

describe("Pane", () => {
  it("rules off the edge it is given", () => {
    expect(classes({ variant: "toolbar", edge: "bottom" })).toContain(
      "border-b",
    );
    expect(classes({}).join(" ")).not.toMatch(/border/);
  });

  it("moves its edge from one breakpoint up, taking the earlier one away", () => {
    const got = classes({ edge: { initial: "bottom", md: "end" } });
    expect(got).toEqual(
      expect.arrayContaining(["border-b", "md:border-b-0", "md:border-e"]),
    );
  });

  it("draws no edge below the first breakpoint it is given at", () => {
    const got = classes({ edge: { md: "end" } });
    expect(got).toContain("md:border-e");
    expect(got).not.toContain("border-e");
  });

  it("fills a sidebar only where it stands beside the rest", () => {
    const stacked = classes({
      variant: "sidebar",
      edge: { initial: "bottom", md: "end" },
    });
    expect(stacked).toContain("md:bg-sidebar");
    expect(stacked).not.toContain("bg-sidebar");
    expect(classes({ variant: "sidebar" })).not.toContain("bg-sidebar");
    expect(
      classes({ variant: "sidebar", edge: { initial: "end", lg: "top" } }),
    ).toEqual(
      expect.arrayContaining([
        "bg-sidebar",
        "lg:bg-transparent",
        "lg:border-t",
      ]),
    );
  });

  it("hands a filled sidebar's state fill to what it holds, and the page's back where it stops", () => {
    const filled = classes({
      variant: "sidebar",
      edge: { initial: "bottom", md: "end", xl: "top" },
    });
    expect(filled).toEqual(
      expect.arrayContaining([
        "md:[--accent:var(--sidebar-accent)]",
        "md:[--accent-foreground:var(--sidebar-accent-foreground)]",
        "xl:[--accent:inherit]",
        "xl:[--accent-foreground:inherit]",
      ]),
    );
    expect(filled).not.toContain("[--accent:var(--sidebar-accent)]");
  });

  it("hands a filled sidebar's fill to a tree as the ground its pins paint", () => {
    const filled = classes({
      variant: "sidebar",
      edge: { initial: "bottom", md: "end", xl: "top" },
    });
    expect(filled).toEqual(
      expect.arrayContaining([
        "md:[--tree-ground:var(--sidebar)]",
        "xl:[--tree-ground:inherit]",
      ]),
    );
  });

  it("writes data-variant only when it has one", () => {
    const { container } = render(
      <>
        <Pane />
        <Pane variant="statusbar" />
      </>,
    );
    const [plain, statusbar] = [...container.children] as HTMLElement[];
    expect(plain.dataset.slot).toBe("pane");
    expect(plain.hasAttribute("data-variant")).toBe(false);
    expect(statusbar.dataset.variant).toBe("statusbar");
  });
});

describe("PaneGroup", () => {
  const groupClasses = () => {
    const { container } = render(<PaneGroup />);
    return (container.firstElementChild as HTMLElement).className.split(/\s+/);
  };

  it("passes over a window by its slot", () => {
    const got = groupClasses();
    expect(got).toContain(
      "md:[&>:not([data-variant=sidebar]):not([data-slot=window]):not([data-slot=masthead]):not([data-slot=banner]):not([data-variant=toolbar]):not([data-variant=statusbar])]:bg-card",
    );
    expect(got.join(" ")).not.toContain("data-variant=window");
  });

  it("draws a card surface of each pane it holds, but its sidebar, its bars and a window", () => {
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
      </PaneGroup>,
    );
    const group = container.firstElementChild as HTMLElement;
    const card = group.className
      .split(/\s+/)
      .map((name) => /^md:\[&>(.+)\]:bg-card$/.exec(name)?.[1])
      .find((selector) => selector !== undefined);
    expect(card).toBeDefined();
    const children = [...group.children] as HTMLElement[];
    expect(children).toHaveLength(6);
    const toolbar = children[3];
    // The toolbar's own slot wins over the Pane it is drawn as, so its
    // variant is what tells it apart.
    expect(toolbar.dataset.slot).toBe("toolbar");
    expect(toolbar.dataset.variant).toBe("toolbar");
    expect(children.map((child) => child.matches(card as string))).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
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
