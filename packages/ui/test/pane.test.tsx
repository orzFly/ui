import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { Pane } from "../src/components/pane.tsx";

// The default style's classes alone: raymond's are its own business.
const classes = (props: ComponentProps<typeof Pane>) => {
  const { container } = render(<Pane {...props} />);
  return (container.firstElementChild as HTMLElement).className
    .split(" ")
    .filter((each) => !each.startsWith("raymond:"));
};

describe("Pane", () => {
  it("rules off the edge it is given", () => {
    expect(classes({ purpose: "toolbar", edge: "bottom" })).toContain(
      "border-b",
    );
    expect(classes({ purpose: "panel" }).join(" ")).not.toMatch(/border/);
  });

  it("moves its edge from one breakpoint up, taking the earlier one away", () => {
    const got = classes({
      purpose: "panel",
      edge: { initial: "bottom", md: "end" },
    });
    expect(got).toEqual(
      expect.arrayContaining(["border-b", "md:border-b-0", "md:border-e"]),
    );
  });

  it("draws no edge below the first breakpoint it is given at", () => {
    const got = classes({ purpose: "panel", edge: { md: "end" } });
    expect(got).toContain("md:border-e");
    expect(got).not.toContain("border-e");
  });

  it("fills a sidebar only where it stands beside the rest", () => {
    const stacked = classes({
      purpose: "sidebar",
      edge: { initial: "bottom", md: "end" },
    });
    expect(stacked).toContain("md:bg-sidebar");
    expect(stacked).not.toContain("bg-sidebar");
    expect(classes({ purpose: "sidebar" })).not.toContain("bg-sidebar");
    expect(
      classes({ purpose: "sidebar", edge: { initial: "end", lg: "top" } }),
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
      purpose: "sidebar",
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
      purpose: "sidebar",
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
    expect(classes({ purpose: "window" })).toEqual(
      expect.arrayContaining(["rounded-overlay", "border"]),
    );
    expect(
      classes({ purpose: "window", docked: { initial: "fill", md: "bottom" } }),
    ).toEqual(
      expect.arrayContaining([
        "rounded-none",
        "border-0",
        "md:rounded-b-none",
        "md:border-b-0",
      ]),
    );
    expect(
      classes({ purpose: "panel", docked: "bottom" }).join(" "),
    ).not.toMatch(/rounded|border/);
  });

  it("hands a window's fill down as the ground", () => {
    expect(classes({ purpose: "window" })).toContain(
      "[--background:var(--popover)]",
    );
    expect(classes({ purpose: "panel" }).join(" ")).not.toMatch(/--background/);
  });
});

describe("Pane under raymond, placed by its caller (UI-476)", () => {
  const classesOf = (className?: string) =>
    (
      render(
        <Pane purpose="toolbar" className={className}>
          <span>Quote reply</span>
        </Pane>,
      ).container.firstElementChild?.getAttribute("class") ?? ""
    ).split(/\s+/);

  it("holds its bevel with raymond's relative when the caller places it nowhere", () => {
    expect(classesOf("flex gap-2")).toContain("raymond:relative");
  });

  it.each(["fixed inset-x-0 bottom-0", "sticky top-0", "absolute inset-0"])(
    "keeps the caller's %s rather than raymond's relative",
    (className) => {
      const classes = classesOf(className);
      expect(classes).not.toContain("raymond:relative");
      expect(classes).toContain(className.split(" ")[0]);
      // The rest of raymond's toolbar is still drawn.
      expect(classes).toContain("raymond:bg-(--3d-face)");
    },
  );
});

describe("Pane as a viewport (UI-380)", () => {
  const all = (props: ComponentProps<typeof Pane>) =>
    (
      render(<Pane {...props} />).container.firstElementChild?.getAttribute(
        "class",
      ) ?? ""
    ).split(/\s+/);
  // A banner that is a viewport's child, not any banner inside one: an app's
  // own banner in a page the viewport frames stays the page's.
  const IN_VIEWPORT = "[:where([data-purpose=viewport])>&]:";

  it("leaves the frame's width at the window's sides and foot, and draws the frame fixed over the page, under the banner", () => {
    const got = classes({ purpose: "viewport" });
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
    expect(all({ purpose: "viewport" })).toContain(
      "raymond:before:transition-none",
    );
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
    const got = all({ purpose: "viewport" });
    expect(got.filter((each) => each.includes("data-header-settling"))).toEqual(
      [
        // Its fade as the colours change goes on as it was.
        `${SETTLING}[transition:${top},box-shadow_200ms_var(--ease-out)]`,
        // raymond's frame does not fade, but it moves.
        `raymond:${SETTLING}[transition:${top}]`,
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
    const banner = classes({ purpose: "banner" });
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
    expect(
      all({ purpose: "banner" }).filter(
        (name) =>
          name.startsWith("raymond:") &&
          !name.startsWith(`raymond:${IN_VIEWPORT}`),
      ),
    ).toEqual([
      "raymond:border-transparent",
      "raymond:bg-(--3d-face)",
      "raymond:backdrop-blur-none",
      "raymond:shadow-[inset_0_1px_var(--3d-highlight),inset_0_-1px_var(--3d-shadow)]",
    ]);
  });

  it("draws what a viewport's banner holds as on the page again under raymond, after the frame's look", () => {
    const got = all({ purpose: "banner" });
    const on = got.indexOf(`${IN_VIEWPORT}*:on-viewport`);
    const off = got.indexOf(`raymond:${IN_VIEWPORT}*:off-viewport`);
    expect(on).toBeGreaterThanOrEqual(0);
    expect(off).toBeGreaterThan(on);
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
    const BANNER = '[data-purpose="viewport"] > [data-purpose="banner"]';
    expect(theme).toContain(
      `${BANNER} :is([data-slot="input"], [data-slot="search-input"], [data-slot="highlighted-input"], [data-slot="textarea"]) { --input:`,
    );
    expect(theme).toContain(`${BANNER} [data-slot="kbd"] { --muted:`);
    expect(theme).toContain(
      `${BANNER} [data-slot="query-box-panel"] { @apply off-viewport; }`,
    );
  });
});
