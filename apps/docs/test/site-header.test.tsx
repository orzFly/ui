// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hydrate, prerendered } from "./hydrate.tsx";

/** A page whose title is held under the header, and one that has none. */
const ROUTE = "/start/";
const BARE = "/demos/mail/";
const ROOT_PX = 16;
let html = "";
let bare = "";
beforeAll(async () => {
  const pages = await prerendered([ROUTE, BARE]);
  html = pages.get(ROUTE)?.html ?? "";
  bare = pages.get(BARE)?.html ?? "";
});

const read = (path: string) =>
  readFileSync(join(import.meta.dirname, path), "utf8");

/** What `styles.css` gives the root at its top, in the order it says so, with no safe area. */
const [NO_TITLE = 0, HELD = 0, HELD_ON_TOUCH = 0] = [
  ...read("../src/styles.css").matchAll(
    /scroll-padding-top: calc\(([^;]+)\);/g,
  ),
].map(([, value = ""]) => {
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
});

/** How far the text fades out below the held title. */
const FADE =
  /--orz-foot-fade: (\d+px)/.exec(
    read("../../../packages/ui/src/css/shared/foot-fade.css"),
  )?.[1] ?? "";
/** The held title's bar: a 24px key, on touch a 32px one, and 8px over and under it. */
const BAR = 24 + 2 * 8;
const BAR_ON_TOUCH = 32 + 2 * 8;

const padding = () => document.documentElement.style.scrollPaddingTop;

// A page opened at a heading is scrolled by the stylesheet's padding, before any script, and a
// jump made later by what `useScrollInsets` writes over it. The two are one number, or a heading
// would land elsewhere by where it was opened from.
describe("the room the site keeps for a jump (UI-703, UI-719)", () => {
  let bar = BAR;
  beforeEach(() => {
    bar = BAR;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const height =
          this === document.querySelector("header")
            ? 57
            : this.matches("[data-slot=sticky-title-bar]")
              ? bar
              : 0;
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

  it.each([
    ["", BAR, HELD],
    [" on touch", BAR_ON_TOUCH, HELD_ON_TOUCH],
  ])(
    "is what the stylesheet keeps before the script runs%s",
    async (_, tall, room) => {
      bar = tall;
      expect(await hydrate(ROUTE, html)).toEqual([]);
      // No stylesheet is read here: what the look says of its fade is said by hand.
      document
        .querySelector<HTMLElement>("[data-slot=sticky-title-bar]")
        ?.style.setProperty("--orz-foot-fade", FADE);
      act(() => {
        window.dispatchEvent(new Event("resize"));
      });
      expect(padding()).toBe(`${room}px`);
    },
  );

  it("is the header's alone on a page with no held title", async () => {
    expect(await hydrate(BARE, bare)).toEqual([]);
    expect(document.querySelector("[data-held-title]")).toBeNull();
    expect(padding()).toBe(`${NO_TITLE}px`);
  });

  // What sticks to the window is printed where the window was scrolled to, over the page (UI-714).
  it("is in its place on paper, with the article and nothing beside it", async () => {
    await hydrate(ROUTE, html);
    const onPaper = (el: Element | null) =>
      [...(el?.classList ?? [])].filter((name) => name.startsWith("print:"));
    expect(onPaper(document.querySelector("header"))).toEqual(["print:static"]);
    const page = document.querySelector("main")?.parentElement ?? null;
    expect(onPaper(page)).toEqual(["print:block"]);
    const beside = [...(page?.children ?? [])].filter(
      (each) => each.localName !== "main",
    );
    expect(beside.length).toBeGreaterThan(0);
    for (const each of beside) expect(onPaper(each)).toEqual(["print:hidden"]);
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
