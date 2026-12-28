// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hydrate, prerendered } from "./hydrate.tsx";

const ROUTE = "/start/";
const ROOT_PX = 16;
let html = "";
beforeAll(async () => {
  html = (await prerendered([ROUTE])).get(ROUTE)?.html ?? "";
});

/** What `styles.css` gives the root at its top, with no safe area. */
function stylesheetPadding(): number {
  const css = readFileSync(
    join(import.meta.dirname, "../src/styles.css"),
    "utf8",
  );
  const value = /scroll-padding-top: calc\(([^;]+)\);/.exec(css)?.[1];
  if (value === undefined) throw new Error("no scroll-padding-top");
  // A `var()` here would restyle the whole page as the script writes over it.
  expect(value).not.toContain("var(");
  return value
    .replace("env(safe-area-inset-top)", "0px")
    .split("+")
    .map((part) => /^([\d.]+)(rem|px)$/.exec(part.trim()))
    .reduce((sum, part) => {
      if (part === null) throw new Error(`cannot read ${value}`);
      return sum + Number(part[1]) * (part[2] === "rem" ? ROOT_PX : 1);
    }, 0);
}

const padding = () => document.documentElement.style.scrollPaddingTop;

// A page opened at a heading is scrolled by the stylesheet's padding, before any script, and a
// jump made later by what `useScrollInsets` writes over it. The two are one number, or a heading
// would land elsewhere by where it was opened from.
describe("the room the site header keeps for a jump (UI-703)", () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const header = this === document.querySelector("header");
        // The header at its 3.5rem and a pixel, and any other box by its `h-<n>`.
        const steps = /(?:^| )h-(\d+)(?: |$)/.exec(
          this.getAttribute("class") ?? "",
        )?.[1];
        const height = header ? 57 : (Number(steps ?? 0) * ROOT_PX) / 4;
        return {
          left: 0,
          top: 0,
          width: 1000,
          height,
          right: 1000,
          bottom: height,
        } as DOMRect;
      },
    );
  });

  it("is what the stylesheet keeps before the script runs", async () => {
    expect(await hydrate(ROUTE, html)).toEqual([]);
    expect(padding()).toBe(`${stylesheetPadding()}px`);
  });

  it("is clear of the held title and of the text fading out below it (UI-706)", () => {
    const look = readFileSync(
      join(
        import.meta.dirname,
        "../../../packages/ui/src/css/shared/foot-fade.css",
      ),
      "utf8",
    );
    const fade = Number(/--orz-foot-fade: (\d+)px/.exec(look)?.[1]);
    // The bar at its tallest, on touch: a 32px key and 8px over and under it.
    const bar = 32 + 2 * 8;
    expect(stylesheetPadding()).toBeGreaterThanOrEqual(57 + bar + fade);
  });

  it("gives way to a focus on its way into the header, which scrolls nothing", async () => {
    await hydrate(ROUTE, html);
    const link = document.querySelector<HTMLElement>("header a[href]");
    let seen = "";
    window.addEventListener(
      "focusin",
      () => {
        seen = padding();
      },
      { once: true },
    );
    act(() => link?.focus());
    expect(seen).toBe("0px");
  });
});
