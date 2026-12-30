import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { type ReactElement, useRef, useState } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogTitle,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import { SaveBar } from "../src/components/save-bar.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../src/components/select.tsx";
import {
  Sheet,
  SheetContent,
  SheetFooter,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { Toaster } from "../src/components/sonner.tsx";
import { useScrollInsets } from "../src/hooks/scroll-insets.ts";
import { useKeepClear } from "../src/lib/toast-clearance.ts";
import { AT_REST, DRAGGED, iphone, TYPING } from "./iphone.ts";
import { dismissToasts } from "./toasts.ts";

// happy-dom lays nothing out: a phone's window, 390 by 844, with the toasts' list at its foot, 16px in,
// each toast 40px tall, and what is open over it as each case places it. Where they come to stand was
// looked at in the browsers, on four screens (UI-632).
const FOOT = 828;
const TOAST = 40;
const GAP = 12;

/** The place of each part on the screen, by its slot. */
let places: Record<
  string,
  [left: number, top: number, right: number, bottom: number]
> = {};
const lifted = (list: Element) =>
  0 -
  Number.parseFloat((list as HTMLElement).style.translate.split(" ")[1] ?? "0");

beforeEach(() => {
  places = {};
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      if (this.matches("[data-sonner-toaster]"))
        return new DOMRect(16, FOOT - lifted(this), 358, 0);
      const [left, top, right, bottom] = places[
        this.getAttribute("data-slot") ?? ""
      ] ?? [0, 0, 0, 0];
      return new DOMRect(left, top, right - left, bottom - top);
    },
  );
  for (const [name, size] of [
    ["offsetWidth", 358],
    ["offsetHeight", TOAST],
  ] as const)
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.matches("[data-sonner-toast]") ? size : 0;
    });
});
afterEach(async () => {
  await dismissToasts();
  vi.restoreAllMocks();
});

const list = () => {
  const found = document.querySelector("[data-sonner-toaster]");
  if (!found) throw new Error("no toasts");
  return found as HTMLElement;
};
/** How far off the window's foot, past their own room, the toasts stand. */
const lift = () => lifted(list());
const say = async (words = "Assigned") => {
  act(() => {
    toast(words, { duration: Number.POSITIVE_INFINITY });
  });
  await waitFor(() =>
    expect(document.body.textContent?.includes(words)).toBe(true),
  );
};
/** The frames it is looked at for, until it is at rest: for a place it is to keep. */
const rest = () => act(() => new Promise((done) => setTimeout(done, 250)));

/** Until they stand that far up, however long a busy machine's frames take. */
const stands = (far: number) => waitFor(() => expect(lift()).toBe(far));

interface Case {
  name: string;
  slot: string;
  draw: (open: boolean) => ReactElement;
}
const CASES: Case[] = [
  {
    name: "a menu",
    slot: "dropdown-menu-content",
    draw: (open) => (
      <DropdownMenu open={open}>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem>Delete…</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    name: "a Select's list",
    slot: "select-content",
    draw: (open) => (
      <Select open={open}>
        <SelectTrigger aria-label="Stage">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value="a">Shipped</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: "a popover",
    slot: "popover-content",
    draw: (open) => (
      <Popover open={open}>
        <PopoverTrigger>Filter</PopoverTrigger>
        <PopoverContent aria-label="Filter">Words</PopoverContent>
      </Popover>
    ),
  },
  {
    name: "a dialog's buttons",
    slot: "dialog-footer",
    draw: (open) => (
      <Dialog open={open}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>Rename</DialogTitle>
          <DialogFooter>
            <button type="button">Save</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "a side sheet's buttons",
    slot: "sheet-footer",
    draw: (open) => (
      <Sheet open={open}>
        <SheetContent aria-describedby={undefined}>
          <SheetTitle>Details</SheetTitle>
          <SheetFooter>
            <button type="button">Save</button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    ),
  },
  {
    name: "a sheet from the bottom edge",
    slot: "sheet-content",
    draw: (open) => (
      <Sheet open={open}>
        <SheetContent side="bottom" aria-describedby={undefined}>
          <SheetTitle>Details</SheetTitle>
        </SheetContent>
      </Sheet>
    ),
  },
];

const page = (what: ReactElement) => (
  <>
    {what}
    <Toaster />
  </>
);

describe("the toasts over an open overlay (UI-632)", () => {
  it.each(CASES)(
    "stand clear of $name, and go back down as it closes",
    async ({ slot, draw }) => {
      const { rerender } = render(page(draw(false)));
      await say();
      await rest();
      expect(lift()).toBe(0);

      places[slot] = [0, 614, 390, 844];
      rerender(page(draw(true)));
      await stands(FOOT - 614 + GAP);
      // Moved there, not put there.
      expect(list().style.transition).toContain("translate");

      rerender(page(draw(false)));
      await stands(0);
    },
  );

  const [MENU, , , DIALOG, SIDE] = CASES as [Case, Case, Case, Case, Case];

  it("come up over one that is open already", async () => {
    places[MENU.slot] = [0, 614, 390, 844];
    render(page(MENU.draw(true)));
    await rest();
    let first: number | undefined;
    // Before the frame that draws the first.
    const seen = new MutationObserver(() => {
      if (document.querySelector("[data-sonner-toast]"))
        first ??= requestAnimationFrame(() => {
          first = lift();
        });
    });
    seen.observe(document.body, { childList: true, subtree: true });
    await say();
    await rest();
    seen.disconnect();
    expect(first).toBe(FOOT - 614 + GAP);
  });

  it("stay where they are over what they do not reach", async () => {
    // Over them, and beside them.
    for (const place of [
      [0, 100, 390, 700],
      [380, 614, 700, 844],
    ] as const) {
      places[MENU.slot] = [...place];
      const { unmount } = render(page(MENU.draw(true)));
      await say();
      await rest();
      expect(lift()).toBe(0);
      unmount();
      await dismissToasts();
    }
  });

  it("clear a menu over the buttons of its dialog too", async () => {
    places[DIALOG.slot] = [16, 740, 374, 820];
    places[MENU.slot] = [16, 560, 374, 735];
    render(
      page(
        <>
          {DIALOG.draw(true)}
          {MENU.draw(true)}
        </>,
      ),
    );
    await say();
    await stands(FOOT - 560 + GAP);
  });

  it("leave the body of a side sheet to scroll under them", async () => {
    places["sheet-content"] = [98, 0, 390, 844];
    places[SIDE.slot] = [98, 750, 390, 844];
    render(page(SIDE.draw(true)));
    await say();
    await stands(FOOT - 750 + GAP);
  });

  it("go no higher than the window, over one as tall as it", async () => {
    places[MENU.slot] = [0, 20, 390, 844];
    render(page(MENU.draw(true)));
    await say();
    await stands(FOOT - TOAST);
  });

  it("wait for the pointer to leave them, a press on Undo being on its way", async () => {
    const [, , POPOVER] = CASES as [Case, Case, Case];
    const { rerender } = render(page(POPOVER.draw(false)));
    await say();
    await rest();
    const one = document.querySelector("[data-sonner-toast]") as HTMLElement;
    const hovered = vi
      .spyOn(list(), "matches")
      .mockImplementation((selector) => selector.includes(":hover"));
    places[POPOVER.slot] = [0, 614, 390, 844];
    rerender(page(POPOVER.draw(true)));
    await rest();
    expect(lift()).toBe(0);

    hovered.mockRestore();
    fireEvent.mouseLeave(one.closest("section") as HTMLElement);
    await stands(FOOT - 614 + GAP);
  });

  it("stay at the head of the window where an app puts them there", async () => {
    places[MENU.slot] = [0, 0, 390, 844];
    render(
      <>
        {MENU.draw(true)}
        <Toaster position="top-center" />
      </>,
    );
    await say();
    await rest();
    expect(list().style.translate).toBe("");
  });

  it("move at once under reduced motion", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query) =>
        ({
          matches: query.includes("reduced-motion"),
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
          addListener: () => {},
          removeListener: () => {},
        }) as unknown as MediaQueryList,
    );
    places[MENU.slot] = [0, 614, 390, 844];
    render(page(MENU.draw(true)));
    await say();
    await stands(FOOT - 614 + GAP);
    expect(list().style.transition).toBe("none");
  });
});

/** Told of by `useScrollInsets`, which a page with a bar has for its scrolling. */
function Told({ there = true }: { there?: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  useScrollInsets({ bottom: [bar] });
  return there ? <div ref={bar} data-slot="page-bar" /> : null;
}
/** Told of by `useKeepClear`, as one in a box that scrolls by itself. */
function Kept({ there = true }: { there?: boolean }) {
  const [bar, setBar] = useState<HTMLElement | null>(null);
  useKeepClear(bar);
  return there ? <div ref={setBar} data-slot="page-bar" /> : null;
}

describe("the toasts over a bar at the page's foot (UI-692)", () => {
  const BAR = "page-bar";
  const [, , , DIALOG] = CASES as [Case, Case, Case, Case];

  it.each([
    ["useScrollInsets", Told],
    ["useKeepClear", Kept],
  ])("stand clear of one %s is told of, while it is there", async (_, Bar) => {
    places[BAR] = [0, 790, 390, 844];
    const { rerender, unmount } = render(page(<Bar />));
    await say();
    await stands(FOOT - 790 + GAP);
    // Growing, as a draft in it does.
    places[BAR] = [0, 600, 390, 844];
    fireEvent(window, new Event("resize"));
    await stands(FOOT - 600 + GAP);
    // At the page's end, over what comes after it.
    places[BAR] = [0, 500, 390, 554];
    fireEvent.scroll(window);
    await stands(0);

    places[BAR] = [0, 790, 390, 844];
    rerender(page(<Bar there={false} />));
    await rest();
    expect(lift()).toBe(0);
    rerender(page(<Bar />));
    await stands(FOOT - 790 + GAP);
    unmount();
  });

  it("stand clear of a SaveBar held there, and of no other", async () => {
    places["save-bar"] = [0, 790, 390, 844];
    const { rerender } = render(page(<SaveBar dirty onDiscard={() => {}} />));
    await say();
    await stands(FOOT - 790 + GAP);
    rerender(page(<SaveBar sticky={false} dirty onDiscard={() => {}} />));
    await stands(0);
  });

  it("keep off one that is told of twice until both have let go", async () => {
    function Twice({ too }: { too: boolean }) {
      const ref = useRef<HTMLDivElement>(null);
      const [bar, setBar] = useState<HTMLElement | null>(null);
      useScrollInsets({ bottom: [ref] });
      useKeepClear(too ? bar : null);
      return (
        <div
          ref={(el) => {
            ref.current = el;
            setBar(el);
          }}
          data-slot="page-bar"
        />
      );
    }
    places[BAR] = [0, 790, 390, 844];
    const { rerender } = render(page(<Twice too />));
    await say();
    await stands(FOOT - 790 + GAP);
    rerender(page(<Twice too={false} />));
    await rest();
    expect(lift()).toBe(FOOT - 790 + GAP);
  });

  it("stay as a dialog opens over it, unless that has them on the dialog's buttons", async () => {
    places[BAR] = [0, 790, 390, 844];
    places[DIALOG.slot] = [16, 480, 374, 530];
    const drawn = (open: boolean) =>
      page(
        <>
          <Told />
          {DIALOG.draw(open)}
        </>,
      );
    const { rerender } = render(drawn(false));
    await say();
    await stands(FOOT - 790 + GAP);
    rerender(drawn(true));
    await rest();
    expect(lift()).toBe(FOOT - 790 + GAP);

    // A tall one, over which they would come to lie on the dialog's foot.
    places[BAR] = [0, 524, 390, 844];
    fireEvent(window, new Event("resize"));
    await stands(0);
    rerender(drawn(false));
    await stands(FOOT - 524 + GAP);
  });

  it("leave the bar of a page that another is open over", async () => {
    places[BAR] = [0, 790, 390, 844];
    render(
      page(
        <div inert>
          <Told />
        </div>,
      ),
    );
    await say();
    await rest();
    expect(lift()).toBe(0);
  });

  it("come up with the on-screen keyboard, over a bar that rides it too", async () => {
    let keyboard = 0;
    const view = Object.assign(new EventTarget(), {
      scale: 1,
      offsetTop: 0,
      width: 390,
    });
    Object.defineProperty(view, "height", {
      get: () => window.innerHeight - keyboard,
    });
    vi.stubGlobal("visualViewport", view);
    vi.stubGlobal("innerHeight", 844);
    const { rerender } = render(page(<Told there={false} />));
    await say();
    await rest();
    expect(lift()).toBe(0);
    keyboard = 330;
    act(() => void view.dispatchEvent(new Event("resize")));
    await stands(FOOT - (844 - 330) + GAP);

    places[BAR] = [0, 460, 390, 514];
    rerender(page(<Told />));
    await stands(FOOT - 460 + GAP);
    vi.unstubAllGlobals();
  });

  it("come up with an iPhone's, though the page is dragged back under it (UI-730)", async () => {
    render(page(<Told there={false} />));
    const phone = iphone();
    await say();
    await rest();
    expect(lift()).toBe(0);
    phone(TYPING, "resize", "scroll");
    phone(DRAGGED, "scroll");
    await stands(FOOT - 376 + GAP);
    vi.unstubAllGlobals();
  });

  it("go down with a dialog's buttons as an iPhone's keyboard goes, before it says so (UI-777)", async () => {
    const phone = iphone();
    phone({ ...AT_REST, innerHeight: 448, height: 383 });
    // Its buttons go where the dialog does.
    Object.defineProperty(places, "dialog-footer", {
      get: () =>
        document.querySelector("[data-over-keyboard]") === null
          ? [0, 583, 390, 655]
          : [0, 287, 390, 359],
    });
    render(
      page(
        <Dialog open>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Rename</DialogTitle>
            <input aria-label="Name" />
            <DialogFooter />
          </DialogContent>
        </Dialog>,
      ),
    );
    const field = screen.getByLabelText("Name");
    field.focus();
    await say();
    await stands(FOOT - 287 + GAP);
    await rest();
    field.blur();
    // Back under its buttons, at the window's foot, where there is room for one.
    await stands(0);
    expect(window.visualViewport?.height).toBe(383);
    vi.unstubAllGlobals();
  });

  it("ask for nothing while there are none, however the page scrolls", async () => {
    places[BAR] = [0, 790, 390, 844];
    render(page(<Told />));
    await rest();
    const asked = vi.spyOn(window, "requestAnimationFrame");
    const scroll = async () => {
      asked.mockClear();
      fireEvent.scroll(window);
      await rest();
      return asked.mock.calls.length;
    };
    expect(await scroll()).toBe(0);
    await say();
    await stands(FOOT - 790 + GAP);
    await rest();
    expect(await scroll()).toBeGreaterThan(0);
    await dismissToasts();
    await waitFor(() =>
      expect(document.querySelector("[data-sonner-toaster]")).toBeNull(),
    );
    await rest();
    expect(await scroll()).toBe(0);
  });
});

// Over the keyboard of a phone held sideways a toast lay on the words being typed and on the button beside
// them, wherever it stood (UI-790). The window is 874 by 338, and `left` of it is over the keyboard; each
// toast is 200 wide, 60 tall and 36 as one line, in the corner. What it hides of what was looked at in a
// browser, with 126, 114, 106, 90, 62 and 50 left.
describe("a toast where a phone's keyboard leaves next to nothing (UI-790)", () => {
  const LIST = 314;
  let base = LIST;
  let keyboard: (left: number) => void;
  /** How far down a text its caret is, by the copy of it that is laid out once more. */
  let down = 0;
  /** Where the field, and what is by it, stands: by its label or its name. */
  let at: Record<
    string,
    [left: number, top: number, right: number, bottom: number]
  >;

  beforeEach(() => {
    at = {};
    base = LIST;
    let height = 338;
    const view = Object.assign(new EventTarget(), {
      ...{ scale: 1, offsetTop: 0, width: 874 },
    });
    Object.defineProperty(view, "height", { get: () => height });
    vi.stubGlobal("visualViewport", view);
    vi.stubGlobal("innerHeight", 338);
    keyboard = (left) => {
      height = left;
      act(() => void view.dispatchEvent(new Event("resize")));
    };
    const isLine = (el: Element) => el.hasAttribute("data-one-line");
    vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(
      function (this: Element) {
        if (this.matches("[data-sonner-toaster]")) {
          const top =
            this.getAttribute("data-y-position") === "top" ? 24 : base;
          return new DOMRect(494, top - lifted(this), 356, 0);
        }
        if (this.matches("[data-sonner-toast]"))
          return new DOMRect(650, 0, 200, isLine(this) ? 36 : 60);
        const name = this.getAttribute("aria-label") ?? this.textContent ?? "";
        const [left, top, right, bottom] = at[name] ??
          places[this.getAttribute("data-slot") ?? ""] ?? [0, 0, 0, 0];
        return new DOMRect(left, top, right - left, bottom - top);
      },
    );
    for (const [name, of] of [
      ["offsetWidth", () => 200],
      ["offsetLeft", () => 156],
      ["offsetHeight", (el: Element) => (isLine(el) ? 36 : 60)],
    ] as const)
      vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (
        this: HTMLElement,
      ) {
        if (this.style.whiteSpace === "pre-wrap") return down;
        return this.matches("[data-sonner-toast]") ? of(this) : 0;
      });
  });
  afterEach(() => vi.unstubAllGlobals());

  const one = (n = 0) =>
    [...document.querySelectorAll<HTMLElement>("[data-sonner-toast]")].sort(
      (a, b) => Number(a.dataset.index) - Number(b.dataset.index),
    )[n] as HTMLElement;
  const isLine = () => one().hasAttribute("data-one-line");
  /** From where to where the front toast stands. */
  const stood = () => {
    const isTop = list().dataset.yPosition === "top";
    const foot = (isTop ? 24 + one().offsetHeight : LIST) - lift();
    return [foot - one().offsetHeight, foot];
  };
  const Form = ({ children }: { children?: ReactElement }) => (
    <form>
      <input aria-label="Title" />
      <button type="button">Save</button>
      {children}
    </form>
  );
  const typing = async (left: number, ui: ReactElement = <Form />) => {
    render(page(ui));
    screen.getByLabelText("Title").focus();
    await say();
    keyboard(left);
    await rest();
  };

  it("is one line with less than 200 left, and whole again with more", async () => {
    await typing(200);
    expect(isLine()).toBe(false);
    expect(lift()).toBe(LIST - (200 - GAP));
    keyboard(199);
    await rest();
    expect(isLine()).toBe(true);
    keyboard(338);
    await rest();
    expect(isLine()).toBe(false);
    expect(list().style.translate).toBe("");
  });

  it("is told to sonner at its whole height, which it opens the stack by later", async () => {
    await typing(90);
    const told = (n: number) =>
      one(n).style.getPropertyValue("--initial-height");
    expect(told(0)).toBe("60px");
    // One that comes up over the keyboard, and one whose words change there.
    await say("Archived");
    await rest();
    expect([told(0), told(1)]).toEqual(["60px", "60px"]);
    expect(isLine()).toBe(true);
    act(() => void toast("Uploading", { id: "up", duration: 1e6 }));
    await rest();
    act(() => void toast("Uploaded", { id: "up", duration: 1e6 }));
    await rest();
    expect(one().textContent).toContain("Uploaded");
    expect(told(0)).toBe("60px");
    // Anyone else is told what is drawn.
    expect(one().getBoundingClientRect().height).toBe(36);
    keyboard(338);
    await rest();
    expect(Object.hasOwn(one(), "getBoundingClientRect")).toBe(false);
  });

  it.each<[string, number, typeof at, [number, number]]>([
    [
      "over the keys, clear of a field at the top",
      90,
      { Title: [20, 8, 300, 40] },
      [48, 84],
    ],
    ["over a field that is low", 106, { Title: [20, 50, 300, 82] }, [8, 44]],
    // 5 of it are hidden there, and 11 over the keys.
    [
      "at the top, where that hides less",
      90,
      { Title: [20, 31, 300, 63] },
      [0, 36],
    ],
    [
      "off a button by the field, on another line",
      126,
      { Title: [20, 4, 300, 36], Save: [700, 84, 850, 112] },
      [42, 78],
    ],
    [
      "over one that it does not reach",
      126,
      { Title: [20, 4, 300, 36], Save: [20, 84, 170, 112] },
      [84, 120],
    ],
    // A field's own button is on its line, whatever that is in.
    [
      "off the line, not the field alone",
      126,
      { Title: [20, 80, 300, 112] },
      [38, 74],
    ],
    [
      "with its head in sight, where not even it fits",
      30,
      { Title: [20, 0, 300, 30] },
      [0, 36],
    ],
  ])("stands %s", async (_, left, places, stands) => {
    at = places;
    await typing(left);
    expect(stood()).toEqual(stands);
  });

  it("lies on a bar told of where that has room, between what is pressed in it", async () => {
    at = { Title: [20, 10, 600, 42], Save: [610, 10, 700, 42] };
    places["page-bar"] = [0, 0, 874, 106];
    await typing(
      106,
      <>
        <Form />
        <Told />
      </>,
    );
    expect(stood()).toEqual([64, 100]);
  });

  it("follows the focus to another field, and the field as it moves", async () => {
    at = { Title: [20, 8, 300, 40], Note: [20, 60, 300, 92] };
    await typing(
      126,
      <Form>
        <input aria-label="Note" />
      </Form>,
    );
    expect(stood()).toEqual([84, 120]);
    act(() => screen.getByLabelText("Note").focus());
    await waitFor(() => expect(stood()).toEqual([18, 54]));
    at.Note = [20, 8, 300, 40];
    fireEvent.input(screen.getByLabelText("Note"));
    await waitFor(() => expect(stood()).toEqual([84, 120]));
  });

  it("keeps off the caret's line of a longer text, by where the caret is", async () => {
    at = { Text: [20, 4, 600, 104] };
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(100);
    render(page(<textarea aria-label="Text" style={{ lineHeight: "20px" }} />));
    const field = screen.getByLabelText<HTMLTextAreaElement>("Text");
    field.focus();
    await say();
    // At its first line, then at its fifth.
    down = 20;
    keyboard(106);
    await rest();
    expect(stood()).toEqual([64, 100]);
    down = 100;
    fireEvent(document, new Event("selectionchange"));
    await waitFor(() => expect(stood()).toEqual([42, 78]));
  });

  // Held upright a toast is as it was, and stands where it did but for the line that is typed on.
  it.each<[string, typeof at, [number, number]]>([
    ["over a line it lay on", { Title: [600, 330, 860, 362] }, [258, 318]],
    [
      "where it did, by one it did not reach",
      { Title: [600, 270, 860, 302] },
      [304, 364],
    ],
    ["where it did, beside one", { Title: [20, 330, 300, 362] }, [304, 364]],
    [
      "where it did, with no room over it",
      { Title: [600, 20, 860, 370] },
      [304, 364],
    ],
  ])("with more left, it stands %s", async (_, places, stands) => {
    at = places;
    vi.stubGlobal("innerHeight", 714);
    const LOW_LIST = 698;
    base = LOW_LIST;
    await typing(376);
    expect(isLine()).toBe(false);
    expect([LOW_LIST - lift() - 60, LOW_LIST - lift()]).toEqual(stands);
  });

  it("does the same where an app has them at the head of the window", async () => {
    at = { Title: [20, 20, 300, 52] };
    render(
      <>
        <Form />
        <Toaster position="top-right" />
      </>,
    );
    screen.getByLabelText("Title").focus();
    await say();
    await rest();
    expect(list().style.translate).toBe("");
    keyboard(106);
    await rest();
    expect(stood()).toEqual([58, 94]);
    keyboard(338);
    await rest();
    expect(isLine()).toBe(false);
    expect(list().style.translate).toBe("");
  });
});
