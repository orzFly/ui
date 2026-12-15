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

describe("Pane as a viewport (UI-380)", () => {
  // A banner that is a viewport's child, not any banner inside one: an app's
  // own banner in a page the viewport frames stays the page's.
  const IN_VIEWPORT = "[:where([data-variant=viewport])>&]:";

  it("leaves the frame's width at the window's sides and foot, and draws the frame fixed over the page, under the banner", () => {
    const got = classes({ variant: "viewport" });
    expect(got).toEqual(
      expect.arrayContaining([
        "px-(--viewport-gap)",
        "pb-(--viewport-gap)",
        "before:fixed",
        // Where the banner stands still, and where it has moved to: the
        // variables reach the frame only where it is marked to read them.
        "before:top-[calc(var(--viewport-top,0px)+var(--vv-top,0px)-var(--header-hide,0px))]",
        "before:right-(--viewport-gap)",
        "before:bottom-(--viewport-gap)",
        "before:left-(--viewport-gap)",
        "before:rounded-viewport",
        "before:shadow-viewport",
        "before:pointer-events-none",
        // Over a sticky title (30), under a banner (40) and an overlay (50).
        "before:z-39",
      ]),
    );
    // Its top is the banner's.
    expect(got.join(" ")).not.toMatch(/(?:^| )(?:pt|py|p)-/);
  });

  it("settles its top with a moving banner's, on the banner's own transition, where marked to", () => {
    const css = readFileSync(
      join(import.meta.dirname, "../styles.css"),
      "utf8",
    );
    const banner = css.match(
      /html\[data-header-settling\] \[data-header-follow\] \{\s*transition: top (\d+ms ease-out);/,
    )?.[1];
    expect(banner).toBeDefined();
    const top = `top_${banner?.replace(" ", "_")}`;
    const SETTLING =
      "motion-safe:[:where([data-header-settling])_&[data-header-follow]]:before:";
    const got = classes({ variant: "viewport" });
    expect(got.filter((each) => each.includes("data-header-settling"))).toEqual(
      [
        // Its fade as the colours change goes on as it was.
        `${SETTLING}[transition:${top},box-shadow_200ms_var(--ease-out)]`,
      ],
    );
    // Only where motion is wanted: reduced, the frame keeps its transition-none.
    expect(got).toContain("motion-reduce:before:transition-none");
    expect(got).toEqual(
      expect.arrayContaining([
        "before:transition-shadow",
        "before:duration-200",
      ]),
    );
  });

  it("draws a banner as the frame's top only where it is a viewport's child", () => {
    const banner = classes({ variant: "banner" });
    expect(banner).toEqual(
      expect.arrayContaining([
        `${IN_VIEWPORT}bg-viewport`,
        `${IN_VIEWPORT}text-viewport-foreground`,
        `${IN_VIEWPORT}border-transparent`,
        `${IN_VIEWPORT}backdrop-blur-none`,
        `${IN_VIEWPORT}-mx-(--viewport-gap)`,
        `${IN_VIEWPORT}viewport-band`,
        `${IN_VIEWPORT}*:on-viewport`,
      ]),
    );
    // A banner on its own is drawn as it was.
    expect(banner.filter((name) => !name.startsWith(IN_VIEWPORT))).toEqual([
      "bg-card/95",
      "backdrop-blur",
      "supports-[backdrop-filter]:bg-card/80",
    ]);
  });

  it("draws the fields and key caps on a viewport's banner, and its suggestions back on the page", () => {
    const theme = readFileSync(
      join(import.meta.dirname, "../theme.css"),
      "utf8",
    )
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s+/g, " ")
      .replace(/\( /g, "(")
      .replace(/ \)/g, ")");
    const BANNER = '[data-variant="viewport"] > [data-variant="banner"]';
    expect(theme).toContain(
      `${BANNER} :is([data-slot="input"], [data-slot="search-input"], [data-slot="highlighted-input"], [data-slot="textarea"]) { --input:`,
    );
    expect(theme).toContain(`${BANNER} [data-slot="kbd"] { --muted:`);
    expect(theme).toContain(
      `${BANNER} [data-slot="query-box-panel"] { @apply off-viewport; }`,
    );
  });
});
