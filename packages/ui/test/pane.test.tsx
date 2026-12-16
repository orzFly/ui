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

  /** The selector a group class of the form `md:[&>…]:<utility>` reaches its children by. */
  const reach = (utility: string) => {
    const pattern = new RegExp(
      `^md:\\[&>(.+)\\]:${utility.replace(/[[\]()]/g, "\\$&")}$`,
    );
    const selector = groupClasses()
      .map((name) => pattern.exec(name)?.[1])
      .find((found) => found !== undefined);
    expect(selector, utility).toBeDefined();
    return selector as string;
  };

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
      </PaneGroup>,
    );
    const group = container.firstElementChild as HTMLElement;
    return [...group.children] as HTMLElement[];
  };

  it("tiles from md up: no gap but the seam's pixel, and no padding", () => {
    const got = groupClasses();
    expect(got).toContain("md:gap-px");
    expect(got.some((c) => /^md:p-(?!x|y)/.test(c) && c !== "md:p-0")).toBe(
      false,
    );
    expect(got.join(" ")).not.toContain("bg-border");
  });

  it("draws the seam round every region but a window and a masthead, in place of their own edges", () => {
    const children = tiled();
    expect(children).toHaveLength(7);
    const seam = reach("shadow-seam");
    const bare = reach("border-0");
    expect(seam).toBe(bare);
    expect(children.map((child) => child.matches(seam))).toEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      true,
    ]);
    expect(seam).toContain("[data-slot=masthead]");
  });

  it("puts each pane and bar on the card, but the sidebar and the status bar, which keep their own fills, and a window", () => {
    const children = tiled();
    const card = reach("bg-card");
    // The toolbar's own slot wins over the Pane it is drawn as, so its
    // variant is what tells it apart.
    expect(children[3].dataset.slot).toBe("toolbar");
    expect(children[3].dataset.variant).toBe("toolbar");
    expect(children.map((child) => child.matches(card))).toEqual([
      true,
      true,
      false,
      true,
      false,
      false,
      true,
    ]);
    expect(card).not.toContain("data-variant=window");
  });

  it("fills a sidebar and hands it the sidebar's state fill", () => {
    const sidebar = tiled()[2];
    for (const utility of [
      "bg-sidebar",
      "[--accent:var(--sidebar-accent)]",
      "[--accent-foreground:var(--sidebar-accent-foreground)]",
      "[--tree-ground:var(--sidebar)]",
    ]) {
      expect(sidebar.matches(reach(utility)), utility).toBe(true);
    }
  });
});

describe("A status bar", () => {
  it("is a quiet band along its pane's foot wherever it stands", () => {
    expect(classes({ variant: "statusbar" })).toEqual(
      expect.arrayContaining(["border-t", "bg-muted", "text-muted-foreground"]),
    );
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
