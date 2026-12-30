import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { ConfirmDialog } from "../src/components/confirm-dialog.tsx";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "../src/components/dialog.tsx";
import { Input } from "../src/components/input.tsx";
import { Label } from "../src/components/label.tsx";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  type SheetSide,
  SheetTitle,
} from "../src/components/sheet.tsx";
import { POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { AT_REST, iphone } from "./iphone.ts";
import { partDeclaration } from "./part-css.ts";
import { safariFocus } from "./safari-focus.ts";

// A dialog and a sheet over an on-screen keyboard (UI-777). What an iPhone did of them before was measured on
// iOS 26.4 and 27.3: the page behind went from 900 to 1484 for two fields that were tapped and stayed there,
// and a field low in a dialog that had the focus as it opened stood at 430 to 462, with 376 in sight.

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

/** An iPhone's keyboard, over 331 of its 714. */
const UP = { ...AT_REST, innerHeight: 448, height: 383 };
/** On its side, 126 of 402 are left. */
const SIDE = { clientHeight: 402, fixedHeight: 402 };
const SIDE_REST = { ...AT_REST, ...SIDE, innerHeight: 402, height: 402 };
const SIDE_UP = { ...SIDE_REST, innerHeight: 191, height: 126 };

function Fields({ focused = false }: { focused?: boolean }) {
  return (
    <>
      <Input aria-label="Name" />
      <Label htmlFor="note">Note</Label>
      <Input id="note" autoFocus={focused} />
    </>
  );
}
type Kind = { focused?: boolean; children?: ReactNode; open?: boolean };
const Box = ({ focused, open = true, children }: Kind) => (
  <Dialog open={open}>
    <DialogContent>
      <DialogTitle>Edit</DialogTitle>
      <DialogDescription>Shown to everyone.</DialogDescription>
      <DialogBody>{children ?? <Fields focused={focused} />}</DialogBody>
      <DialogFooter>
        <button type="button">Save</button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);
const Confirm = ({ focused }: Kind) => (
  <ConfirmDialog open onOpenChange={() => {}} title="Delete" onConfirm={noop}>
    <Fields focused={focused} />
  </ConfirmDialog>
);
const Panel =
  (side: SheetSide) =>
  ({ focused }: Kind) => (
    <Sheet open>
      <SheetContent side={side}>
        <SheetTitle>Edit</SheetTitle>
        <SheetDescription>Shown to everyone.</SheetDescription>
        <SheetBody>
          <Fields focused={focused} />
        </SheetBody>
        <SheetFooter>
          <button type="button">Save</button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
const noop = () => {};

const KINDS: [string, (props: Kind) => ReactElement][] = [
  ["a Dialog", Box],
  ["a ConfirmDialog", Confirm],
  ...(["top", "right", "bottom", "left"] as const).map(
    (side): (typeof KINDS)[number] => [`a Sheet from the ${side}`, Panel(side)],
  ),
];

const surface = () => screen.getByRole("dialog");
const told = (el: HTMLElement) => [
  el.hasAttribute("data-over-keyboard"),
  el.style.getPropertyValue("--orz-overlay-top"),
  el.style.getPropertyValue("--orz-overlay-bottom"),
];
const NOTHING = [false, "", ""];

/** Of the looks, what a test goes by: happy-dom has none of the rest. */
function styled(css: string) {
  const sheet = document.createElement("style");
  sheet.textContent = css;
  document.head.append(sheet);
  onTestFinished(() => sheet.remove());
}

/** What happy-dom has no numbers for: how tall each part is, by what the hook and the classes make of it. */
function heights(of: (el: HTMLElement) => number | undefined) {
  for (const name of ["offsetHeight", "clientHeight"] as const) {
    const was = Object.getOwnPropertyDescriptor(HTMLElement.prototype, name);
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(function (
      this: HTMLElement,
    ) {
      return of(this) ?? was?.get?.call(this) ?? 0;
    });
  }
}
const isSurface = (el: Element) => el.getAttribute("role") === "dialog";
const isBody = (el: Element) => /-body\b/.test(el.className);

describe.each([26, 27] as const)("on an iPhone with Safari %i", (version) => {
  describe.each(KINDS)("in %s the page behind stays where it is", (_, Kind) => {
    it("for the field that has the focus as it opens", async () => {
      iphone();
      const safari = safariFocus(version);
      await act(async () => {
        render(<Kind focused />);
      });
      expect(document.activeElement).toBe(screen.getByLabelText("Note"));
      safari.settle();
      expect(safari.scrolls()).toBe(false);
    });

    it("for a finger on one, on the next, and on its label", () => {
      iphone();
      const safari = safariFocus(version);
      render(<Kind />);
      (document.activeElement as HTMLElement).blur();
      const note = screen.getByLabelText("Note");
      safari.tap(note);
      expect(document.activeElement).toBe(note);
      expect(safari.scrolls()).toBe(false);
      safari.showKeyboard();
      safari.tap(screen.getByLabelText("Name"));
      expect(safari.scrolls()).toBe(false);
      (document.activeElement as HTMLElement).blur();
      safari.tapLabel(screen.getByText("Note", { selector: "label" }));
      expect(document.activeElement).toBe(note);
      expect(safari.scrolls()).toBe(false);
    });
  });
});

describe("over an iPhone's keyboard", () => {
  it.each(KINDS)(
    "%s is told what it covers, and nothing with none",
    (name, Kind) => {
      const phone = iphone();
      heights((el) => (isSurface(el) ? 714 : undefined));
      render(<Kind />);
      expect(told(surface())).toEqual(NOTHING);
      act(() => phone(UP, "resize"));
      expect(told(surface()), name).toEqual([true, "0px", "331px"]);
      // The page panned under it, which leaves its top out of sight.
      act(() => phone({ offsetTop: 100, fixedTop: -100 }, "scroll"));
      expect(told(surface())).toEqual([true, "100px", "231px"]);
      act(() => phone(AT_REST, "resize"));
      expect(told(surface())).toEqual(NOTHING);
      expect(surface().style.cssText).not.toMatch(/--orz|height|translate/);
    },
  );

  it("is told as it opens where the keyboard is up already", () => {
    const phone = iphone();
    phone(UP);
    render(<Box focused />);
    expect(told(surface())).toEqual([true, "0px", "331px"]);
  });

  it("is let down with the keyboard once, and not until a word still open has been written in", async () => {
    vi.useFakeTimers();
    const phone = iphone();
    render(<Box focused />);
    act(() => phone(UP, "resize"));
    vi.advanceTimersByTime(1100);
    const field = screen.getByLabelText("Note");
    const seen: boolean[] = [];
    const look = () => {
      const [isUp] = told(surface()) as [boolean];
      if (isUp !== seen.at(-1)) seen.push(isUp);
    };
    const over = async (ms: number) => {
      look();
      for (let i = 0; i < ms; i += 10) {
        await vi.advanceTimersByTimeAsync(10);
        look();
      }
    };
    // Safari says that the keyboard has gone some 490 ms after it has (UI-758).
    field.blur();
    await over(480);
    expect(seen).toEqual([true, false]);
    phone(AT_REST, "resize");
    await over(1500);
    expect(seen).toEqual([true, false]);

    seen.length = 0;
    field.focus();
    phone(UP, "resize");
    await over(1100);
    const word = (type: string) =>
      field.dispatchEvent(
        new CompositionEvent(`composition${type}`, { bubbles: true }),
      );
    word("start");
    field.blur();
    await over(20);
    field.focus();
    word("end");
    await over(120);
    expect(seen).toEqual([true]);
    await over(300);
    expect(seen).toEqual([true, false]);
    phone(AT_REST, "resize");
    await over(1500);
    expect(seen).toEqual([true, false]);
  });

  it("stays where it is as it closes, the keyboard going with it", () => {
    // Radix keeps it on the page for as long as it fades.
    styled(`[role="dialog"] { animation-name: enter }
      [role="dialog"][data-state="closed"] { animation-name: exit }`);
    const phone = iphone();
    const view = render(<Box focused />);
    act(() => phone(UP, "resize"));
    const box = surface();
    view.rerender(<Box open={false} />);
    act(() => phone(AT_REST, "resize"));
    expect(box.isConnected).toBe(true);
    expect(told(box)).toEqual([true, "0px", "331px"]);
    // Opened again before it had gone.
    view.rerender(<Box />);
    expect(told(box)).toEqual(NOTHING);
  });

  it("holds each of two dialogs in what is left", () => {
    const phone = iphone();
    render(
      <>
        <Box />
        <Box focused />
      </>,
    );
    act(() => phone(UP, "resize"));
    const both = screen.getAllByRole("dialog", { hidden: true });
    expect(both.map((el) => told(el))).toEqual([
      [true, "0px", "331px"],
      [true, "0px", "331px"],
    ]);
  });

  describe("an app's own size gives way", () => {
    /** As tall as `own` says, but for what is written on it. */
    const sized = (own: number, least = 0) =>
      heights((el) =>
        isSurface(el)
          ? Math.max(
              el.style.maxHeight.endsWith("px")
                ? Math.min(own, Number.parseFloat(el.style.maxHeight))
                : own,
              el.style.minHeight === "0" ? 0 : least,
            )
          : undefined,
      );

    it.each([
      ["a height", 571, 0, "367px", ""],
      ["a least height", 571, 480, "367px", "0"],
      // A viewer over the whole window takes all that is left of it.
      ["the window's height", 714, 0, "383px", ""],
      ["one that fits", 300, 0, "", ""],
    ])("%s", (_, own, least, max, min) => {
      const phone = iphone();
      sized(own, least);
      render(<Box />);
      const { style } = surface();
      act(() => phone(UP, "resize"));
      expect([style.maxHeight, style.minHeight]).toEqual([max, min]);
      act(() => phone(AT_REST, "resize"));
      expect([style.maxHeight, style.minHeight]).toEqual(["", ""]);
    });

    it("and comes back as the app wrote it", () => {
      const phone = iphone();
      sized(571);
      render(
        <Dialog open>
          <DialogContent style={{ maxHeight: "80vh" }}>
            <DialogTitle>Edit</DialogTitle>
            <DialogDescription>Shown to everyone.</DialogDescription>
          </DialogContent>
        </Dialog>,
      );
      act(() => phone(UP, "resize"));
      expect(surface().style.maxHeight).toBe("367px");
      act(() => phone(AT_REST, "resize"));
      expect(surface().style.maxHeight).toBe("80vh");
    });

    it("a sheet from the side that is not the window's height is not given the keyboard's border", () => {
      const phone = iphone();
      sized(300);
      const Right = Panel("right");
      render(<Right />);
      act(() => phone(UP, "resize"));
      expect(told(surface())).toEqual([true, "0px", "0px"]);
    });

    it("and one that it put out of sight comes up by as much", () => {
      const phone = iphone();
      sized(300);
      render(<Box />);
      const box = surface();
      box.getBoundingClientRect = () => new DOMRect(0, 140, 358, 300);
      act(() => phone(UP, "resize"));
      expect(box.style.translate).toBe("0px calc(0px - 57px)");
      act(() => phone(AT_REST, "resize"));
      expect(box.style.translate).toBe("");
    });
  });

  // 110 left for the title, the buttons and what is between them.
  describe("on a phone on its side", () => {
    /**
     * Whether what scrolls in a column is as tall as all it holds. Safari 26 makes nothing of a `min-height` of
     * `min-content` there, which had the field out of sight on a phone (measured on 26.4, and not on 27.3).
     */
    const isWhole = ({ style }: HTMLElement) =>
      /^(?:none|0 0 auto)$/.test(style.getPropertyValue("flex")) &&
      style.maxHeight === "none";

    /** The body shows 200 with no keyboard, 20 with it, and all of its 400 where it may. */
    function onItsSide(Kind: (props: Kind) => ReactElement = Box) {
      const phone = iphone();
      phone(SIDE_REST);
      heights((el) => {
        if (isSurface(el))
          return el.hasAttribute("data-over-keyboard") ? 110 : 370;
        if (!isBody(el)) return undefined;
        if (isWhole(el)) return 400;
        return surface().hasAttribute("data-over-keyboard") ? 20 : 200;
      });
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
        function (this: HTMLElement) {
          return isBody(this) ? 400 : 110;
        },
      );
      vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockReturnValue(80);
      render(<Kind />);
      const body = surface().querySelector<HTMLElement>(
        "[data-slot$='-body']",
      ) as HTMLElement;
      return { phone, body };
    }

    it.each(KINDS)("%s scrolls whole", (_, Kind) => {
      const { phone, body } = onItsSide(Kind);
      act(() => phone(SIDE_UP, "resize"));
      expect(isWhole(body)).toBe(true);
      expect(body.clientHeight).toBe(400);
      act(() => phone(SIDE_REST, "resize"));
      expect(body.style.cssText).toBe("");
    });

    it("and leaves the reader at what they had come to, in the one and in the other", () => {
      const { phone, body } = onItsSide();
      body.scrollTop = 120;
      act(() => phone(SIDE_UP, "resize"));
      expect(surface().scrollTop).toBe(120);
      surface().scrollTop = 250;
      act(() => phone(SIDE_REST, "resize"));
      expect(body.scrollTop).toBe(250 - 80);
    });

    it("an app's own scroller shows whole as well, with what it stands in", () => {
      const phone = iphone();
      phone(SIDE_REST);
      const isOwn = (el: Element) => el.classList.contains("own");
      heights((el) => {
        if (!isOwn(el)) return undefined;
        return surface().hasAttribute("data-over-keyboard") ? 0 : 150;
      });
      vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
        function (this: HTMLElement) {
          return isOwn(this) ? 300 : 0;
        },
      );
      render(
        <Dialog open>
          <DialogContent>
            <DialogTitle>Edit</DialogTitle>
            <DialogDescription>Shown to everyone.</DialogDescription>
            <form aria-label="Form">
              <div className="own" style={{ overflowY: "auto" }}>
                <Fields focused />
              </div>
            </form>
          </DialogContent>
        </Dialog>,
      );
      act(() => phone(SIDE_UP, "resize"));
      const form = screen.getByRole("form");
      const own = form.firstElementChild as HTMLElement;
      expect([form, own].map(isWhole)).toEqual([true, true]);
      act(() => phone(SIDE_REST, "resize"));
      expect(form.style.cssText).toBe("");
      expect(own.style.cssText).toBe("overflow-y: auto;");
    });
  });
});

/** A dialog whose body shows from 80 to 580, and `up` of it over the keyboard, its field at `at` down it. */
function laidOut(
  at: number,
  height: number,
  field: () => HTMLElement,
  up: number | (() => number) = 200,
) {
  const body = surface().querySelector<HTMLElement>(
    "[data-slot='dialog-body']",
  ) as HTMLElement;
  const isUp = () => surface().hasAttribute("data-over-keyboard");
  body.getBoundingClientRect = () =>
    new DOMRect(
      16,
      80,
      358,
      isUp() ? (typeof up === "number" ? up : up()) : 500,
    );
  field().getBoundingClientRect = () =>
    new DOMRect(36, 80 + at - body.scrollTop, 318, height);
  return body;
}

describe("the field that has the focus", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    styled(".orz-dialog-body { overflow-y: auto }");
  });

  /** What a phone that is no iPhone gives: Chrome's window keeps its height, and says `scroll` of a pan. */
  function android() {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: false,
      media: query,
      addEventListener: noop,
      removeEventListener: noop,
    }));
    const vv = Object.assign(new EventTarget(), {
      ...{ height: 714, offsetTop: 0, scale: 1 },
    });
    vi.stubGlobal("visualViewport", vv);
    vi.stubGlobal("innerHeight", 714);
    return (height = 383) => {
      vv.height = height;
      vv.dispatchEvent(new Event("resize"));
    };
  }
  const apple = () => {
    const phone = iphone();
    return (height = 383) => phone({ ...UP, height }, "resize");
  };

  describe.each([
    ["an iPhone", apple],
    ["Chrome on Android", android],
  ])("on %s", (_, device) => {
    it("shows in the body, with a little room, where the keyboard has left it out of sight", () => {
      const keyboard = device();
      render(<Box focused />);
      const body = laidOut(400, 40, () => screen.getByLabelText("Note"));
      act(() => keyboard());
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(400 + 40 - (200 - 8));
    });

    it("is not scrolled to where it shows already", () => {
      const keyboard = device();
      render(<Box focused />);
      const body = laidOut(100, 40, () => screen.getByLabelText("Note"));
      act(() => keyboard());
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(0);
    });

    // The dialog's own numbers on iOS 26.4 and 27.3 on their side, the field 32 tall: where Safari itself
    // had scrolled to once a letter was typed. With 8 kept on either side it was never scrolled at all.
    it.each([
      ["7 round it, of 46", 46, 101],
      ["2 round it, of 36", 36, 106],
      ["midway in 24, which it does not fit in", 24, 112],
    ])("shows with what room there is, %s (UI-789)", (_, up, scrolled) => {
      const keyboard = device();
      render(<Box focused />);
      const body = laidOut(108, 32, () => screen.getByLabelText("Note"), up);
      act(() => keyboard());
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(scrolled);
    });

    it("is not scrolled on and on by what a browser rounds a scroll to", () => {
      const keyboard = device();
      render(<Box focused />);
      const body = laidOut(108, 32, () => screen.getByLabelText("Note"), 45);
      let top = 0;
      const scrolls = vi.fn();
      Object.defineProperty(body, "scrollTop", {
        get: () => top,
        set: (to: number) => {
          if (Math.round(to) !== top) scrolls();
          top = Math.round(to);
        },
      });
      act(() => keyboard());
      vi.advanceTimersByTime(900);
      expect(top).toBe(102);
      expect(scrolls).toHaveBeenCalledTimes(1);
    });

    // A row of words to pick from comes over a keyboard and goes, and a popover is a strip at first.
    it("goes back to where the reader had it as there is room for that again (UI-794)", () => {
      const keyboard = device();
      let up = 46;
      render(<Box focused />);
      const body = laidOut(
        108,
        32,
        () => screen.getByLabelText("Note"),
        () => up,
      );
      body.scrollTop = 10;
      act(() => keyboard(126));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(101);
      up = 100;
      act(() => keyboard(180));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(108 + 32 - (100 - 8));
      up = 200;
      act(() => keyboard(280));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(10);
    });

    it("and so it does where the browser has taken some of it back, with less to scroll", () => {
      const keyboard = device();
      let up = 46;
      let top = 0;
      render(<Box focused />);
      const body = laidOut(
        108,
        32,
        () => screen.getByLabelText("Note"),
        () => up,
      );
      const most = () => 220 - up;
      Object.defineProperties(body, {
        scrollHeight: { get: () => 220 },
        clientHeight: { get: () => up },
        scrollTop: {
          get: () => {
            top = Math.min(top, most());
            return top;
          },
          set: (to: number) => {
            top = Math.max(0, Math.min(to, most()));
          },
        },
      });
      act(() => keyboard(126));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(101);
      up = 200;
      act(() => keyboard(280));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(0);
    });

    it("stays where the reader has scrolled it since", () => {
      const keyboard = device();
      let up = 46;
      render(<Box focused />);
      const body = laidOut(
        108,
        32,
        () => screen.getByLabelText("Note"),
        () => up,
      );
      Object.defineProperty(body, "scrollHeight", { get: () => 500 });
      act(() => keyboard(126));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(101);
      body.scrollTop = 96;
      up = 200;
      act(() => keyboard(280));
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(96);
    });

    it("is asked for once where it has no further to scroll (UI-793)", () => {
      const keyboard = device();
      render(<Box focused />);
      // 5 under the upper edge, 3 short of its room, in a body that is at its start.
      const body = laidOut(5, 32, () => screen.getByLabelText("Note"), 82);
      const asked = vi.fn();
      Object.defineProperty(body, "scrollTop", { get: () => 0, set: asked });
      act(() => keyboard());
      vi.advanceTimersByTime(900);
      // Laying the dialog out sets it to its start as well.
      expect(asked.mock.calls.filter(([to]) => to !== 0)).toEqual([[-3]]);
    });

    it("shows the caret's line of a text taller than the body", () => {
      const keyboard = device();
      const text = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`);
      render(
        <Box>
          <textarea
            aria-label="Text"
            defaultValue={text.join("\n")}
            style={{ lineHeight: "20px" }}
          />
        </Box>,
      );
      const field = screen.getByLabelText<HTMLTextAreaElement>("Text");
      const body = laidOut(0, 800, () => field);
      // Laid out again, as tall as its lines are up to the caret.
      heights((el) =>
        el.style.visibility === "hidden"
          ? 20 * (el.textContent ?? "").split("\n").length
          : undefined,
      );
      field.setSelectionRange(0, text.slice(0, 30).join("\n").length);
      field.focus();
      act(() => keyboard());
      vi.advanceTimersByTime(40);
      // The middle of line 30 is 590 down it, and a line under it is seen.
      expect(body.scrollTop).toBe(590 + 20 - (200 - 8));
      expect(document.querySelector("body > div[style*=hidden]")).toBeNull();
    });

    it("goes by where the caret has come to since, and not by where a finger was", () => {
      const keyboard = device();
      render(
        <Box>
          <textarea aria-label="Text" style={{ lineHeight: "20px" }} />
        </Box>,
      );
      const field = screen.getByLabelText<HTMLTextAreaElement>("Text");
      const body = laidOut(0, 800, () => field);
      let down = 0;
      heights((el) => (el.style.visibility === "hidden" ? down : undefined));
      field.focus();
      down = 90;
      fireEvent.mouseUp(field, { clientY: 160 });
      act(() => keyboard());
      vi.advanceTimersByTime(40);
      expect(body.scrollTop).toBe(0);
      fireEvent.keyDown(field, { key: "a" });
      down = 600;
      // The keys for pictures are taller.
      act(() => keyboard(340));
      expect(body.scrollTop).toBe(590 + 20 - (200 - 8));
    });
  });

  it("shows the line of a text an iPhone's finger was on, where not even that fits", () => {
    const keyboard = apple();
    render(
      <Box>
        <textarea aria-label="Text" style={{ lineHeight: "20px" }} />
      </Box>,
    );
    const field = screen.getByLabelText<HTMLTextAreaElement>("Text");
    const body = laidOut(0, 800, () => field, 36);
    field.focus();
    // 300 down the text; a line's height over it and under it is seen, or as much of that as there is.
    fireEvent.mouseUp(field, { clientY: 380 });
    act(() => keyboard());
    vi.advanceTimersByTime(40);
    expect(body.scrollTop + 18).toBe(300);
  });
});

it("a long text stays as the reader types in it, though there is room for more of it again", () => {
  vi.useFakeTimers();
  styled(".orz-dialog-body { overflow-y: auto }");
  const phone = iphone();
  let up = 60;
  render(
    <Box>
      <textarea aria-label="Text" style={{ lineHeight: "20px" }} />
    </Box>,
  );
  const field = screen.getByLabelText<HTMLTextAreaElement>("Text");
  const body = laidOut(
    0,
    800,
    () => field,
    () => up,
  );
  const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
  // The text up to the caret, laid out once more.
  height.mockReturnValue(310);
  field.focus();
  fireEvent.mouseUp(field, { clientY: 380 });
  act(() => phone({ ...UP, height: 126 }, "resize"));
  vi.advanceTimersByTime(40);
  // The line the finger was on, 300 down, and one over it and under it.
  expect(body.scrollTop).toBe(320 - (60 - 8));
  fireEvent.keyDown(field, { key: "a" });
  up = 200;
  act(() => phone({ height: 280 }, "resize"));
  vi.advanceTimersByTime(40);
  expect(body.scrollTop).toBe(320 - (60 - 8));
});

it("follows nothing under a mouse, whose window may have a scroll bar at its foot", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE,
    media: query,
    addEventListener: noop,
    removeEventListener: noop,
  }));
  const vv = Object.assign(new EventTarget(), {
    ...{ height: window.innerHeight - 15, offsetTop: 0, scale: 1 },
  });
  const listened = vi.spyOn(vv, "addEventListener");
  vi.stubGlobal("visualViewport", vv);
  render(<Box focused />);
  vv.dispatchEvent(new Event("resize"));
  expect(told(surface())).toEqual(NOTHING);
  expect(listened).not.toHaveBeenCalled();
});

// The base files' part, which a skin has too.
describe("where the base file puts it", () => {
  const declared = (property: string, pseudo?: "::after") => {
    const won = partDeclaration(surface(), property, { touch: true, pseudo });
    return won && [won.layer, won.value.replace(/\s+/g, "")];
  };
  const LEFT = "var(--orz-overlay-bottom,0px)";

  function over(tree: ReactElement) {
    const phone = iphone();
    heights((el) => (isSurface(el) ? 714 : undefined));
    render(tree);
    const rest = {
      maxHeight: declared("max-height"),
      top: declared("top"),
      border: declared("border-bottom-width"),
    };
    act(() => phone(UP, "resize"));
    return rest;
  }

  it("a dialog in the middle of what is left, no taller, and in the window's with no keyboard", () => {
    const rest = over(<Box />);
    expect(rest.top).toEqual(["orz.base", "50%"]);
    expect(rest.maxHeight).toEqual(["orz.base", "calc(100dvh-2rem)"]);
    expect(declared("top")?.[1]).toBe(
      `calc(50%+(var(--orz-overlay-top,0px)+env(safe-area-inset-top,0px)-${LEFT})/2)`,
    );
    expect(declared("max-height")).toEqual([
      "orz.base",
      `calc(100%-var(--orz-overlay-top,0px)-env(safe-area-inset-top,0px)-${LEFT}-1rem)`,
    ]);
  });

  it("a sheet from the foot on the keys, its ground under them until it leaves", () => {
    const Bottom = Panel("bottom");
    over(<Bottom />);
    expect(declared("bottom")).toEqual(["orz.base", LEFT]);
    expect(declared("height", "::after")).toEqual(["orz.base", LEFT]);
    expect(declared("background-color", "::after")).toEqual([
      "orz.base",
      "var(--orz-popover,#fff)",
    ]);
    surface().setAttribute("data-state", "closed");
    expect(declared("height", "::after")).toBeUndefined();
  });

  it.each(["left", "right"] as const)(
    "a sheet from the %s where it was, its lower border the keyboard's",
    (side) => {
      const Side = Panel(side);
      const rest = over(<Side />);
      expect(rest.border).toEqual(["orz.base", "env(safe-area-inset-bottom)"]);
      expect(declared("border-bottom-width")).toEqual([
        "orz.base",
        `max(env(safe-area-inset-bottom),${LEFT})`,
      ]);
      expect(declared("height")).toEqual(["orz.base", "100%"]);
    },
  );
});
