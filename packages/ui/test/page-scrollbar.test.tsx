import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import postcss from "postcss";
import { createRef, StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PageScrollbar } from "../src/components/page-scrollbar.tsx";

// How it draws, drags and stays put under a menu was walked in Chromium, Firefox and WebKit (UI-633);
// here is what a change could quietly undo.

const TAILWIND = readFileSync(
  join(import.meta.dirname, "../tailwind.css"),
  "utf8",
);
const HIDDEN = "data-orz-page-scrollbar";
const root = document.documentElement;

/** The page's own rule for it, out of its layer and its query, which happy-dom does not read. */
const pageRule = () => {
  const found: string[] = [];
  postcss.parse(TAILWIND).walkRules((rule) => {
    if (rule.selector.includes(HIDDEN)) found.push(rule.toString());
  });
  return found.join("\n");
};

/** A window 600 high over a page `page` high, with a bar 604 high: 600 for the thumb's way. */
const page = { height: 6000 };
let sheet: HTMLStyleElement;
let observed: Set<Element>;
beforeEach(() => {
  vi.useFakeTimers();
  page.height = 6000;
  sheet = document.createElement("style");
  // Each side of `overflow` by itself, which happy-dom computes none of.
  sheet.textContent = `${pageRule()}
    :root { overflow-y: visible }
    .orz-page-scrollbar { padding: 2px 1px }`;
  document.head.append(sheet);
  vi.spyOn(root, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(root, "scrollHeight", "get").mockImplementation(() => page.height);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(1000, 0, 8, 604),
  );
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    () => Math.max(24, (600 * 600) / page.height),
  );
  observed = new Set();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      mine = new Set<Element>();
      observe(el: Element) {
        this.mine.add(el);
        observed.add(el);
      }
      unobserve(el: Element) {
        this.mine.delete(el);
        observed.delete(el);
      }
      disconnect() {
        for (const el of this.mine) observed.delete(el);
      }
    },
  );
  Element.prototype.setPointerCapture ??= () => {};
  vi.spyOn(Element.prototype, "setPointerCapture").mockReturnValue(undefined);
  vi.spyOn(window, "scrollTo").mockImplementation(((to: ScrollToOptions) => {
    scrolled(to.top ?? 0);
  }) as typeof window.scrollTo);
  scrolled(0);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  sheet.remove();
  document.body.removeAttribute("style");
  root.removeAttribute("data-pointer");
});

function scrolled(y: number) {
  Object.defineProperty(window, "scrollY", { value: y, configurable: true });
  window.dispatchEvent(new Event("scroll"));
}

const over = (el: Element, pointerType = "mouse") =>
  fireEvent(
    el,
    new PointerEvent("pointerover", { bubbles: true, pointerType }),
  );
const pointer = (el: Element, type: string, clientY: number, button = 0) =>
  fireEvent(
    el,
    new PointerEvent(type, {
      bubbles: true,
      isPrimary: true,
      button,
      clientY,
      pointerId: 1,
      pointerType: "mouse",
    }),
  );

/** The bar on a page with a sidebar beside its main column. */
function mount(ofMain = false) {
  const area = createRef<HTMLElement>();
  const view = render(
    <>
      <aside>mailboxes</aside>
      <main ref={area}>threads</main>
      <PageScrollbar area={ofMain ? area : undefined} />
    </>,
  );
  const get = (selector: string) => {
    const found = view.container.querySelector<HTMLElement>(selector);
    if (found === null) throw new Error(`no ${selector}`);
    return found;
  };
  const bar = get(".orz-page-scrollbar");
  return {
    ...view,
    bar,
    thumb: get(".orz-page-scrollbar-thumb"),
    main: get("main"),
    aside: get("aside"),
    shown: () => bar.hasAttribute("data-shown"),
  };
}

describe("PageScrollbar and the browser's own bar", () => {
  it("hides that one by an attribute on the root, and writes no overflow (UI-633)", () => {
    const { unmount } = mount();
    expect(root.hasAttribute(HIDDEN)).toBe(true);
    // One on <html> and a menu's `overflow: hidden` makes <body> a scroller, and every sticky part
    // scrolls away with it.
    for (const el of [root, document.body])
      expect(el.getAttribute("style") ?? "").toBe("");
    expect(pageRule()).toContain("scrollbar-width: none");
    expect(pageRule()).not.toContain("overflow");
    unmount();
    expect(root.hasAttribute(HIDDEN)).toBe(false);
  });

  it("keeps it hidden while another page's bar is there, and under StrictMode", () => {
    const first = mount();
    const second = render(
      <StrictMode>
        <PageScrollbar />
      </StrictMode>,
    );
    first.unmount();
    expect(root.hasAttribute(HIDDEN)).toBe(true);
    second.unmount();
    expect(root.hasAttribute(HIDDEN)).toBe(false);
  });

  it("leaves it to a page without the library's rules, and draws none", () => {
    sheet.remove();
    const { shown } = mount();
    expect(root.hasAttribute(HIDDEN)).toBe(false);
    scrolled(100);
    expect(shown()).toBe(false);
  });

  it("leaves a finger the system's", () => {
    root.setAttribute("data-pointer", "coarse");
    const { shown, main } = mount();
    expect(root.hasAttribute(HIDDEN)).toBe(false);
    scrolled(100);
    over(main);
    expect(shown()).toBe(false);
    // Nor does the rule hide it there, on a page the server marked.
    expect(TAILWIND).toMatch(
      new RegExp(
        `@media not \\(pointer: coarse\\) \\{\\s*:root\\[${HIDDEN}\\]`,
      ),
    );
  });

  it("is served as it mounts", async () => {
    const element = <PageScrollbar gap={5} className="top-2" />;
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    document.body.append(container);
    const onRecoverableError = vi.fn();
    const mounted = await act(async () =>
      hydrateRoot(container, element, { onRecoverableError }),
    );
    expect(onRecoverableError).not.toHaveBeenCalled();
    act(() => mounted.unmount());
    container.remove();
  });
});

describe("PageScrollbar comes and goes", () => {
  it("comes up as the page scrolls, and goes a while after", () => {
    const { shown } = mount();
    expect(shown()).toBe(false);
    scrolled(100);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(1200);
    scrolled(200);
    vi.advanceTimersByTime(1200);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(200);
    expect(shown()).toBe(false);
  });

  it("comes up over its area alone, and stays while the pointer is there or on it", () => {
    const { shown, main, aside, bar } = mount(true);
    over(aside);
    expect(shown()).toBe(false);
    over(main);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(shown()).toBe(true);
    over(bar);
    vi.advanceTimersByTime(5000);
    expect(shown()).toBe(true);
    over(aside);
    vi.advanceTimersByTime(1400);
    expect(shown()).toBe(false);
    over(main, "touch");
    expect(shown()).toBe(false);
  });

  it("comes up over an open ModalPage, which the window scrolls as well", () => {
    const { shown } = mount(true);
    const modal = document.createElement("div");
    modal.className = "orz-modal-page";
    modal.innerHTML = "<p>a thread</p>";
    document.body.append(modal);
    over(modal.firstElementChild as Element);
    expect(shown()).toBe(true);
    modal.remove();
  });

  it("goes once the pointer leaves the window", () => {
    const { shown, main } = mount();
    over(main);
    fireEvent(
      main,
      new PointerEvent("pointerout", { bubbles: true, relatedTarget: null }),
    );
    vi.advanceTimersByTime(1400);
    expect(shown()).toBe(false);
  });

  it("has nothing to show on a page that fits, nor under a scroll lock", () => {
    const { shown, main, aside } = mount(true);
    page.height = 600;
    over(main);
    expect(shown()).toBe(false);
    page.height = 6000;
    document.body.style.overflowY = "hidden";
    over(main);
    expect(shown()).toBe(false);
    // Nor does it wait for the pointer to leave and come back, once the menu has gone.
    document.body.style.overflowY = "";
    over(main);
    expect(shown()).toBe(true);
    over(aside);
  });

  it("stays where it is as a lock comes", () => {
    const { shown, main, thumb } = mount();
    over(main);
    scrolled(2700);
    const { translate } = thumb.style;
    document.body.style.overflowY = "hidden";
    expect(shown()).toBe(true);
    expect(thumb.style.translate).toBe(translate);
  });

  it("watches the page's size only while it is out", () => {
    const { shown, bar } = mount();
    expect(observed.size).toBe(0);
    scrolled(100);
    expect(observed).toContain(root);
    expect(observed).toContain(document.body);
    // What stands in <body>, for a page whose own two are as tall as the window and never grow.
    expect(observed).toContain(document.body.firstElementChild);
    // And itself, below a header that grows.
    expect(observed).toContain(bar);
    vi.advanceTimersByTime(1400);
    expect(shown()).toBe(false);
    expect(observed.size).toBe(0);
  });
});

describe("PageScrollbar's thumb", () => {
  it("is as much of the bar as the window is of the page, and as far along", () => {
    const { thumb } = mount();
    scrolled(2700);
    expect(thumb.style.height).toBe("10%");
    // Half of the 5400 there is to scroll, half of the 540 there is to go.
    expect(thumb.style.translate).toBe("0 270px");
    // Pulled past its end.
    scrolled(9000);
    expect(thumb.style.translate).toBe("0 540px");
    scrolled(-50);
    expect(thumb.style.translate).toBe("0 0px");
  });

  it("scrolls the page as it is dragged, at once", () => {
    const { thumb, bar } = mount();
    scrolled(0);
    pointer(thumb, "pointerdown", 10);
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(bar.hasAttribute("data-held")).toBe(true);
    pointer(bar, "pointermove", 64);
    // A page that scrolls smoothly would trail the pointer.
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: 540,
      behavior: "instant",
    });
    pointer(bar, "lostpointercapture", 64);
    expect(bar.hasAttribute("data-held")).toBe(false);
    vi.mocked(window.scrollTo).mockClear();
    pointer(bar, "pointermove", 200);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("comes to a press beside it, by its middle, and is dragged on from there", () => {
    const { bar } = mount();
    scrolled(0);
    pointer(bar, "pointerdown", 302);
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: 2700,
      behavior: "instant",
    });
    pointer(bar, "pointermove", 356);
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: 3240,
      behavior: "instant",
    });
  });

  it("is not dragged under a scroll lock, nor by another button", () => {
    const { thumb, bar } = mount();
    scrolled(0);
    pointer(thumb, "pointerdown", 10, 2);
    pointer(bar, "pointermove", 64);
    document.body.style.overflowY = "hidden";
    pointer(thumb, "pointerdown", 10);
    pointer(bar, "pointermove", 64);
    pointer(bar, "pointerdown", 302);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it("takes neither the focus nor a place among the page's stops", () => {
    const { bar, thumb } = mount();
    expect(bar.getAttribute("aria-hidden")).toBe("true");
    for (const el of [bar, thumb]) expect(el.tabIndex).toBe(-1);
    // `false` says the default was prevented: a press would blur what has the focus.
    expect(fireEvent.mouseDown(thumb)).toBe(false);
  });
});
