import { act, fireEvent, render, screen } from "@testing-library/react";
import { type CSSProperties, useRef } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  StickyTitle,
  StickyTitleActions,
  StickyTitleSection,
  StickyTitleText,
  StickyTitleTop,
} from "../src/components/sticky-title.tsx";
import {
  drawn,
  partCascaded,
  partDeclaration,
  partDeclarations,
  putAway,
} from "./part-css.ts";

/** happy-dom's observer never calls back: this one is fired by hand. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  observed: Element[] = [];
  /** What it last answered, whether the heading is in sight below its line; nothing yet when new. */
  said: boolean | undefined;
  readonly options: IntersectionObserverInit | undefined;
  private readonly callback: IntersectionObserverCallback;
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.instances.push(this);
  }
  observe(element: Element) {
    this.observed.push(element);
  }
  unobserve() {}
  disconnect() {
    this.observed = [];
  }
  takeRecords() {
    return [];
  }
  /** The heading as the window sees it: `bottom` against the line it leaves sight at. */
  fire({ bottom, line = LINE }: { bottom: number; line?: number }) {
    const entry = {
      isIntersecting: bottom > line && bottom < 900,
      boundingClientRect: { bottom, top: bottom - 40 },
    } as unknown as IntersectionObserverEntry;
    this.callback([entry], this as unknown as IntersectionObserver);
  }
}

const last = () => FakeIntersectionObserver.instances.at(-1);

/** Where the box sticks, down the window: happy-dom lays nothing out. */
const LINE = 56;

function Page({
  watched = true,
  style,
}: {
  watched?: boolean;
  style?: CSSProperties;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <div>
      <StickyTitle watch={heading} className="top-14" style={style}>
        <StickyTitleText>Navigation</StickyTitleText>
        <StickyTitleSection>Trees</StickyTitleSection>
        <StickyTitleActions>
          <StickyTitleTop />
        </StickyTitleActions>
      </StickyTitle>
      {watched && <h1 ref={heading}>Navigation</h1>}
    </div>
  );
}

const box = () =>
  document.querySelector<HTMLElement>("[data-slot=sticky-title]");

/** Renders the page with its box stuck at `LINE`. */
function renderStuck() {
  const result = render(<Page />);
  const element = box();
  if (element) {
    vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
      top: LINE,
    } as DOMRect);
  }
  return result;
}
const bar = () =>
  document.querySelector<HTMLElement>("[data-slot=sticky-title-bar]");

/** The element of a part, which must be there. */
function part(slot: string): Element {
  const found = document.querySelector(`[data-slot=${slot}]`);
  if (!found) throw new Error(`no ${slot}`);
  return found;
}

describe("StickyTitle", () => {
  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders hidden on the server, so the first frame shows nothing", () => {
    const html = renderToString(<Page />);
    expect(html).toContain('data-state="hidden"');
    expect(html).toMatch(/data-slot="sticky-title-bar" inert=""/);
  });

  it("shows once the heading has scrolled wholly past its line, and hides when it comes back", () => {
    renderStuck();
    expect(box()?.dataset.state).toBe("hidden");
    expect(last()?.observed).toEqual([screen.getByRole("heading")]);
    act(() => last()?.fire({ bottom: 20 }));
    expect(box()?.dataset.state).toBe("shown");
    act(() => last()?.fire({ bottom: 90 }));
    expect(box()?.dataset.state).toBe("hidden");
  });

  it("watches from the line it sticks at", () => {
    render(<Page />);
    // happy-dom works out no `top` for a class; the box's own style stands in.
    expect(last()?.options?.rootMargin).toMatch(/^-?0px 0px 0px 0px$/);
    const element = box();
    if (element) element.style.top = "56px";
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(last()?.options?.rootMargin).toBe("-56px 0px 0px 0px");
  });

  describe("under a header that slides away (UI-713)", () => {
    /** The box as the header leaves it: its line, and the step of the slide written on it. */
    const lineAt = async (px: number) => {
      const element = box();
      if (!element) throw new Error("no box");
      vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
        top: px,
      } as DOMRect);
      await act(async () => {
        element.style.top = `${px}px`;
      });
    };
    /**
     * A frame with the heading's foot at `bottom`. As in a browser, an observer answers once when
     * it is new, and after that only as the heading crosses its own line.
     */
    const frame = (bottom: number) =>
      act(() => {
        for (let i = 0; i < 5; i++) {
          const asked = last();
          if (!asked) throw new Error("no observer");
          const line = -Number.parseFloat(asked.options?.rootMargin ?? "0");
          if (asked.said === bottom > line) return;
          asked.said = bottom > line;
          asked.fire({ bottom, line });
        }
        throw new Error("asks for ever");
      });

    /** A page under a header 56 tall, which its box is told of from the start. */
    const renderUnder = () => {
      render(<Page style={{ top: "56px" }} />);
      return lineAt(56);
    };

    it("shows once the heading is past the line the box has gone up to", async () => {
      await renderUnder();
      frame(108);
      // The header goes with the page, and the heading passes the old line on the way.
      await lineAt(20);
      frame(72);
      await lineAt(0);
      frame(30);
      expect(box()?.dataset.state).toBe("hidden");
      frame(-2);
      expect(box()?.dataset.state).toBe("shown");
      // Back up, the header first and the heading after it.
      await lineAt(56);
      frame(40);
      expect(box()?.dataset.state).toBe("shown");
      frame(60);
      expect(box()?.dataset.state).toBe("hidden");
    });

    it("shows where one flick takes the header and the heading away at once", async () => {
      await renderUnder();
      frame(108);
      await lineAt(0);
      frame(-400);
      expect(box()?.dataset.state).toBe("shown");
    });

    it("goes by the line the box settles at, once its transition has ended", async () => {
      await renderUnder();
      await lineAt(30);
      frame(20);
      expect(box()?.dataset.state).toBe("shown");
      // Told to settle at 0, it is still where it was in the first frame of the way there.
      const element = box() as HTMLElement;
      const settled = () => {
        const event = new Event("transitionend", { bubbles: true });
        Object.assign(event, { propertyName: "top" });
        return event;
      };
      element.style.top = "0px";
      await act(async () => {});
      const asked = FakeIntersectionObserver.instances.length;
      // The bar's own transitions pass by.
      act(() => {
        bar()?.dispatchEvent(settled());
      });
      expect(FakeIntersectionObserver.instances).toHaveLength(asked);
      vi.spyOn(element, "getBoundingClientRect").mockReturnValue({
        top: 0,
      } as DOMRect);
      act(() => {
        element.dispatchEvent(settled());
      });
      expect(FakeIntersectionObserver.instances).toHaveLength(asked + 1);
      frame(20);
      expect(box()?.dataset.state).toBe("hidden");
    });

    it("asks nothing more while the page scrolls and the header stands", async () => {
      await renderUnder();
      await lineAt(0);
      frame(-10);
      const asked = FakeIntersectionObserver.instances.length;
      await act(async () => {
        for (let i = 0; i < 20; i++) window.dispatchEvent(new Event("scroll"));
      });
      expect(FakeIntersectionObserver.instances).toHaveLength(asked);
    });
  });

  it("stays hidden while the heading is below the window, not past the line", () => {
    renderStuck();
    // Wholly out of sight, but under the window's foot.
    act(() => last()?.fire({ bottom: 2000 }));
    expect(box()?.dataset.state).toBe("hidden");
  });

  it("shows in a box that scrolls of its own, once the heading has gone above the box", () => {
    renderStuck();
    // Out of sight at the scroller's top edge, which is above the box.
    act(() => last()?.fire({ bottom: 30, line: 40 }));
    expect(box()?.dataset.state).toBe("shown");
  });

  it("draws the hidden bar out of sight, a step up and faded, with the look off too", () => {
    renderStuck();
    expect(box()?.dataset.state).toBe("hidden");
    const hidden = part("sticky-title-bar");
    expect(partCascaded(hidden, "visibility")).toBe(
      drawn("sticky-title-bar", "invisible", "visibility"),
    );
    // A skin of the app's own keeps it out of sight: the base hides it, not the look.
    expect(partDeclaration(hidden, "visibility")?.layer).toBe("orz.base");
    expect(partCascaded(hidden, "opacity")).toBe(
      drawn("sticky-title-bar", "opacity-0", "opacity"),
    );
    expect(partCascaded(hidden, "--tw-translate-y")).toBe(
      drawn("sticky-title-bar", "-translate-y-1", "--tw-translate-y"),
    );
    // It goes as it comes, eased.
    expect(partCascaded(hidden, "transition-property")).toBe(
      drawn(
        "sticky-title-bar",
        "transition-[opacity,translate,visibility]",
        "transition-property",
      ),
    );
  });

  it("draws the shown bar in sight, where it hangs", () => {
    renderStuck();
    act(() => last()?.fire({ bottom: 20 }));
    expect(box()?.dataset.state).toBe("shown");
    const shown = part("sticky-title-bar");
    expect(partCascaded(shown, "visibility")).toBeUndefined();
    expect(partCascaded(shown, "opacity")).toBeUndefined();
    expect(partCascaded(shown, "--tw-translate-y")).toBeUndefined();
  });

  it("has the text go out into its own ground below its foot, and takes no press there (UI-706)", () => {
    renderStuck();
    act(() => last()?.fire({ bottom: 20 }));
    const shown = part("sticky-title-bar");
    const fade = Object.fromEntries(
      [
        ...partDeclarations(
          shown,
          ["content", "position", "top", "height", "pointer-events"],
          { pseudo: "::after" },
        ),
      ].map(([name, { value }]) => [name, value]),
    );
    // Below the bar's box: what the pointer meets there is the text.
    expect(fade).toEqual({
      content: '""',
      position: "absolute",
      top: "100%",
      height: "var(--orz-foot-fade)",
      "pointer-events": "none",
    });
    expect(partCascaded(shown, "--orz-foot-fade")).toBe("20px");
    // From the colour the bar itself is filled with to none of it, so over blank page it is nothing.
    expect(partCascaded(shown, "background-color")).toBe(
      "var(--orz-background)",
    );
    expect(
      partCascaded(shown, "background-image", { pseudo: "::after" }),
    ).toMatch(
      /^linear-gradient\(\s*var\(--orz-background\),.*7px, transparent\s*\)$/,
    );
    expect(partCascaded(shown, "box-shadow")).toBeUndefined();
  });

  it("is put away on paper, where it would lie over the page's own title", () => {
    renderStuck();
    act(() => last()?.fire({ bottom: 20 }));
    expect(putAway(part("sticky-title-bar"))).toBe(false);
    expect(putAway(part("sticky-title-bar"), { print: true })).toBe(true);
  });

  it("gives room from the section first and never from the commands", () => {
    renderStuck();
    act(() => last()?.fire({ bottom: 0 }));
    expect(partCascaded(part("sticky-title-text"), "min-width")).toBe("0");
    expect(partCascaded(part("sticky-title-section"), "min-width")).toBe("0");
    expect(partCascaded(part("sticky-title-section"), "flex-shrink")).toBe(
      "100",
    );
    expect(partCascaded(part("sticky-title-section-icon"), "flex-shrink")).toBe(
      "0",
    );
    expect(partCascaded(part("sticky-title-actions"), "flex-shrink")).toBe("0");
  });

  it("keeps the hidden bar out of the tab order", () => {
    renderStuck();
    expect(bar()?.hasAttribute("inert")).toBe(true);
    act(() => last()?.fire({ bottom: 0 }));
    expect(bar()?.hasAttribute("inert")).toBe(false);
  });

  it("hides the title and the section from a screen reader, which reads them on the page", () => {
    renderStuck();
    act(() => last()?.fire({ bottom: 0 }));
    const text = document.querySelector("[data-slot=sticky-title-text]");
    const section = document.querySelector("[data-slot=sticky-title-section]");
    expect(text?.getAttribute("aria-hidden")).toBe("true");
    expect(section?.getAttribute("aria-hidden")).toBe("true");
    expect(
      screen.getByRole("button", { name: "Back to the top" }),
    ).toBeDefined();
  });

  it("goes back to the top of the page", () => {
    const scroll = vi.fn();
    vi.stubGlobal("scrollTo", scroll);
    renderStuck();
    act(() => last()?.fire({ bottom: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Back to the top" }));
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
  });

  it("stays hidden with no heading to watch", () => {
    render(<Page watched={false} />);
    expect(FakeIntersectionObserver.instances).toEqual([]);
    expect(box()?.dataset.state).toBe("hidden");
  });

  it("stays hidden where the browser has no IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    render(<Page />);
    expect(box()?.dataset.state).toBe("hidden");
  });
});
