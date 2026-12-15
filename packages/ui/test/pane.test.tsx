import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { Pane } from "../src/components/pane.tsx";

const classes = (props: ComponentProps<typeof Pane>) => {
  const { container } = render(<Pane {...props} />);
  return (container.firstElementChild as HTMLElement).className.split(/\s+/);
};

describe("Pane", () => {
  it("rules off the edge it is given", () => {
    expect(classes({ variant: "toolbar", edge: "bottom" })).toContain(
      "border-b",
    );
    expect(classes({ variant: "panel" }).join(" ")).not.toMatch(/border/);
  });

  it("moves its edge from one breakpoint up, taking the earlier one away", () => {
    const got = classes({
      variant: "panel",
      edge: { initial: "bottom", md: "end" },
    });
    expect(got).toEqual(
      expect.arrayContaining(["border-b", "md:border-b-0", "md:border-e"]),
    );
  });

  it("draws no edge below the first breakpoint it is given at", () => {
    const got = classes({ variant: "panel", edge: { md: "end" } });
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

  it("frames only a window, dropping the frame on the edge it is docked against", () => {
    expect(classes({ variant: "window" })).toEqual(
      expect.arrayContaining(["rounded-overlay", "border"]),
    );
    expect(
      classes({ variant: "window", docked: { initial: "fill", md: "bottom" } }),
    ).toEqual(
      expect.arrayContaining([
        "rounded-none",
        "border-0",
        "md:rounded-b-none",
        "md:border-b-0",
      ]),
    );
    expect(
      classes({ variant: "panel", docked: "bottom" }).join(" "),
    ).not.toMatch(/rounded|border/);
  });

  it("hands a window's fill down as the ground", () => {
    expect(classes({ variant: "window" })).toContain(
      "[--background:var(--popover)]",
    );
    expect(classes({ variant: "panel" }).join(" ")).not.toMatch(/--background/);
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

  it("draws a banner as itself wherever it stands, reading nothing off its parent", () => {
    expect(classes({ variant: "banner" })).toEqual([
      "bg-card/95",
      "backdrop-blur",
      "supports-[backdrop-filter]:bg-card/80",
    ]);
  });
});
