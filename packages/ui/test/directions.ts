import { afterEach, beforeEach, vi } from "vitest";

const READ = ":dir(rtl)";

const isRtl = (el: Element) =>
  el.closest("[dir]")?.getAttribute("dir") === "rtl";

/**
 * Stands in for what the test DOM leaves out of a `dir`: it answers `:dir()` with false and works
 * no computed `direction` out of one. Here both follow the nearest `dir`, in any window. The two
 * counts are of how often the code under test asked for either.
 */
export function readsDirections() {
  const asked = {
    dir: 0,
    style: 0,
    /** For another window's elements, whose styles are its own window's to work out. */
    in: (other: Document) => standIn(other.defaultView as Window),
  };
  const standIn = (view: Window) => {
    const styleOf = view.getComputedStyle;
    vi.spyOn(view, "getComputedStyle").mockImplementation((el, pseudo) => {
      asked.style++;
      const style = styleOf.call(view, el, pseudo);
      return new Proxy(style, {
        get: (target, key) => {
          if (key === "direction") return isRtl(el) ? "rtl" : "ltr";
          const value = Reflect.get(target, key, target);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    });
  };
  beforeEach(() => {
    asked.dir = 0;
    asked.style = 0;
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (
      this: Element,
      selector: string,
    ) {
      if (selector !== READ) return matches.call(this, selector);
      asked.dir++;
      return isRtl(this);
    });
    standIn(window);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  return asked;
}
