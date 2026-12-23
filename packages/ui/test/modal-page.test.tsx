import { act, fireEvent, render, screen } from "@testing-library/react";
import { type ComponentProps, StrictMode, useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ModalPage,
  ModalPageBehind,
  ModalPageClose,
  ModalPageCloseButton,
  ModalPageContent,
  ModalPageTitle,
} from "../src/components/modal-page.tsx";
import { useScrollInsets } from "../src/hooks/scroll-insets.ts";
import { addToastRegion } from "../src/lib/toast-region.ts";
import { partCascaded, partDeclaration } from "./part-css.ts";

// The page under test, as measured on a 1152×800 window: a 56px header, the
// collection behind 2000px tall under it, the window scrolled to 1249 in it,
// and an 8px foot of the app's own after everything. happy-dom lays nothing out,
// so the numbers come from what the stubs read off the elements: whether the
// collection and the page are held (out of the flow) or not, and the page's
// height, 1600 while it is stretched to measure what follows it, else 900.
const HEADER = 56;
const BEHIND = 2000;
const FOOT = 8;
const Y = 1249;

const behindFrame = () =>
  document.querySelector<HTMLElement>('[data-slot="modal-page-behind"]');
const layer = () =>
  document.querySelector<HTMLElement>('[data-slot="modal-page"]');
const panel = () => screen.getByRole("dialog");
const scrim = () =>
  document.querySelector<HTMLElement>('[data-slot="modal-page-scrim"]');

let page: { y: number };

function stubLayout(behind = BEHIND) {
  page = { y: Y };
  vi.spyOn(window, "scrollY", "get").mockImplementation(() => page.y);
  vi.spyOn(window, "scrollTo").mockImplementation(((
    to: ScrollToOptions | number,
    top?: number,
  ) => {
    page.y = typeof to === "number" ? (top ?? 0) : (to.top ?? page.y);
  }) as typeof window.scrollTo);
  const behindIn = () => behindFrame()?.style.position !== "fixed";
  const layerIn = () => {
    const el = layer();
    return el !== null && el.parentElement?.style.position !== "fixed";
  };
  const layerHeight = (el: HTMLElement) =>
    el.style.getPropertyValue("--orz-modal-page-min-height") === "200dvh"
      ? 1600
      : 900;
  const root = document.documentElement;
  vi.spyOn(root, "scrollHeight", "get").mockImplementation(
    () =>
      HEADER +
      (behindIn() ? behind : 0) +
      (layerIn() ? layerHeight(layer() as HTMLElement) : 0) +
      FOOT,
  );
  vi.spyOn(root, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.dataset.slot === "modal-page" ? layerHeight(this) : 0;
    },
  );
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const el = this as HTMLElement;
      let top = 0;
      let height = 0;
      if (el.dataset.testid === "collection") {
        top = HEADER;
        height = behind;
      } else if (el.dataset.slot === "modal-page") {
        top = HEADER + (behindIn() ? behind : 0);
        height = layerHeight(el);
      } else if (el.dataset.h !== undefined) {
        // A bar or a composer a page declares to useScrollInsets.
        height = Number(el.dataset.h);
      }
      const view = top - page.y;
      return {
        top: view,
        bottom: view + height,
        height,
        left: 0,
        right: 1152,
        width: 1152,
        x: 0,
        y: view,
        toJSON() {},
      } as DOMRect;
    },
  );
}

/** As a browser that has the stylesheet: the page fades out over a closing animation. */
function animated() {
  const original = globalThis.getComputedStyle;
  vi.spyOn(globalThis, "getComputedStyle").mockImplementation((el, pseudo) => {
    const style = original(el, pseudo);
    if ((el as HTMLElement).dataset?.slot !== "modal-page") return style;
    return new Proxy(style, {
      get: (target, key) =>
        key === "animationName" ? "exit" : Reflect.get(target, key),
    });
  });
}

type ContentProps = Omit<ComponentProps<typeof ModalPageContent>, "children">;

function App({
  initiallyOpen = false,
  onOpenChange,
  closeHref,
  content,
}: {
  initiallyOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  closeHref?: string;
  content?: ContentProps;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <div>
      <header>
        <input aria-label="Search" />
      </header>
      <ModalPage
        open={open}
        onOpenChange={(next) => {
          onOpenChange?.(next);
          setOpen(next);
        }}
        closeHref={closeHref}
      >
        <ModalPageBehind data-testid="collection">
          <button type="button" onClick={() => setOpen(true)}>
            Fix the build
          </button>
        </ModalPageBehind>
        <ModalPageContent {...content}>
          <ModalPageTitle>Fix the build</ModalPageTitle>
          <input aria-label="Title" />
          <textarea aria-label="Comment" />
          {/* An editor's content, as CodeMirror's is. */}
          <div
            data-testid="editor"
            contentEditable
            suppressContentEditableWarning
          />
          <input type="checkbox" aria-label="Done" />
          <input type="range" aria-label="Estimate" />
          <select aria-label="Status">
            <option>Todo</option>
          </select>
          <button type="button">Watch</button>
          <ModalPageClose>Cancel</ModalPageClose>
        </ModalPageContent>
      </ModalPage>
    </div>
  );
}

const row = () => screen.getByRole("button", { name: "Fix the build" });

/** Opens the page as a click on the row does, with the row focused first. */
function openFromRow() {
  const opener = row();
  opener.focus();
  fireEvent.click(opener);
  return opener;
}

function pressEscape(
  target: Element = document.activeElement ?? document.body,
) {
  fireEvent.keyDown(target, { key: "Escape" });
}

beforeEach(() => {
  stubLayout();
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("style");
});

describe("ModalPage opening", () => {
  it("holds what is behind where it stands and hands the window to the page", () => {
    render(<App />);
    openFromRow();

    const frame = behindFrame() as HTMLElement;
    const [before, box, after] = [...frame.children] as HTMLElement[];
    expect(frame.style).toMatchObject({
      display: "block",
      position: "fixed",
      top: "0px",
      bottom: "0px",
      left: "0px",
      width: "1152px",
      overflow: "hidden",
      zIndex: "0",
    });
    expect(frame.scrollTop).toBe(Y);
    expect(before?.hidden).toBe(false);
    expect(before?.style.height).toBe(`${HEADER}px`);
    expect(box?.style.minHeight).toBe(`${BEHIND}px`);
    // The rest of the document after the collection: the page, 900, and the foot.
    expect(after?.hidden).toBe(false);
    expect(after?.style.height).toBe(`${900 + FOOT}px`);
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: 0,
      behavior: "instant",
    });
    // The page reaches the window's foot: all of it but the header above it
    // and the app's foot after it.
    expect(layer()?.style.getPropertyValue("--orz-modal-page-min-height")).toBe(
      `calc(100dvh - ${HEADER + FOOT}px)`,
    );
  });

  it("makes what is behind inert and covered, and the page a dialog named by its title", () => {
    render(<App />);
    const frame = behindFrame() as HTMLElement;
    expect(frame.hasAttribute("inert")).toBe(false);
    expect(frame.dataset.state).toBeUndefined();
    openFromRow();

    expect(frame.hasAttribute("inert")).toBe(true);
    expect(frame.dataset.state).toBe("covered");
    const dialog = panel();
    const title = screen.getByRole("heading", { name: "Fix the build" });
    expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
    expect(title.id).not.toBe("");
    // The header stays in reach, so the page is no aria-modal dialog.
    expect(dialog.hasAttribute("aria-modal")).toBe(false);
  });

  // The server's stand-in takes what is behind out of the flow, and on a
  // page opened later it would do so as React commits, a layout read in
  // any effect before the opening's pulling the window up the shorter page.
  it("puts the server's stand-in on only for a page loaded open, until it is held", () => {
    const { unmount } = render(<App />);
    const frame = behindFrame() as HTMLElement;
    const seen: (string | undefined)[] = [];
    const watch = new MutationObserver(() => seen.push(frame.dataset.hold));
    watch.observe(frame, { attributeFilter: ["data-hold"] });
    openFromRow();
    expect(watch.takeRecords()).toEqual([]);
    expect(seen).toEqual([]);
    watch.disconnect();
    unmount();

    render(<App initiallyOpen />);
    const loaded = behindFrame() as HTMLElement;
    expect(loaded.dataset.hold).toBeUndefined();
    expect(loaded.style.position).toBe("fixed");
    expect(loaded.dataset.state).toBe("covered");
  });

  it("keeps the scroll bar's room where the document had one", () => {
    render(<App />);
    openFromRow();
    const root = document.documentElement;
    expect(root.style.getPropertyValue("scrollbar-gutter")).toBe("stable");

    pressEscape(panel());
    expect(root.style.getPropertyValue("scrollbar-gutter")).toBe("");
  });

  // The page is in the document as the opening runs, and longer than the
  // window: whether there was a scroll bar is asked without it.
  it("keeps no room for a scroll bar the document did not have", () => {
    vi.restoreAllMocks();
    stubLayout(600);
    render(<App />);
    openFromRow();
    expect(
      document.documentElement.style.getPropertyValue("scrollbar-gutter"),
    ).toBe("");
  });
});

describe("ModalPage under StrictMode", () => {
  // Its opening effect runs, cleans up and runs again with no render between.
  it("ends open as it would have, and closes back to the row", () => {
    render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    const opener = openFromRow();
    const frame = behindFrame() as HTMLElement;
    expect(frame.style.position).toBe("fixed");
    expect(frame.scrollTop).toBe(Y);
    expect(frame.hasAttribute("inert")).toBe(true);
    expect(frame.dataset.state).toBe("covered");
    expect(layer()?.parentElement?.getAttribute("style")).toBeNull();
    expect(page.y).toBe(0);
    expect(document.activeElement).toBe(panel());

    pressEscape();
    expect(page.y).toBe(Y);
    expect(document.activeElement).toBe(opener);
  });
});

/** The collection with a sticky bar of its own, and a page with a composer at its foot. */
function PagesWithInsets() {
  const [open, setOpen] = useState(false);
  return (
    <ModalPage open={open} onOpenChange={setOpen}>
      <ModalPageBehind data-testid="collection">
        <Declares edge="top" h="40" />
        <button type="button" onClick={() => setOpen(true)}>
          Fix the build
        </button>
      </ModalPageBehind>
      <ModalPageContent>
        {open && <Declares edge="bottom" h="93" />}
      </ModalPageContent>
    </ModalPage>
  );
}

function Declares({ edge, h }: { edge: "top" | "bottom"; h: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollInsets({ [edge]: [ref] });
  return <div ref={ref} data-h={h} />;
}

describe("ModalPage with useScrollInsets on both pages", () => {
  const padding = () => ({
    top: document.documentElement.style.scrollPaddingTop,
    bottom: document.documentElement.style.scrollPaddingBottom,
  });

  it("counts the page's overlays and not the covered collection's, until it closes", () => {
    render(<PagesWithInsets />);
    expect(padding()).toEqual({ top: "48px", bottom: "0px" });

    openFromRow();
    expect(padding()).toEqual({ top: "8px", bottom: "93px" });

    pressEscape(panel());
    expect(padding()).toEqual({ top: "48px", bottom: "0px" });
  });
});

describe("ModalPage focus", () => {
  it("moves the focus to the page and back to the row that opened it", () => {
    render(<App />);
    const opener = openFromRow();
    expect(document.activeElement).toBe(panel());

    const focus = vi.spyOn(opener, "focus");
    pressEscape();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  // happy-dom's click moves no focus, which is Safari's press on a link.
  it("hands the focus back to a row its press left unfocused (UI-249)", () => {
    render(<App />);
    expect(document.activeElement).toBe(document.body);
    fireEvent.pointerDown(row());
    fireEvent.click(row());
    expect(document.activeElement).toBe(panel());

    pressEscape();
    expect(document.activeElement).toBe(row());
  });

  it("lets the caller place the focus as it opens and as it closes", () => {
    const onOpenAutoFocus = vi.fn((event: Event) => {
      event.preventDefault();
      screen.getByRole("textbox", { name: "Comment" }).focus();
    });
    const onCloseAutoFocus = vi.fn((event: Event) => {
      event.preventDefault();
      screen.getByRole("textbox", { name: "Search" }).focus();
    });
    render(<App content={{ onOpenAutoFocus, onCloseAutoFocus }} />);
    openFromRow();
    expect(onOpenAutoFocus).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Comment" }),
    );

    act(() => {
      fireEvent.click(scrim() as HTMLElement);
    });
    expect(onCloseAutoFocus).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(
      screen.getByRole("textbox", { name: "Search" }),
    );
  });
});

describe("ModalPage Escape", () => {
  it.each([
    ["a text field", () => screen.getByRole("textbox", { name: "Title" })],
    ["a textarea", () => screen.getByRole("textbox", { name: "Comment" })],
    ["an editor", () => screen.getByTestId("editor")],
  ])(
    "takes the focus out of %s first, and closes on the second",
    (_, field) => {
      const onOpenChange = vi.fn();
      render(<App onOpenChange={onOpenChange} />);
      openFromRow();
      field().focus();

      pressEscape();
      expect(document.activeElement).toBe(panel());
      expect(onOpenChange).not.toHaveBeenCalled();

      pressEscape();
      expect(onOpenChange).toHaveBeenCalledWith(false);
      expect(screen.queryByRole("dialog")).toBeNull();
    },
  );

  it.each([
    ["a checkbox", () => screen.getByRole("checkbox", { name: "Done" })],
    ["a slider", () => screen.getByRole("slider", { name: "Estimate" })],
    ["a select", () => screen.getByRole("combobox", { name: "Status" })],
    ["a button", () => screen.getByRole("button", { name: "Watch" })],
  ])("closes at once from %s", (_, control) => {
    render(<App />);
    openFromRow();
    control().focus();
    pressEscape();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves the key to a field outside the page", () => {
    render(<App />);
    openFromRow();
    const search = screen.getByRole("textbox", { name: "Search" });
    search.focus();
    pressEscape();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(document.activeElement).toBe(search);
  });

  it("does nothing with a key something inside used, or one picking a character", () => {
    render(<App />);
    openFromRow();
    const watch = screen.getByRole("button", { name: "Watch" });
    watch.focus();
    const used = (event: Event) => event.preventDefault();
    watch.addEventListener("keydown", used);
    pressEscape();
    watch.removeEventListener("keydown", used);
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(watch, { key: "Escape", isComposing: true });
    fireEvent.keyDown(watch, { key: "Escape", keyCode: 229 });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(document.activeElement).toBe(watch);
  });

  it("takes the focus back to the page from a toast, and stays open", () => {
    const region = document.createElement("section");
    const action = document.createElement("button");
    region.append(action);
    document.body.append(region);
    const remove = addToastRegion(region);
    try {
      render(<App />);
      openFromRow();
      action.focus();
      pressEscape();
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(document.activeElement).toBe(panel());
    } finally {
      remove();
      region.remove();
    }
  });

  it("stays open when onEscapeKeyDown prevents it", () => {
    const onEscapeKeyDown = vi.fn((event: KeyboardEvent) =>
      event.preventDefault(),
    );
    render(<App content={{ onEscapeKeyDown }} />);
    openFromRow();
    pressEscape();
    expect(onEscapeKeyDown).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("ModalPage scrim", () => {
  it("closes on a click", () => {
    const onOpenChange = vi.fn();
    render(<App onOpenChange={onOpenChange} />);
    openFromRow();
    fireEvent.click(scrim() as HTMLElement);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("stays open on a right click or a control-click", () => {
    render(<App />);
    openFromRow();
    fireEvent.click(scrim() as HTMLElement, { button: 2 });
    fireEvent.click(scrim() as HTMLElement, { button: 0, ctrlKey: true });
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("stays open when onScrimClick prevents it", () => {
    const onScrimClick = vi.fn((event: { preventDefault(): void }) =>
      event.preventDefault(),
    );
    render(<App content={{ onScrimClick }} />);
    openFromRow();
    fireEvent.click(scrim() as HTMLElement);
    expect(onScrimClick).toHaveBeenCalledOnce();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("takes no click while it fades out", () => {
    animated();
    const onOpenChange = vi.fn();
    render(<App onOpenChange={onOpenChange} />);
    openFromRow();
    expect(
      partCascaded(scrim() as HTMLElement, "pointer-events"),
    ).toBeUndefined();
    pressEscape();
    expect(onOpenChange).toHaveBeenCalledTimes(1);
    expect(scrim()?.dataset.state).toBe("closed");
    // Kept with the look off: what lets the page behind take the click.
    const pointer = partDeclaration(scrim() as HTMLElement, "pointer-events");
    expect(pointer?.value).toBe("none");
    expect(pointer?.layer).toBe("orz.base");
    fireEvent.click(scrim() as HTMLElement);
    expect(onOpenChange).toHaveBeenCalledTimes(1);
  });
});

describe("ModalPage close controls", () => {
  it("closes on a plain click, its default prevented", () => {
    render(<App />);
    openFromRow();
    const cancel = screen.getByRole("button", { name: "Cancel" });
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => {
      cancel.dispatchEvent(click);
    });
    expect(click.defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("leaves a click a router's link has handled to the router, and a modified click to the browser", () => {
    const onOpenChange = vi.fn();
    render(
      <ModalPage defaultOpen onOpenChange={onOpenChange}>
        <ModalPageBehind data-testid="collection" />
        <ModalPageContent showCloseButton={false}>
          <ModalPageClose asChild>
            <a href="/tasks" onClick={(event) => event.preventDefault()}>
              Routed
            </a>
          </ModalPageClose>
          <ModalPageClose asChild>
            <a href="/tasks">Back to tasks</a>
          </ModalPageClose>
        </ModalPageContent>
      </ModalPage>,
    );
    fireEvent.click(screen.getByRole("link", { name: "Routed" }));
    const plain = screen.getByRole("link", { name: "Back to tasks" });
    fireEvent.click(plain, { ctrlKey: true });
    fireEvent.click(plain, { metaKey: true });
    fireEvent.click(plain, { button: 1 });
    expect(onOpenChange).not.toHaveBeenCalled();

    fireEvent.click(plain);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("draws the X and every close button as links to closeHref", () => {
    const onOpenChange = vi.fn();
    render(
      <ModalPage defaultOpen closeHref="/tasks" onOpenChange={onOpenChange}>
        <ModalPageBehind data-testid="collection" />
        <ModalPageContent>
          <ModalPageCloseButton data-testid="in-title" />
        </ModalPageContent>
      </ModalPage>,
    );
    const links = screen.getAllByRole("link", { name: "Close" });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link.getAttribute("href")).toBe("/tasks");

    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    act(() => {
      links[1]?.dispatchEvent(click);
    });
    expect(click.defaultPrevented).toBe(true);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("draws the X as a button without closeHref, and leaves it out on request", () => {
    const { rerender } = render(
      <ModalPage defaultOpen>
        <ModalPageBehind data-testid="collection" />
        <ModalPageContent />
      </ModalPage>,
    );
    expect(screen.getByRole("button", { name: "Close" }).tagName).toBe(
      "BUTTON",
    );
    rerender(
      <ModalPage defaultOpen>
        <ModalPageBehind data-testid="collection" />
        <ModalPageContent showCloseButton={false} />
      </ModalPage>,
    );
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
  });
});

describe("ModalPage closing", () => {
  it("holds the page where it stands, gives the window back and unmounts once faded", () => {
    animated();
    render(<App />);
    const opener = openFromRow();
    // The reader scrolls down the page.
    window.scrollTo(0, 700);

    pressEscape();
    const own = layer()?.parentElement as HTMLElement;
    expect(own.style).toMatchObject({
      position: "fixed",
      top: "0px",
      bottom: "0px",
      zIndex: "38",
    });
    expect(own.scrollTop).toBe(700);
    expect(own.firstElementChild?.getAttribute("style")).toBe(
      `height: ${HEADER}px;`,
    );
    expect(layer()?.hasAttribute("inert")).toBe(true);
    const frame = behindFrame() as HTMLElement;
    expect(frame.getAttribute("style")).toBeNull();
    expect(frame.hasAttribute("inert")).toBe(false);
    expect(frame.dataset.state).toBeUndefined();
    expect(window.scrollTo).toHaveBeenLastCalledWith({
      top: Y,
      behavior: "instant",
    });
    expect(document.activeElement).toBe(opener);

    fireEvent.animationEnd(layer() as HTMLElement);
    expect(layer()).toBeNull();
    expect(scrim()).toBeNull();
  });

  it("ignores an animation of something inside the page ending", () => {
    animated();
    render(<App />);
    openFromRow();
    pressEscape();
    fireEvent.animationEnd(screen.getByRole("button", { name: "Watch" }));
    expect(layer()).not.toBeNull();
  });

  it("unmounts at once where nothing animates", () => {
    render(<App />);
    openFromRow();
    pressEscape();
    expect(layer()).toBeNull();
  });

  it("leaves the window alone when it unmounts whole", () => {
    const view = render(<App />);
    openFromRow();
    const calls = vi.mocked(window.scrollTo).mock.calls.length;
    const focus = vi.spyOn(row(), "focus");
    view.unmount();
    expect(vi.mocked(window.scrollTo).mock.calls.length).toBe(calls);
    expect(focus).not.toHaveBeenCalled();
    expect(
      document.documentElement.style.getPropertyValue("scrollbar-gutter"),
    ).toBe("");
  });
});

describe("ModalPage parts outside one", () => {
  it("renders a title as it is and no close button", () => {
    render(
      <article>
        <ModalPageTitle>Fix the build</ModalPageTitle>
        <ModalPageCloseButton />
      </article>,
    );
    const title = screen.getByRole("heading", { name: "Fix the build" });
    expect(title.tagName).toBe("H2");
    expect(title.hasAttribute("id")).toBe(false);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
