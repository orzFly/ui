import { act, fireEvent } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "../src/components/dialog.tsx";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
  there,
} from "./other-window.tsx";

// Radix locks the scrolling of this window under a select or a modal popover, whichever window that is
// in: a page with one open in its Picture-in-Picture window scrolled no more (UI-654). That the wheel
// and a finger do scroll it, and a dialog's page still not, was measured in the browsers.

ownRealm();
afterEach(closeWindows);

const settle = () => act(() => new Promise((done) => setTimeout(done, 30)));

/** Whether the browser may scroll by what is done over `target` in this window. */
function scrolls(target: Element = document.body): boolean {
  const init = { bubbles: true, cancelable: true, deltaY: 60 };
  const point = { clientX: 5, clientY: 5, identifier: 1, target };
  const wheel = new WheelEvent("wheel", init);
  const move = new TouchEvent("touchmove", {
    ...init,
    touches: [point as unknown as Touch],
    changedTouches: [point as unknown as Touch],
  });
  target.dispatchEvent(wheel);
  target.dispatchEvent(move);
  expect(move.defaultPrevented).toBe(wheel.defaultPrevented);
  return !wheel.defaultPrevented;
}
/** The locks the page of this window is under, as Radix counts them. */
const locks = () => document.body.getAttribute("data-scroll-locked");
const expectFree = () => {
  expect(locks()).toBeNull();
  expect(scrolls()).toBe(true);
};
const expectLocked = () => {
  expect(locks()).toBe("1");
  expect(scrolls()).toBe(false);
};

const select = (open: boolean) => (
  <Select open={open}>
    <SelectTrigger aria-label="Size">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem value="One">One</SelectItem>
    </SelectContent>
  </Select>
);
const popover = (open: boolean, inside?: ReactNode) => (
  <Popover modal open={open}>
    <PopoverTrigger>Open</PopoverTrigger>
    <PopoverContent aria-label="Layer">
      <input aria-label="Name" />
      {inside}
    </PopoverContent>
  </Popover>
);
const LAYERS: Record<string, (open: boolean) => ReactNode> = {
  select,
  "modal popover": (open) => popover(open),
};
const dialog = (open: boolean) => (
  <Dialog open={open}>
    <DialogContent>
      <DialogTitle>Here</DialogTitle>
      <DialogDescription>In this window.</DialogDescription>
    </DialogContent>
  </Dialog>
);

describe.each(Object.entries(LAYERS))("a %s in another window", (_, layer) => {
  /** The layer there and a dialog here, each open or not. */
  async function draw() {
    const doc = openWindow();
    const page = (open: { there: boolean; here: boolean }) => (
      <>
        {there(
          doc,
          <>
            <p>Behind</p>
            {layer(open.there)}
          </>,
        )}
        {dialog(open.here)}
      </>
    );
    const { rerender, unmount } = renderThere(doc, null);
    const show = async (at: boolean, here: boolean) => {
      rerender(page({ there: at, here }));
      await settle();
    };
    await show(false, false);
    expectFree();
    return { doc, show, unmount };
  }

  it("holds its own page, and leaves this one scrolling", async () => {
    const { doc, show } = await draw();
    await show(true, false);
    expectFree();
    expect(doc.documentElement.style.overflow).toBe("hidden");
    // What else a modal layer does there stands.
    const behind = doc.querySelector("p") as HTMLElement;
    expect(behind.closest("[aria-hidden=true]")).not.toBeNull();
    expect(doc.activeElement?.closest("[data-state=open]")).not.toBeNull();
    await show(false, false);
    expectFree();
    expect(doc.documentElement.style.overflow).toBe("");
  });

  it("lets go of nothing a dialog here holds, whichever opens and closes first", async () => {
    const { show, unmount } = await draw();
    for (const hereFirst of [true, false])
      for (const hereLast of [true, false]) {
        await show(!hereFirst, hereFirst);
        await show(true, true);
        expectLocked();
        await show(!hereLast, hereLast);
        if (hereLast) expectLocked();
        else expectFree();
        await show(false, false);
        expectFree();
      }
    // Both at once, and both gone at once.
    await show(true, true);
    expectLocked();
    await show(false, false);
    expectFree();
    await show(true, true);
    unmount();
    await settle();
    expectFree();
  });

  // The last lock alone judges, and to the layer's there all of this window is outside (UI-661).
  it("leaves what a dialog here holds scrolling, under it", async () => {
    const { show } = await draw();
    await show(false, true);
    await show(true, true);
    const own = document.querySelector("[role=dialog] h2") as HTMLElement;
    expect(scrolls(own)).toBe(true);
    expectLocked();
  });

  it("changes no event for the page's own listeners", async () => {
    const { show } = await draw();
    await show(true, false);
    const map = document.body.appendChild(document.createElement("div"));
    const heard = vi.fn((event: Event) => {
      expect(event.cancelable).toBe(true);
      event.preventDefault();
    });
    map.addEventListener("wheel", heard);
    map.addEventListener("touchmove", heard);
    expect(scrolls(map)).toBe(false);
    expect(heard).toHaveBeenCalledTimes(2);
    map.remove();
  });
});

it("a select in a popover there leaves this window scrolling, one closed after the other", async () => {
  const doc = openWindow();
  const { rerender } = renderThere(doc, popover(false, select(false)));
  for (const [outer, inner] of [
    [true, false],
    [true, true],
    [true, false],
    [true, true],
    [false, false],
  ] as const) {
    rerender(there(doc, popover(outer, select(inner))));
    await settle();
    expectFree();
  }
});

it("counts right where React runs each effect twice", async () => {
  const doc = openWindow();
  const page = (open: boolean) => (
    <StrictMode>
      {there(
        doc,
        <>
          {select(open)}
          {popover(open)}
        </>,
      )}
      {dialog(true)}
    </StrictMode>
  );
  const { rerender } = renderThere(doc, null);
  for (const open of [false, true, false, true, false]) {
    rerender(page(open));
    await settle();
    expectLocked();
  }
});

describe("a FilterMenu on a phone", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      // No fine pointer, and narrower than any breakpoint.
      matches: /coarse|max-width/.test(query),
      media: query,
      addEventListener() {},
      removeEventListener() {},
    }));
  });
  it("is a sheet there, and leaves this window scrolling", async () => {
    const doc = openWindow();
    const view = doc.defaultView as Window;
    view.matchMedia = window.matchMedia;
    renderThere(
      doc,
      <FilterMenu
        query=""
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: "a", label: "Alpha" }] }]}
        renderRow={(row) => row.id}
        onSelect={() => {}}
        listLabel="Rows"
      >
        <button type="button">Filter</button>
      </FilterMenu>,
    );
    fireEvent.click(doc.querySelector("button") as HTMLElement);
    await settle();
    expect(doc.querySelector('[data-form="sheet"]')).not.toBeNull();
    expect(doc.documentElement.style.overflow).toBe("hidden");
    expectFree();
  });
});
