// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DemoWall as Wall } from "../src/demos/demo-wall.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

/** A window of two rows, three pictures to a row. */
const WINDOW = 600;
const ROW = 300;

let scroll = 0;
let margin = "";
let watched: Set<Element>;
let tell: (at?: number) => void;
let root: Root | null = null;
let DemoWall: typeof Wall;

const cards = () => [...document.querySelectorAll("li")];
/** The names of the pictures that have an address, in the page's order. */
const drawn = () =>
  cards().flatMap((li) => {
    const imgs = [...li.querySelectorAll('img[src*="demos/"]')];
    // `s` stands in for `noscript`, whose pictures a page with scripts never has.
    return imgs.some((img) => img.closest("s") === null)
      ? [li.querySelector("h2")?.textContent]
      : [];
  });
const nameAt = (...indexes: number[]) =>
  indexes.map((i) => cards()[i].querySelector("h2")?.textContent);
const topOf = (el: Element) => {
  const li = el.closest("li") as HTMLLIElement;
  return Math.floor(cards().indexOf(li) / 3) * ROW - scroll;
};

/** The picture on its way arrives, or does not, and the page is painted with it. */
async function settle(type: "load" | "error" = "load", after = 50) {
  const img = [...document.querySelectorAll('img[src*="demos/"].bg-card')].at(
    -1,
  );
  if (!img) throw new Error("none on its way");
  await act(async () => {
    vi.advanceTimersByTime(after);
    img.dispatchEvent(new Event(type));
    if (after > 0) vi.advanceTimersByTime(20);
  });
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  scroll = 0;
  watched = new Set();
  vi.stubGlobal("innerHeight", WINDOW);
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(
        told: IntersectionObserverCallback,
        options: IntersectionObserverInit,
      ) {
        margin = String(options.rootMargin);
        tell = (at = scroll) => {
          scroll = at;
          const ahead = (Number.parseFloat(margin) / 100) * WINDOW;
          told(
            [...watched].map((target) => {
              const top = topOf(target);
              // The lead's dark side has no box in a light page.
              const isIntersecting =
                !target.classList.contains("hidden") &&
                top < WINDOW + ahead &&
                top + ROW > -ahead;
              return { target, isIntersecting } as IntersectionObserverEntry;
            }),
            {} as IntersectionObserver,
          );
        };
      }
      observe = (el: Element) => watched.add(el);
      unobserve = (el: Element) => watched.delete(el);
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const top = topOf(this);
      return { top, bottom: top + ROW } as DOMRect;
    },
  );
  ({ DemoWall } = await import("../src/demos/demo-wall.tsx"));
});
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Comes to the wall from another page of the site. */
async function come() {
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  await act(async () => root?.render(<DemoWall />));
}

const upTo = (n: number) => nameAt(...Array.from({ length: n }, (_, i) => i));

describe("the wall's pictures, come to from another page", () => {
  it("are drawn one at a time, from the top, as far as the reader is about to come", async () => {
    await come();
    expect(cards()).toHaveLength(12);
    expect(drawn()).toEqual([]);
    await act(async () => tell());
    expect(drawn()).toEqual(upTo(1));
    // Not before the last one is there and the page is painted with it.
    await act(async () => tell());
    expect(drawn()).toEqual(upTo(1));
    await settle();
    expect(drawn()).toEqual(upTo(2));
    for (let i = 0; i < 8; i++) await settle();
    // The two rows in the window and the one after it; the last waits to be come to.
    expect(drawn()).toEqual(upTo(9));
    await act(async () => tell(ROW));
    expect(drawn()).toEqual(upTo(10));
  });

  it("start with those in the window, wherever the reader lands", async () => {
    await come();
    await act(async () => tell(2 * ROW + 50));
    expect(drawn()).toEqual(nameAt(6));
    for (let i = 0; i < 5; i++) await settle();
    // Then the row just above it.
    expect(drawn()).toEqual(nameAt(6, 7, 8, 9, 10, 11));
    await settle();
    expect(drawn()).toEqual(nameAt(3, 6, 7, 8, 9, 10, 11));
  });

  it("lie as a blank sheet of the same size until they are there", async () => {
    await come();
    const img = cards()[4].querySelector("img");
    const picture = img?.parentElement;
    const sized = () => [
      picture?.style.getPropertyValue("--desktop"),
      picture?.style.getPropertyValue("--phone"),
      img?.classList.contains("aspect-(--phone)"),
      img?.classList.contains("md:aspect-(--desktop)"),
    ];
    const size = ["1440 / 900", "390 / 844", true, true];
    expect(sized()).toEqual(size);
    expect(img?.classList.contains("bg-card")).toBe(true);
    // Not without an address, which a browser draws as a broken picture; and that this one is
    // there says nothing of the picture.
    expect(img?.getAttribute("src")).toMatch(/^data:image/);
    act(() => void img?.dispatchEvent(new Event("load")));
    expect(img?.classList.contains("bg-card")).toBe(true);
    // Nor does the phone's picture come before its turn.
    expect(picture?.querySelector("source")).toBeNull();
    await act(async () => tell());
    for (let i = 0; i < 5; i++) await settle();
    expect(img?.getAttribute("src")).toContain("demos/admin.svg");
    expect(picture?.querySelector("source")).not.toBeNull();
    expect(img?.classList.contains("bg-card")).toBe(false);
    expect(sized()).toEqual(size);
  });

  it("do not wait for one that fails, nor long for one that is slow to come", async () => {
    await come();
    await act(async () => tell());
    await settle("error");
    expect(drawn()).toEqual(upTo(2));
    await act(async () => vi.advanceTimersByTime(380));
    expect(drawn()).toEqual(upTo(2));
    await act(async () => vi.advanceTimersByTime(20));
    expect(drawn()).toEqual(upTo(3));
  });

  it("take their turns again on coming back, with no wait between those at hand", async () => {
    await come();
    await act(async () => tell());
    await settle();
    // Left with one on its way.
    act(() => root?.unmount());
    expect(watched.size).toBe(0);
    await come();
    expect(drawn()).toEqual([]);
    await act(async () => vi.advanceTimersByTime(400));
    // Where the reader was, and nothing of the rows above for now: a browser may have let go of
    // every one of them.
    await act(async () => tell(2 * ROW + 50));
    for (let i = 0; i < 5; i++) await settle("load", 0);
    expect(drawn()).toEqual(nameAt(6, 7, 8, 9, 10, 11));
  });

  it("are all drawn for paper", async () => {
    await come();
    await act(async () => tell());
    act(() => void window.dispatchEvent(new Event("beforeprint")));
    expect(drawn()).toEqual(upTo(12));
  });

  it("leave the lead's other side until the page turns to it", async () => {
    await come();
    await act(async () => tell());
    const [light, dark] = cards()[0].querySelectorAll("img");
    expect(light.getAttribute("src")).toContain("demos/releases.svg");
    expect(dark.getAttribute("src")).toMatch(/^data:image/);
    expect(watched).toContain(dark.parentElement);
  });
});

describe("the wall as the server writes it", () => {
  it("has the first three pictures in it, and the rest for a page without scripts", async () => {
    document.body.innerHTML = renderToString(<DemoWall />).replaceAll(
      /<(\/?)noscript>/g,
      "<$1s>",
    );
    expect(drawn()).toEqual(upTo(3));
    for (const li of cards().slice(0, 3)) {
      expect(li.querySelector("s")).toBeNull();
      // The lead has both its sides, and only the one in sight is to be fetched.
      for (const img of li.querySelectorAll("img"))
        expect(img.getAttribute("loading")).toBe("lazy");
    }
    for (const li of cards().slice(3)) {
      const [waiting, plain] = li.querySelectorAll("picture");
      expect(waiting.querySelector('img[src*="demos/"], source')).toBeNull();
      expect(waiting.classList.contains("noscript:hidden")).toBe(true);
      expect(plain.parentElement?.localName).toBe("s");
      const img = plain.querySelector("img");
      expect(img?.getAttribute("src")).toMatch(/demos\/[\w-]+\.svg$/);
      expect(img?.getAttribute("loading")).toBe("lazy");
      expect(plain.querySelector("source")?.getAttribute("srcset")).toMatch(
        /-phone\.svg$/,
      );
    }
  });
});
