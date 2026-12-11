import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  StickyTitle,
  StickyTitleActions,
  StickyTitleSection,
  StickyTitleText,
  StickyTitleTop,
} from "../src/components/sticky-title.tsx";

/** happy-dom's observer never calls back: this one is fired by hand. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  observed: Element[] = [];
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

function Page({ watched = true }: { watched?: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  return (
    <div>
      <StickyTitle watch={heading} className="top-14">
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
