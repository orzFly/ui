import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Masthead } from "../src/components/masthead.tsx";
import { partClass } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

/** A stylesheet with its comments out and its wrapping undone, a rule on one line. */
const flat = (path: string) =>
  readFileSync(join(import.meta.dirname, path), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\( /g, "(")
    .replace(/ \)/g, ")");
const theme = flat("../theme.css");

describe("Masthead (UI-522)", () => {
  it("draws the bar opaque in its own colour, what it holds on that colour, fading as a theme changes", () => {
    const { container } = render(
      <Masthead>
        <span>
          <em>Mail</em>
        </span>
      </Masthead>,
    );
    const bar = container.firstElementChild as HTMLElement;
    expect(bar.dataset.slot).toBe("masthead");
    expect(bar.hasAttribute("data-variant")).toBe(false);
    expect(bar.className).toBe(partClass("masthead"));
    for (const [property, classes] of [
      ["background-color", "bg-masthead"],
      ["color", "text-masthead-foreground"],
      ["transition-property", "transition-colors"],
      ["transition-duration", "duration-200"],
      ["transition-timing-function", "ease-out"],
      ["--orz-masthead-band", "masthead-band"],
      ["--orz-masthead-page-card", "masthead-band"],
    ])
      expect(partCascaded(bar, property), property).toBe(
        drawn("masthead", classes, property),
      );
    // The bar keeps the page's tokens; what it holds directly is drawn on the bar's colour, and
    // what that holds inherits it.
    const [child, grandchild] = [
      bar.firstElementChild as Element,
      bar.querySelector("em") as Element,
    ];
    expect(partCascaded(bar, "--orz-card")).toBeUndefined();
    const on = partDeclaration(child, "--orz-card");
    expect(on).toMatchObject({
      layer: "orz.context",
      value: "var(--orz-masthead-band)",
    });
    expect(partCascaded(child, "--orz-border")).toBe("transparent");
    expect(partCascaded(grandchild, "--orz-card")).toBeUndefined();
  });

  it("is the caller's element with asChild, its classes after the bar's", () => {
    const { container } = render(
      <Masthead asChild className="sticky top-0 h-14">
        <header>Mail</header>
      </Masthead>,
    );
    const bar = container.firstElementChild as HTMLElement;
    expect(bar.tagName).toBe("HEADER");
    expect(bar.dataset.slot).toBe("masthead");
    expect(bar.className).toBe(`${partClass("masthead")} sticky top-0 h-14`);
  });

  it("finds the fields, key caps, fallback avatars and suggestions on any masthead", () => {
    // A field's edge is its own look's, inside the bar's part, and steps as far over the bar in
    // each.
    const edges = [
      "input",
      "textarea",
      "highlighted-input",
      "search-input",
    ].map(
      (look) =>
        new RegExp(
          `\\.orz-masthead \\.orz-${look} \\{ --orz-input: ([^;]+); \\}`,
        ).exec(flat(`../src/css/${look}.css`))?.[1],
    );
    expect(edges[0]).toBe(
      "oklch(from var(--orz-masthead-band, var(--orz-background)) calc(l + 0.1) c h)",
    );
    expect(new Set(edges).size).toBe(1);
    // Moved, not copied: a slot rule left in theme.css would still draw these fields.
    expect(theme).not.toMatch(
      /\[data-slot="(?:input|textarea|highlighted-input|search-input)"\]/,
    );
    // A key cap's and a fallback avatar's are their own looks', inside the bar's part.
    expect(flat("../src/css/kbd.css")).toContain(
      ".orz-masthead .orz-kbd { --orz-muted:",
    );
    expect(flat("../src/css/avatar.css")).toContain(
      ".orz-masthead :is(.orz-avatar-fallback, .orz-avatar-group-count) { --orz-muted:",
    );
    // A query box's suggestions drop from the bar over the page: the bar gives the page's tokens
    // back to the panel, as only it kept them, and the floating panel keeps its own ground.
    expect(flat("../src/css/masthead.css")).toContain(
      ".orz-masthead .orz-query-box-panel { @apply off-masthead; }",
    );
    expect(flat("../src/css/query-box.css")).toContain(
      ".orz-masthead .orz-query-box--panel-float > .orz-query-box-panel { @apply [--orz-background:var(--orz-popover)]; }",
    );
    // theme.css finds nothing on a masthead by its slot any more.
    expect(theme).not.toMatch(/\[data-slot="(?:masthead|query-box-panel)"\]/);
    expect(theme).not.toMatch(/data-variant="?(?:viewport|masthead)/);
  });

  it("underlines the current tab under its words only on a masthead, where no rule presses it", () => {
    const tokens = (selector: string) =>
      new RegExp(`${selector} \\{([^}]*)\\}`).exec(theme)?.[1] ?? "";
    // Set beside --orz-tab-line-cue for the page, so the page draws no word line.
    expect(theme).toMatch(
      /--orz-tab-line-cue: inset 0 -2px 0 0 var\(--orz-primary\); --orz-tab-word-cue: none;/,
    );
    const on = tokens("@utility on-masthead");
    expect(on).toContain("--orz-tab-line-cue: none;");
    expect(on).toContain(
      "--orz-tab-word-cue: linear-gradient(currentColor, currentColor);",
    );
    // Kept and given back, as every token the bar replaces is.
    expect(tokens("@utility masthead-band")).toContain(
      "--orz-masthead-page-tab-word-cue: var(--orz-tab-word-cue);",
    );
    expect(tokens("@utility off-masthead")).toContain(
      "--orz-tab-word-cue: var(--orz-masthead-page-tab-word-cue);",
    );
  });

  it("gives back on the page every token it replaces", () => {
    const tokens = (selector: string) =>
      new RegExp(`${selector} \\{([^}]*)\\}`).exec(theme)?.[1] ?? "";
    const names = (body: string, pattern: RegExp) =>
      [...body.matchAll(pattern)].map((m) => m[1]).sort();
    const replaced = names(tokens("@utility on-masthead"), /(--[\w-]+):/g);
    const kept = names(
      tokens("@utility masthead-band"),
      /--orz-masthead-page-([\w-]+):/g,
    ).map((name) => `--orz-${name}`);
    const restored = names(tokens("@utility off-masthead"), /(--[\w-]+):/g);
    expect(replaced.length).toBeGreaterThan(0);
    expect(kept).toEqual(replaced);
    expect(restored).toEqual(replaced);
  });
});
