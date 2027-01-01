import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button } from "../src/components/button.tsx";
import {
  SelectionAction,
  SelectionActionProvider,
  type SelectionOverflow,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";
import { POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { readPart } from "../src/names/index.ts";
import { DRAGGED, iphone } from "./iphone.ts";
import {
  closeWindows,
  opener,
  openWindow,
  ownRealm,
  renderThere,
} from "./other-window.tsx";
import { drawn, partCascaded, partPx } from "./part-css.ts";

/** One timeline entry: a header outside the region, and the body inside it. */
function Entry({ id, body }: { id: string; body: string }) {
  const region = useSelectionRegion(id);
  return (
    <article data-testid={id}>
      <header>{id} wrote</header>
      <div ref={region}>
        <p>{body}</p>
      </div>
    </article>
  );
}

function mount() {
  const onQuote = vi.fn();
  const view = render(
    <SelectionActionProvider>
      <Entry id="first" body="Alpha beta gamma." />
      <Entry id="second" body="Zeta eta." />
      <SelectionAction<string>>
        {({ text, value, dismiss }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onQuote(value, text);
              dismiss();
            }}
          >
            Quote reply
          </Button>
        )}
      </SelectionAction>
    </SelectionActionProvider>,
  );
  return { view, onQuote };
}

function select(start: Node, from: number, end: Node, to: number): void {
  const range = document.createRange();
  range.setStart(start, from);
  range.setEnd(end, to);
  const selection = window.getSelection();
  if (!selection) throw new Error("no selection support");
  selection.removeAllRanges();
  selection.addRange(range);
}

/** Lets the frame-batched read run, so "still absent" means something. */
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

function textOf(id: string, selector: string): Node {
  const node = screen.getByTestId(id).querySelector(selector)?.firstChild;
  if (!node) throw new Error(`no text under ${selector}`);
  return node;
}

/** Between the words and the bar. */
const GAP = 10;

const action = () => screen.queryByRole("button", { name: "Quote reply" });

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.unstubAllGlobals();
});

/**
 * The touch form, read from the selection-action look's CSS (part-css.ts): a float in the middle of
 * the window's foot, as wide as what it holds and never as wide as the window, over 4px clear of its
 * edge, which Safari on a phone colours its bar by; a button in it 44px high, and no point.
 */
function expectAtFoot(bar: Element, action: Element) {
  expect(readPart(bar, "selection-action")).toEqual({});
  expect(readPart(bar, "pane")).toBeNull();
  expect(bar.getAttribute("data-form")).toBe("foot");
  expect(bar.hasAttribute("data-side")).toBe(false);
  expect(bar.querySelector("[data-slot=selection-action-point]")).toBeNull();
  expect((bar as HTMLElement).style.left).toBe("");
  expect(partCascaded(bar, "position")).toBe("fixed");
  expect(partCascaded(bar, "z-index")).toBe("50");
  expect(partCascaded(bar, "width")).toBe("max-content");
  expect(partCascaded(bar, "inset-inline")).toBe("0");
  expect(partCascaded(bar, "margin-left")).toBe("auto");
  expect(partCascaded(bar, "margin-right")).toBe("auto");
  expect(partCascaded(bar, "bottom")).toMatch(
    /^max\(\s*0?\.875rem,\s*env\(safe-area-inset-bottom\)/,
  );
  expect(partCascaded(bar, "--tw-shadow")).toBe(
    drawn("selection-action", "shadow-overlay", "--tw-shadow"),
  );
  expect(partPx(action, "min-height")).toBe(44);
}

describe("SelectionAction", () => {
  it("acts on text selected inside one region, with that region's value", async () => {
    const { onQuote } = mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    fireEvent.click(await screen.findByRole("button", { name: "Quote reply" }));
    expect(onQuote).toHaveBeenCalledWith("first", "Alpha");
    await waitFor(() => expect(action()).toBeNull());
  });

  it("stays away when the selection runs into the next region", async () => {
    mount();
    select(textOf("first", "p"), 0, textOf("second", "p"), 4);
    await settle();
    expect(action()).toBeNull();
  });

  it("stays away when the selection reaches out of its region", async () => {
    mount();
    select(textOf("first", "header"), 0, textOf("first", "p"), 4);
    await settle();
    expect(action()).toBeNull();
  });

  // Chrome and WebKit end three clicks at the start of the next paragraph, line breaks and all.
  describe("hands over no empty line at either end of the text (UI-802)", () => {
    /** The first entry's words picked, and what the browser has as the text of them. */
    async function offered(told: string) {
      const { onQuote } = mount();
      const alpha = textOf("first", "p") as Text;
      select(alpha, 0, alpha, alpha.length);
      const own = vi
        .spyOn(window.getSelection() as Selection, "toString")
        .mockReturnValue(told);
      document.dispatchEvent(new Event("selectionchange"));
      await settle();
      own.mockRestore();
      const button = action();
      if (button !== null) fireEvent.click(button);
      return onQuote.mock.lastCall?.[1];
    }

    it.each([
      ["one after it", "Alpha beta.\n", "Alpha beta."],
      ["two after it", "Alpha beta.\n\n", "Alpha beta."],
      ["some before it", "\n\nAlpha beta.", "Alpha beta."],
      ["lines of spaces alone", " \n\t\nAlpha.\n  \n", "Alpha."],
      [
        "but the first line's indent",
        "\n    if (a) {\n      b();\n",
        "    if (a) {\n      b();",
      ],
      [
        "but the empty lines between",
        "Alpha.\n\n\nBeta.\n\n",
        "Alpha.\n\n\nBeta.",
      ],
      ["but a space picked after a word", "Alpha ", "Alpha "],
      ["but nothing where there is none", "  Alpha.", "  Alpha."],
    ])("%s", async (_, told, text) => {
      expect(await offered(told)).toBe(text);
    });

    // Of code, one is a line to comment on.
    it("and offers empty lines alone still, with no text", async () => {
      expect(await offered("\n\n")).toBe("");
    });

    it("and nothing where there is no text at all", async () => {
      expect(await offered("")).toBeUndefined();
    });
  });

  it("survives its own press collapsing the selection", async () => {
    const { onQuote } = mount();
    const zeta = textOf("second", "p");
    select(zeta, 0, zeta, 4);
    const button = await screen.findByRole("button", { name: "Quote reply" });
    fireEvent.pointerDown(button);
    window.getSelection()?.removeAllRanges();
    fireEvent.pointerUp(button);
    await settle();
    fireEvent.click(button);
    expect(onQuote).toHaveBeenCalledWith("second", "Zeta");
  });

  it("offers nothing for a caret in a field, nor searches the region for it", async () => {
    function Editing() {
      const region = useSelectionRegion("draft");
      return (
        <div ref={region}>
          <textarea data-testid="field" defaultValue="A draft" />
        </div>
      );
    }
    render(
      <SelectionActionProvider>
        <Editing />
        <SelectionAction<string>>
          {() => <button type="button">Quote reply</button>}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const field = screen.getByTestId("field");
    // As Chrome and WebKit tell a caret in it: the place of the field, and round the field.
    const own = document.createRange();
    own.setStartBefore(field);
    own.collapse(true);
    const around = document.createRange();
    around.selectNode(field);
    const asked = vi.fn(() => [around]);
    vi.spyOn(window, "getSelection").mockReturnValue({
      rangeCount: 1,
      toString: () => "",
      getRangeAt: () => own,
      getComposedRanges: asked,
      removeAllRanges: () => {},
    } as unknown as Selection);
    document.dispatchEvent(new Event("selectionchange"));
    await settle();
    expect(action()).toBeNull();
    // Once a letter typed, with no shadow root looked for.
    expect(asked).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
  });

  describe("judges a region by the letters picked, not by where the selection ends (UI-764)", () => {
    // Every letter is drawn somewhere, or none is seen.
    beforeEach(() => {
      vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
        this: Range,
      ) {
        const box = DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 20 });
        return (this.toString().trim() === ""
          ? []
          : [box]) as unknown as DOMRectList;
      });
    });
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("takes three clicks on a region's last paragraph, which end at the next block's start", async () => {
      const { onQuote } = mount();
      const second = screen.getByTestId("second");
      const alpha = textOf("first", "p");
      // The next entry's header, and the next entry itself.
      for (const [node, offset] of [
        [textOf("second", "header"), 0],
        [second, 0],
      ] as const) {
        select(alpha, 0, node, offset);
        fireEvent.click(
          await screen.findByRole("button", { name: "Quote reply" }),
        );
        expect(onQuote).toHaveBeenLastCalledWith("first", "Alpha beta gamma.");
        await waitFor(() => expect(action()).toBeNull());
      }
    });

    it("tells the end as the last letter's, and that nothing was cut off", async () => {
      const seen = vi.fn();
      render(
        <>
          <SelectionActionProvider>
            <Entry id="only" body="Alpha beta." />
            <SelectionAction<string>>
              {(selection) => {
                seen(selection);
                return <button type="button">Quote reply</button>;
              }}
            </SelectionAction>
          </SelectionActionProvider>
          <p data-testid="after">Not part of it.</p>
        </>,
      );
      const words = textOf("only", "p");
      select(words, 0, screen.getByTestId("after"), 0);
      await screen.findByRole("button", { name: "Quote reply" });
      expect(seen).toHaveBeenLastCalledWith(
        expect.objectContaining({
          text: "Alpha beta.",
          start: { node: words, offset: 0 },
          end: { node: words, offset: 11 },
          clamped: { start: false, end: false },
        }),
      );
    });

    it("takes one that starts after the last letter of the block before", async () => {
      const { onQuote } = mount();
      const alpha = textOf("first", "p") as Text;
      select(alpha, alpha.length, textOf("second", "p"), 4);
      await settle();
      // The second entry's header lies between, and is picked.
      expect(action()).toBeNull();
      const header = screen.getByTestId("second").querySelector("header")
        ?.lastChild as Text;
      select(header, header.length, textOf("second", "p"), 4);
      fireEvent.click(
        await screen.findByRole("button", { name: "Quote reply" }),
      );
      expect(onQuote).toHaveBeenCalledWith("second", "Zeta");
    });

    it("stays away once a letter of the next block is picked", async () => {
      mount();
      select(textOf("first", "p"), 0, textOf("second", "header"), 1);
      await settle();
      expect(action()).toBeNull();
    });
  });

  it("goes once the selection does", async () => {
    mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await screen.findByRole("button", { name: "Quote reply" });
    window.getSelection()?.removeAllRanges();
    await waitFor(() => expect(action()).toBeNull());
  });

  it("waits for a drag to end before it shows", async () => {
    mount();
    fireEvent.pointerDown(screen.getByTestId("first"));
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await settle();
    expect(action()).toBeNull();
    fireEvent.pointerUp(screen.getByTestId("first"));
    expect(
      await screen.findByRole("button", { name: "Quote reply" }),
    ).toBeTruthy();
  });

  // An iPhone tells of a handle's drag with one `pointerdown`, and iOS 27.3 of its end with nothing at all.
  describe("reads what a finger picks once it holds still, as it may not tell that it let go (UI-801)", () => {
    const FINGER = { pointerType: "touch", button: 0 };
    const words = () => screen.getByTestId("first");
    /** Longer than the words picked have to hold still. */
    const rest = () =>
      act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 330));
      });
    /** The first word picked and offered, and the finger down on its handle. */
    async function held() {
      const { onQuote } = mount();
      const alpha = textOf("first", "p") as Text;
      select(alpha, 0, alpha, 5);
      const button = await screen.findByRole("button", { name: "Quote reply" });
      fireEvent.pointerDown(words(), FINGER);
      return { alpha, button, onQuote };
    }

    it("the words a handle was dragged to, with no end told", async () => {
      const { alpha, onQuote } = await held();
      for (const to of [7, 8, 10]) select(alpha, 0, alpha, to);
      await rest();
      fireEvent.click(action() as Element);
      expect(onQuote).toHaveBeenCalledWith("first", "Alpha beta");
    });

    it("not while they still change, and the action of those before stays up", async () => {
      const { alpha, button, onQuote } = await held();
      for (const to of [7, 8, 9, 10]) {
        select(alpha, 0, alpha, to);
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 90));
        });
        expect(action()).toBe(button);
      }
      fireEvent.click(button);
      expect(onQuote).toHaveBeenCalledWith("first", "Alpha");
    });

    it("the word of a long press, with the finger still down", async () => {
      mount();
      fireEvent.pointerDown(words(), FINGER);
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      await settle();
      expect(action()).toBeNull();
      await rest();
      expect(action()).not.toBeNull();
    });

    it.each(["pointerUp", "pointerCancel"] as const)(
      "at once where its end is told (%s)",
      async (end) => {
        const { alpha, button, onQuote } = await held();
        select(alpha, 0, alpha, 10);
        fireEvent[end](words(), FINGER);
        await settle();
        fireEvent.click(button);
        expect(onQuote).toHaveBeenCalledWith("first", "Alpha beta");
      },
    );

    it.each(["mouse", "pen"])(
      "but a %s's only once it is up, however long it holds still",
      async (pointerType) => {
        mount();
        // A finger's before it, never told of again, is no reason to.
        fireEvent.pointerDown(words(), FINGER);
        const alpha = textOf("first", "p");
        select(alpha, 0, alpha, 5);
        fireEvent.pointerDown(words(), { pointerType, button: 0 });
        select(alpha, 0, alpha, 10);
        await rest();
        expect(action()).toBeNull();
        fireEvent.pointerUp(words(), { pointerType, button: 0 });
        await settle();
        expect(action()).not.toBeNull();
      },
    );

    it("at once for a press on the action, which acts on them though it collapses them", async () => {
      const { alpha, button, onQuote } = await held();
      select(alpha, 0, alpha, 10);
      fireEvent.pointerDown(button, FINGER);
      window.getSelection()?.removeAllRanges();
      await settle();
      fireEvent.pointerUp(button, FINGER);
      await settle();
      fireEvent.click(action() as Element);
      expect(onQuote).toHaveBeenCalledWith("first", "Alpha beta");
    });

    it("and takes the action away with the tap that lets go of them", async () => {
      await held();
      window.getSelection()?.removeAllRanges();
      await settle();
      expect(action()).toBeNull();
    });

    it("words that change under a selection that stays", async () => {
      const { alpha, onQuote } = await held();
      alpha.replaceData(1, 3, "LPH");
      await rest();
      fireEvent.click(action() as Element);
      expect(onQuote).toHaveBeenCalledWith("first", "ALPHa");
    });
  });

  // Three clicks held and dragged on came to the action of the second, at the end of the page, and WebKit and
  // Chrome selected all up to there.
  describe("lets a mouse that selects through to the words under it (UI-787)", () => {
    const LEFT = { pointerType: "mouse", button: 0 };
    async function shown() {
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const button = await screen.findByRole("button", { name: "Quote reply" });
      return button.closest<HTMLElement>("[data-selection-action]");
    }
    const passes = (bar: HTMLElement | null) => bar?.style.pointerEvents;
    const words = () => screen.getByTestId("first");

    it("from a press beside it until the button is up", async () => {
      const bar = await shown();
      expect(passes(bar)).toBe("");
      fireEvent.pointerDown(words(), LEFT);
      expect(passes(bar)).toBe("none");
      fireEvent.pointerUp(words(), LEFT);
      expect(passes(bar)).toBe("");
      fireEvent.pointerDown(words(), LEFT);
      fireEvent.pointerCancel(words(), LEFT);
      expect(passes(bar)).toBe("");
    });

    it("where it is drawn with the button down already, as a quick third click has it", async () => {
      mount();
      const alpha = textOf("first", "p");
      await act(async () => {
        select(alpha, 0, alpha, 5);
        for (let i = 0; i < 3; i++)
          await new Promise((resolve) => requestAnimationFrame(resolve));
        fireEvent.pointerDown(words(), LEFT);
        expect(action()).toBeNull();
      });
      const bar = action()?.closest<HTMLElement>("[data-selection-action]");
      expect(passes(bar ?? null)).toBe("none");
      fireEvent.pointerUp(words(), LEFT);
      expect(passes(bar ?? null)).toBe("");
    });

    it("not from a press on itself, nor for a pen or another button", async () => {
      const bar = await shown();
      fireEvent.pointerDown(action() as Element, LEFT);
      expect(passes(bar)).toBe("");
      fireEvent.pointerUp(words(), LEFT);
      for (const other of [
        { ...LEFT, pointerType: "pen" },
        { ...LEFT, button: 2 },
      ]) {
        fireEvent.pointerDown(words(), other);
        expect(passes(bar)).toBe("");
        fireEvent.pointerUp(words(), other);
      }
    });

    it("until the words themselves are dragged, of which WebKit tells no end", async () => {
      const bar = await shown();
      fireEvent.pointerDown(words(), LEFT);
      // One the app will not have goes on as a selection.
      const refuse = (event: Event) => event.preventDefault();
      words().addEventListener("dragstart", refuse);
      fireEvent.dragStart(words());
      expect(passes(bar)).toBe("none");
      words().removeEventListener("dragstart", refuse);
      fireEvent.dragStart(words());
      expect(passes(bar)).toBe("");
      // And the next selection is read.
      const zeta = textOf("second", "p");
      select(zeta, 0, zeta, 4);
      fireEvent.click(
        await screen.findByRole("button", { name: "Quote reply" }),
      );
      await waitFor(() => expect(action()).toBeNull());
    });
  });

  // A handle dragged down to the action, at the foot of a phone's window, had all up to the page's end picked.
  describe("lets a finger that selects through to the words under it (UI-804)", () => {
    const FINGER = {
      pointerType: "touch",
      button: 0,
      clientX: 40,
      clientY: 60,
    };
    const words = () => screen.getByTestId("first");
    const passes = () =>
      action()?.closest<HTMLElement>("[data-selection-action]")?.style
        .pointerEvents;
    const wait = (ms: number) =>
      act(async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
      });
    /** Longer than the words picked have to hold still. */
    const REST = 330;
    async function shown() {
      const { onQuote } = mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      await screen.findByRole("button", { name: "Quote reply" });
      return { alpha, onQuote };
    }
    /** What is drawn at the finger's place, as the action lets it through or not. */
    function under(target: Element, over: Element | null = null) {
      const at = vi.fn(() => over ?? (passes() === "none" ? target : action()));
      vi.spyOn(document, "elementFromPoint").mockImplementation(at);
      return at;
    }
    afterEach(() => vi.restoreAllMocks());

    it("from its coming down on a handle until the words hold still, and again as they change", async () => {
      const { alpha } = await shown();
      expect(passes()).toBe("");
      fireEvent.pointerDown(words(), FINGER);
      expect(passes()).toBe("none");
      for (const to of [7, 8, 9]) {
        select(alpha, 0, alpha, to);
        await wait(90);
        expect(passes()).toBe("none");
      }
      await wait(REST);
      expect(passes()).toBe("");
      // iOS 27.3 tells no end, and this may be one that only held still.
      select(alpha, 0, alpha, 10);
      await settle();
      expect(passes()).toBe("none");
      await wait(REST);
      expect(passes()).toBe("");
    });

    it.each(["pointerUp", "pointerCancel"] as const)(
      "no longer than it is down where that is told (%s)",
      async (end) => {
        const { alpha } = await shown();
        fireEvent.pointerDown(words(), FINGER);
        select(alpha, 0, alpha, 10);
        await settle();
        fireEvent[end](words(), FINGER);
        expect(passes()).toBe("");
        // What Safari tells of the selection after that is no finger's.
        select(alpha, 0, alpha, 11);
        await settle();
        expect(passes()).toBe("");
      },
    );

    it("but the word of a long press brings it up to be pressed at once", async () => {
      mount();
      fireEvent.pointerDown(words(), FINGER);
      await wait(REST);
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      await wait(REST);
      expect(action()).not.toBeNull();
      expect(passes()).toBe("");
    });

    it("but not a new press on it, which is the action's and not the link's under it", async () => {
      const { alpha, onQuote } = await shown();
      const link = words().querySelector("header") as Element;
      const pressed = vi.fn();
      link.addEventListener("pointerdown", pressed);
      fireEvent.pointerDown(words(), FINGER);
      select(alpha, 0, alpha, 10);
      await settle();
      under(link);
      // Let go of with nothing told, and down again on the action before it takes one.
      fireEvent.pointerDown(link, FINGER);
      expect(passes()).toBe("");
      expect(pressed).not.toHaveBeenCalled();
      window.getSelection()?.removeAllRanges();
      await settle();
      fireEvent.pointerUp(link, FINGER);
      await settle();
      fireEvent.click(action() as Element);
      expect(onQuote).toHaveBeenCalledWith("first", "Alpha beta");
    });

    it("nor one on what lies over it, a toast, or beside it", async () => {
      const { alpha } = await shown();
      const toast = document.body.appendChild(document.createElement("p"));
      const pressed = vi.fn();
      toast.addEventListener("pointerdown", pressed);
      for (const over of [toast, words()]) {
        fireEvent.pointerDown(words(), FINGER);
        select(alpha, 0, alpha, over === toast ? 10 : 7);
        await settle();
        under(words(), over);
        fireEvent.pointerDown(over, FINGER);
        // Its own, and it may be the next that selects.
        expect(passes()).toBe("none");
        fireEvent.pointerUp(over, FINGER);
        expect(passes()).toBe("");
      }
      expect(pressed).toHaveBeenCalledTimes(1);
      toast.remove();
    });

    it("asks what is under a press only while it lets one through", async () => {
      const { alpha } = await shown();
      const at = under(words());
      fireEvent.pointerDown(words(), FINGER);
      select(alpha, 0, alpha, 10);
      await wait(REST);
      fireEvent.pointerDown(words(), FINGER);
      fireEvent.pointerUp(words(), FINGER);
      fireEvent.pointerDown(words(), { ...FINGER, pointerType: "mouse" });
      fireEvent.pointerDown(words(), { ...FINGER, pointerType: "mouse" });
      expect(at).not.toHaveBeenCalled();
      fireEvent.pointerUp(words(), { ...FINGER, pointerType: "mouse" });
    });
  });

  it("floats beside the selection for a mouse", async () => {
    mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    const button = await screen.findByRole("button", { name: "Quote reply" });
    const box = button.parentElement as Element;
    expect(readPart(box, "selection-action")).toEqual({});
    expect(readPart(box, "pane")).toBeNull();
    expect(partCascaded(box, "position")).toBe("fixed");
    expect(partCascaded(box, "z-index")).toBe("50");
    // As wide as what it holds wherever `left` puts it, near the window's edge as well.
    expect(partCascaded(box, "width")).toBe("max-content");
    expect(partCascaded(box, "bottom")).toBeUndefined();
    expect(box.hasAttribute("data-form")).toBe(false);
    // One float holds every action. A bare one is written in its ink, at its size's own height.
    expect(partCascaded(box, "--tw-shadow")).toBe(
      drawn("selection-action", "shadow-overlay", "--tw-shadow"),
    );
    expect(partCascaded(box, "background-color")).toBe(
      drawn("selection-action", "bg-popover", "background-color"),
    );
    expect(partCascaded(button, "color")).toBe(
      drawn("button", "text-popover-foreground", "color"),
    );
    expect(partPx(button, "min-height")).toBe(24);
  });

  describe("in an 800 × 600 window", () => {
    const own = Object.getOwnPropertyDescriptors(document.documentElement);
    afterEach(() => {
      vi.restoreAllMocks();
      for (const key of ["clientWidth", "clientHeight"] as const) {
        const was = own[key];
        if (was) Object.defineProperty(document.documentElement, key, was);
        else Reflect.deleteProperty(document.documentElement, key);
      }
    });

    /** A selection and its region where the test says, the action 120 × 28. */
    function stage(
      selection: { top: number; bottom: number },
      region: { top: number; bottom: number; right: number },
    ) {
      Object.defineProperty(document.documentElement, "clientWidth", {
        configurable: true,
        value: 800,
      });
      Object.defineProperty(document.documentElement, "clientHeight", {
        configurable: true,
        value: 600,
      });
      const lines = DOMRect.fromRect({
        x: 0,
        y: selection.top,
        width: 40,
        height: selection.bottom - selection.top,
      });
      vi.spyOn(Range.prototype, "getBoundingClientRect").mockReturnValue(lines);
      vi.spyOn(Range.prototype, "getClientRects").mockReturnValue([
        lines,
      ] as unknown as DOMRectList);
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
        function (this: Element) {
          if (this.getAttribute("data-slot") === "selection-action")
            return DOMRect.fromRect({ x: 0, y: 0, width: 120, height: 28 });
          return DOMRect.fromRect({
            x: 0,
            y: region.top,
            width: region.right,
            height: region.bottom - region.top,
          });
        },
      );
    }

    const floating = async () =>
      (await screen.findByRole("button", { name: "Quote reply" }))
        .parentElement as HTMLElement;

    it("floats under the selection's last line where the window has room", async () => {
      stage({ top: 100, bottom: 120 }, { top: 0, bottom: 400, right: 800 });
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const box = await floating();
      expect(box.style.top).toBe(`${120 + GAP}px`);
      // The letter stands by the window's edge; the action stops short of it.
      expect(box.style.left).toBe("8px");
    });

    it("floats over the selection's first line when the window ends below it", async () => {
      stage({ top: 560, bottom: 590 }, { top: 0, bottom: 595, right: 700 });
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const box = await floating();
      expect(box.style.top).toBe(`${560 - GAP - 28}px`);
      expect(box.dataset.side).toBe("top");
    });

    it("stays inside the window by its edge when neither fits", async () => {
      stage({ top: 10, bottom: 590 }, { top: 0, bottom: 600, right: 60 });
      mount();
      const alpha = textOf("first", "p");
      select(alpha, 0, alpha, 5);
      const box = await floating();
      expect(box.style.top).toBe(`${600 - 8 - 28}px`);
      expect(box.style.left).toBe("8px");
      expect(box.hasAttribute("data-side")).toBe(false);
    });

    describe("in a box that scrolls, showing 100 to 300", () => {
      /** The region inside the box, the selection where the test says. */
      async function placed(selection: { top: number; bottom: number }) {
        stage(selection, { top: 0, bottom: 595, right: 700 });
        const rects = vi.mocked(Element.prototype.getBoundingClientRect);
        const own = rects.getMockImplementation();
        rects.mockImplementation(function (this: Element) {
          if (this.getAttribute("data-testid") === "box") {
            return DOMRect.fromRect({ x: 0, y: 100, width: 700, height: 200 });
          }
          return own?.call(this) ?? DOMRect.fromRect();
        });
        render(
          <SelectionActionProvider>
            <div data-testid="box" style={{ overflowY: "auto" }}>
              <Entry id="first" body="Alpha beta gamma." />
            </div>
            <SelectionAction<string>>
              {() => <button type="button">Quote reply</button>}
            </SelectionAction>
          </SelectionActionProvider>,
        );
        Object.defineProperty(screen.getByTestId("box"), "clientHeight", {
          configurable: true,
          value: 200,
        });
        const alpha = textOf("first", "p");
        select(alpha, 0, alpha, 5);
        return waitFor(() => {
          const box = document.querySelector<HTMLElement>(
            "[data-slot=selection-action]",
          );
          if (!box?.style.top) throw new Error("not placed");
          return box;
        });
      }

      /** Moves the selection, as a scroll of the box does, and sends the scroll. */
      function scrollTo(selection: { top: number; bottom: number }) {
        const lines = DOMRect.fromRect({
          x: 0,
          y: selection.top,
          width: 40,
          height: selection.bottom - selection.top,
        });
        vi.mocked(Range.prototype.getClientRects).mockReturnValue([
          lines,
        ] as unknown as DOMRectList);
        fireEvent.scroll(screen.getByTestId("box"));
      }

      it("floats under a selection the box shows", async () => {
        const box = await placed({ top: 150, bottom: 170 });
        expect(box.style.top).toBe(`${170 + GAP}px`);
        expect(box.style.visibility).toBe("");
      });

      it("goes out of sight with a selection scrolled out of the box's top", async () => {
        const box = await placed({ top: 60, bottom: 80 });
        expect(box.style.visibility).toBe("hidden");
        expect(action()).toBeNull();
      });

      it("goes out of sight with a selection scrolled out of the box's foot", async () => {
        const box = await placed({ top: 320, bottom: 340 });
        expect(box.style.visibility).toBe("hidden");
      });

      it("floats over a selection whose last line the box's foot cuts off", async () => {
        const box = await placed({ top: 270, bottom: 310 });
        expect(box.style.top).toBe(`${270 - GAP - 28}px`);
        expect(box.style.visibility).toBe("");
      });

      it("reads a region that scrolls by its content, not its box", async () => {
        stage({ top: 270, bottom: 310 }, { top: 100, bottom: 300, right: 700 });
        function Scrolling() {
          const region = useSelectionRegion("box");
          return (
            <div ref={region} data-testid="box" style={{ overflowY: "auto" }}>
              <p>Alpha beta gamma.</p>
            </div>
          );
        }
        render(
          <SelectionActionProvider>
            <Scrolling />
            <SelectionAction<string>>
              {() => <button type="button">Quote reply</button>}
            </SelectionAction>
          </SelectionActionProvider>,
        );
        const region = screen.getByTestId("box");
        for (const [key, value] of [
          ["clientHeight", 200],
          ["scrollHeight", 600],
        ] as const) {
          Object.defineProperty(region, key, { configurable: true, value });
        }
        const alpha = region.querySelector("p")?.firstChild as Text;
        select(alpha, 0, alpha, 5);
        // Its last line runs on past the box's foot, the region's content
        // with it: the action goes over the first line, inside the box.
        const box = await waitFor(() => {
          const el = document.querySelector<HTMLElement>(
            "[data-slot=selection-action]",
          );
          if (!el?.style.top) throw new Error("not placed");
          return el;
        });
        expect(box.style.top).toBe(`${270 - GAP - 28}px`);
      });

      it("follows a scroll of the box", async () => {
        const box = await placed({ top: 150, bottom: 170 });
        expect(box.style.visibility).toBe("");
        scrollTo({ top: 60, bottom: 80 });
        await waitFor(() => expect(box.style.visibility).toBe("hidden"));
        scrollTo({ top: 180, bottom: 200 });
        await waitFor(() => expect(box.style.top).toBe(`${200 + GAP}px`));
        expect(box.style.visibility).toBe("");
      });
    });

    describe("under sticky bars, 60 over the page and 100 under it", () => {
      const root = document.documentElement;
      beforeEach(() => {
        root.style.scrollPaddingTop = "60px";
        root.style.scrollPaddingBottom = "100px";
      });
      afterEach(() => {
        root.style.removeProperty("scroll-padding-top");
        root.style.removeProperty("scroll-padding-bottom");
      });

      async function placed(
        selection: { top: number; bottom: number },
        onStage = () => {},
      ) {
        stage(selection, { top: 0, bottom: 595, right: 700 });
        onStage();
        mount();
        const alpha = textOf("first", "p");
        select(alpha, 0, alpha, 5);
        // By its slot: the action under a bar is out of reach, its button
        // with it.
        return waitFor(() => {
          const box = document.querySelector<HTMLElement>(
            "[data-slot=selection-action]",
          );
          if (!box?.style.top) throw new Error("not placed");
          return box;
        });
      }

      it("floats under the selection, clear of the bars", async () => {
        const box = await placed({ top: 100, bottom: 120 });
        expect(box.style.top).toBe(`${120 + GAP}px`);
        expect(box.style.visibility).toBe("");
      });

      it("keeps to what an iPhone's keyboard leaves, where the page is panned under it (UI-730)", async () => {
        const phone = () => iphone()(DRAGGED);
        const box = await placed({ top: 100, bottom: 120 }, phone);
        // Its style counts from the layout viewport's top, 277 above what is in sight.
        expect(box.style.top).toBe(`${120 + GAP + 277}px`);
        cleanup();
        // The strip ends at 376, less the bar's 100: over the selection, not under it.
        const over = await placed({ top: 230, bottom: 260 }, phone);
        expect(over.style.top).toBe(`${230 - GAP - 28 + 277}px`);
      });

      it("goes under the top bar with a selection scrolled under it", async () => {
        const box = await placed({ top: 20, bottom: 40 });
        expect(box.style.top).toBe(`${40 + GAP}px`);
        expect(box.style.visibility).toBe("hidden");
        expect(action()).toBeNull();
      });

      it("floats over the selection when the bottom bar covers the room under it", async () => {
        const box = await placed({ top: 400, bottom: 480 });
        expect(box.style.top).toBe(`${400 - GAP - 28}px`);
        expect(box.style.visibility).toBe("");
      });

      it("stays between the bars when neither place fits", async () => {
        const box = await placed({ top: 50, bottom: 590 });
        expect(box.style.top).toBe(`${600 - 100 - 28}px`);
        expect(box.style.visibility).toBe("");
      });

      it("goes under the bottom bar with a selection scrolled under it", async () => {
        const box = await placed({ top: 560, bottom: 580 });
        expect(box.style.visibility).toBe("hidden");
        expect(action()).toBeNull();
      });
    });

    describe("with a code block's lines in a shadow root", () => {
      /** A region of prose and a host whose two lines are in its open shadow root. */
      function Fenced() {
        const region = useSelectionRegion("fenced");
        return (
          <div ref={region} data-testid="fenced">
            <p>Before the code.</p>
            <div data-testid="host" />
            <p data-testid="after">After the code.</p>
          </div>
        );
      }

      function mountFenced() {
        const seen: Range[] = [];
        const texts: string[] = [];
        render(
          <SelectionActionProvider>
            <Fenced />
            <Entry id="second" body="Zeta eta." />
            <SelectionAction<string>>
              {({ range, text }) => {
                seen.push(range);
                texts.push(text);
                return <button type="button">Quote reply</button>;
              }}
            </SelectionAction>
          </SelectionActionProvider>,
        );
        const host = screen.getByTestId("host");
        const shadow = host.attachShadow({ mode: "open" });
        shadow.innerHTML = "<div>const a = 1;</div><div>const b = 2;</div>";
        const [a, b] = [...shadow.querySelectorAll("div")].map(
          (line) => line.firstChild as Text,
        );
        const prose = textOf("fenced", "p");
        if (!a || !b) throw new Error("no lines");
        // Each text's line box: the prose, the two lines of code, and what comes after.
        const lines = new Map<Node, { top: number; bottom: number }>([
          [prose, { top: 40, bottom: 60 }],
          [a, { top: 100, bottom: 120 }],
          [b, { top: 120, bottom: 140 }],
          [
            screen.getByTestId("after").firstChild as Text,
            { top: 160, bottom: 180 },
          ],
          [textOf("second", "header"), { top: 200, bottom: 220 }],
          [textOf("second", "p"), { top: 220, bottom: 240 }],
        ]);
        vi.spyOn(Range.prototype, "getClientRects").mockImplementation(
          function (this: Range) {
            const rects: DOMRect[] = [];
            for (const [node, line] of lines) {
              if (this.collapsed) break;
              if (node.getRootNode() !== this.startContainer.getRootNode())
                continue;
              if (!this.intersectsNode(node)) continue;
              rects.push(
                DOMRect.fromRect({
                  x: 0,
                  y: line.top,
                  width: 40,
                  height: line.bottom - line.top,
                }),
              );
            }
            return rects as unknown as DOMRectList;
          },
        );
        const after = screen.getByTestId("after").firstChild as Text;
        return { host, prose, after, a, b, seen, texts };
      }

      type Point = [node: Node, offset: number];

      /** A range as its ends are told outside every shadow root: one in the host's as the host's own place. */
      function rescoped(host: Element, start: Point, end: Point): Range {
        const range = document.createRange();
        const isIn = ([node]: Point) => node.getRootNode() === host.shadowRoot;
        if (isIn(start)) range.setStartBefore(host);
        else range.setStart(...start);
        if (isIn(end)) range.setEndAfter(host);
        else range.setEnd(...end);
        return range;
      }

      /**
       * Selects as each browser reports a selection that a shadow root is about, read from a real mouse
       * in the three (UI-763). `getComposedRanges` tells the ends in all of them, given that shadow root,
       * and without it the host's place. The rest is no guide: Chrome gives a range collapsed at the
       * host, Firefox one collapsed where the drag ended, with no text, and WebKit no range at all.
       */
      function selectComposed(
        host: Element,
        start: Point,
        end: Point,
        /** What the browser's `toString()` gives for it. */
        text = "const a",
        browser: "Chrome" | "Firefox" | "WebKit" = "Chrome",
      ) {
        const own = document.createRange();
        if (browser === "Firefox") own.setStart(...end);
        else own.setStartBefore(host);
        own.collapse(true);
        const around = rescoped(host, start, end);
        const getComposedRanges = vi.fn(
          ({ shadowRoots = [] }: GetComposedRangesOptions = {}) =>
            shadowRoots.includes(host.shadowRoot as ShadowRoot)
              ? [
                  {
                    startContainer: start[0],
                    startOffset: start[1],
                    endContainer: end[0],
                    endOffset: end[1],
                    collapsed: false,
                  },
                ]
              : [around],
        );
        vi.spyOn(window, "getSelection").mockReturnValue({
          rangeCount: browser === "WebKit" ? 0 : 1,
          toString: () => (browser === "Firefox" ? "" : text),
          getRangeAt: () => {
            if (browser === "WebKit") throw new DOMException("no range");
            return own;
          },
          getComposedRanges,
          removeAllRanges: () => {},
        } as unknown as Selection);
        document.dispatchEvent(new Event("selectionchange"));
        return getComposedRanges;
      }

      it("floats under a selection inside the shadow root", async () => {
        stage({ top: 0, bottom: 0 }, { top: 0, bottom: 400, right: 700 });
        const { host, a, b, seen } = mountFenced();
        selectComposed(host, [a, 0], [b, 5]);
        const box = await floating();
        expect(box.style.top).toBe(`${140 + GAP}px`);
        expect(seen.at(-1)?.startContainer).toBe(a);
        expect(seen.at(-1)?.endContainer).toBe(b);
      });

      it("takes a selection from the prose into the shadow root, and its range the whole host", async () => {
        stage({ top: 0, bottom: 0 }, { top: 0, bottom: 400, right: 700 });
        const { host, prose, a, seen } = mountFenced();
        selectComposed(host, [prose, 3], [a, 5]);
        const box = await floating();
        expect(box.style.top).toBe(`${120 + GAP}px`);
        const range = seen.at(-1);
        expect(range?.startContainer).toBe(prose);
        expect(range?.startOffset).toBe(3);
        expect(range?.comparePoint(host, 0)).toBe(0);
        expect(range?.comparePoint(host, host.childNodes.length)).toBe(0);
      });

      it("places a selection across the shadow root's edge by the lines its ends are on", async () => {
        stage({ top: 0, bottom: 0 }, { top: 0, bottom: 400, right: 700 });
        const { host, prose, a } = mountFenced();
        // Firefox gives a range from the prose up to the host a box as tall
        // as the host, every line of the code in it.
        const rects = vi.mocked(Range.prototype.getClientRects);
        const own = rects.getMockImplementation();
        rects.mockImplementation(function (this: Range) {
          const list = [...(own?.call(this) ?? [])];
          if (this.endContainer === host.parentNode) {
            list.push(
              DOMRect.fromRect({ x: 0, y: 100, width: 400, height: 140 }),
            );
          }
          return list as unknown as DOMRectList;
        });
        selectComposed(host, [prose, 3], [a, 5]);
        const box = await floating();
        expect(box.style.top).toBe(`${120 + GAP}px`);
      });

      it("takes the text of a selection inside the shadow root from the browser", async () => {
        const { host, a, b, texts } = mountFenced();
        selectComposed(host, [a, 0], [b, 5], "const a = 1;\nconst b");
        await screen.findByRole("button", { name: "Quote reply" });
        expect(texts.at(-1)).toBe("const a = 1;\nconst b");
      });

      it("reads the whole text of a selection from the prose up into the shadow root", async () => {
        const { host, prose, a, texts } = mountFenced();
        // Chrome keeps the part inside the shadow root alone.
        selectComposed(host, [prose, 3], [a, 5], "const");
        await screen.findByRole("button", { name: "Quote reply" });
        expect(texts.at(-1)).toBe("ore the code.\n\nconst");
      });

      it("reads the whole text of a selection from the shadow root down into the prose", async () => {
        const { host, b, after, texts } = mountFenced();
        selectComposed(host, [b, 5], [after, 5], " b = 2;");
        await screen.findByRole("button", { name: "Quote reply" });
        expect(texts.at(-1)).toBe("b = 2;\n\nAfter");
      });

      describe.each(["Chrome", "Firefox", "WebKit"] as const)(
        "as %s reports it (UI-763)",
        (browser) => {
          it("takes a selection from the prose into the shadow root", async () => {
            const { host, prose, a, texts } = mountFenced();
            selectComposed(host, [prose, 3], [a, 5], "const", browser);
            await screen.findByRole("button", { name: "Quote reply" });
            expect(texts.at(-1)).toBe("ore the code.\n\nconst");
          });

          it("takes one out of the shadow root into the prose", async () => {
            const { host, b, after, texts } = mountFenced();
            selectComposed(host, [b, 5], [after, 5], " b = 2;", browser);
            await screen.findByRole("button", { name: "Quote reply" });
            expect(texts.at(-1)).toBe("b = 2;\n\nAfter");
          });

          it("takes one across the shadow root, its lines with it", async () => {
            const { host, prose, after, texts, seen } = mountFenced();
            selectComposed(
              host,
              [prose, 3],
              [after, 5],
              "ore the code.\n\nAfter",
              browser,
            );
            await screen.findByRole("button", { name: "Quote reply" });
            expect(texts.at(-1)).toBe(
              "ore the code.\n\nconst a = 1;\nconst b = 2;\n\nAfter",
            );
            expect(seen.at(-1)?.endContainer).toBe(after);
          });
        },
      );

      it("reads an empty line of code as one, and stops at an end in what cannot be picked", async () => {
        const { host, prose, after, texts } = mountFenced();
        const shadow = host.shadowRoot as ShadowRoot;
        shadow.innerHTML =
          '<div style="white-space: pre">const a = 1;  \n</div><div style="white-space: pre">\n</div><div style="white-space: pre">const b = 2;</div><div data-gutter style="user-select: none">3</div>';
        selectComposed(host, [prose, 3], [after, 5]);
        await screen.findByRole("button", { name: "Quote reply" });
        expect(texts.at(-1)).toBe(
          "ore the code.\n\nconst a = 1;\n\nconst b = 2;\n\nAfter",
        );
        const gutter = shadow.querySelector("[data-gutter]")
          ?.firstChild as Text;
        selectComposed(host, [prose, 3], [gutter, 1]);
        await waitFor(() =>
          expect(texts.at(-1)).toBe(
            "ore the code.\n\nconst a = 1;\n\nconst b = 2;",
          ),
        );
      });

      it("takes the whole of a selection whose own range is short of its end, as Firefox has one dragged up", async () => {
        const { host, prose, after, texts } = mountFenced();
        const short = document.createRange();
        short.setStart(prose, 3);
        short.setEnd(prose, 8);
        selectComposed(host, [prose, 3], [after, 5], "ore t");
        const selection = window.getSelection() as Selection;
        Object.assign(selection, { getRangeAt: () => short });
        await screen.findByRole("button", { name: "Quote reply" });
        expect(texts.at(-1)).toMatch(/After$/);
      });

      it("stays away when the selection runs out of the shadow root into another region", async () => {
        stage({ top: 0, bottom: 0 }, { top: 0, bottom: 400, right: 700 });
        const { host, a } = mountFenced();
        selectComposed(host, [a, 0], [textOf("second", "p"), 4]);
        await settle();
        expect(action()).toBeNull();
      });

      it("measures the selection again on a scroll, without reading it again", async () => {
        stage({ top: 0, bottom: 0 }, { top: 0, bottom: 400, right: 700 });
        const { host, a, b } = mountFenced();
        const read = selectComposed(host, [a, 0], [b, 5]);
        const box = await floating();
        expect(box.style.top).toBe(`${140 + GAP}px`);
        const reads = read.mock.calls.length;
        const rects = vi.mocked(Range.prototype.getClientRects);
        const before = rects.getMockImplementation();
        rects.mockImplementation(function (this: Range) {
          return [...(before?.call(this) ?? [])].map((rect) =>
            DOMRect.fromRect({ ...rect.toJSON(), y: rect.y - 50 }),
          ) as unknown as DOMRectList;
        });
        fireEvent.scroll(document);
        await waitFor(() => expect(box.style.top).toBe(`${90 + GAP}px`));
        expect(read.mock.calls.length).toBe(reads);
      });
    });
  });

  it("is a bar at the window's foot for touch", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: query !== POINTER_FINE,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    mount();
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    const button = await screen.findByRole("button", { name: "Quote reply" });
    expectAtFoot(button.parentElement as Element, button);
  });

  it.each([
    ["a mouse", true],
    ["touch", false],
  ])("draws nothing for %s when its children draw nothing", async (_, fine) => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: (query === POINTER_FINE) === fine,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    const offered = vi.fn();
    render(
      <SelectionActionProvider>
        <Entry id="first" body="Alpha beta gamma." />
        <SelectionAction<string>>
          {({ text }) => {
            offered(text);
            return text === "Alpha" ? null : (
              <button type="button">Quote reply</button>
            );
          }}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await waitFor(() => expect(offered).toHaveBeenCalledWith("Alpha"));
    expect(document.querySelector("[data-slot=selection-action]")).toBeNull();
    select(alpha, 6, alpha, 10);
    expect(
      await screen.findByRole("button", { name: "Quote reply" }),
    ).toBeTruthy();
  });

  it("acts on nothing outside a provider", async () => {
    render(
      <>
        <Entry id="first" body="Alpha beta gamma." />
        <SelectionAction>
          {() => <button type="button">Quote reply</button>}
        </SelectionAction>
      </>,
    );
    const alpha = textOf("first", "p");
    select(alpha, 0, alpha, 5);
    await settle();
    expect(action()).toBeNull();
  });

  it("tells where the selection starts and ends, and that neither end was moved", async () => {
    const seen = vi.fn();
    render(
      <SelectionActionProvider>
        <Entry id="first" body="Alpha beta gamma." />
        <SelectionAction<string>>
          {(selection) => {
            seen(selection);
            return <button type="button">Quote reply</button>;
          }}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const alpha = textOf("first", "p");
    select(alpha, 6, alpha, 10);
    await screen.findByRole("button", { name: "Quote reply" });
    expect(seen).toHaveBeenLastCalledWith(
      expect.objectContaining({
        text: "beta",
        start: { node: alpha, offset: 6 },
        end: { node: alpha, offset: 10 },
        clamped: { start: false, end: false },
      }),
    );
  });

  describe("with a region that clamps a selection run past its edge", () => {
    /** A file between a title and a footer, the file the region. */
    function File({ overflow }: { overflow?: SelectionOverflow }) {
      const region = useSelectionRegion("file", { overflow });
      return (
        <main>
          <h1 data-testid="title">retry.md</h1>
          <div ref={region} data-testid="file">
            <p>Alpha beta.</p>
            <p>{"Gamma   delta."}</p>
            {/* happy-dom's own sheet leaves a pre's spaces to collapse. */}
            <pre style={{ whiteSpace: "pre" }}>{"  code\n  more"}</pre>
          </div>
          <footer data-testid="after">Footer text.</footer>
        </main>
      );
    }

    function mountFile({
      overflow = "clamp",
      next = false,
    }: {
      overflow?: SelectionOverflow;
      next?: boolean;
    } = {}) {
      const seen = vi.fn();
      render(
        <SelectionActionProvider>
          <File overflow={overflow} />
          {next && <Entry id="next" body="Zeta eta." />}
          <SelectionAction<string>>
            {(selection) => {
              seen(selection);
              return <button type="button">Comment</button>;
            }}
          </SelectionAction>
        </SelectionActionProvider>,
      );
      const file = screen.getByTestId("file");
      const [alpha, gamma] = [...file.querySelectorAll("p")].map(
        (p) => p.firstChild as Text,
      );
      if (!alpha || !gamma) throw new Error("no paragraphs");
      return {
        seen,
        file,
        alpha,
        gamma,
        title: screen.getByTestId("title").firstChild as Text,
        after: screen.getByTestId("after").firstChild as Text,
      };
    }

    const comment = () => screen.queryByRole("button", { name: "Comment" });
    const shown = async (seen: ReturnType<typeof vi.fn>) => {
      await screen.findByRole("button", { name: "Comment" });
      return seen.mock.lastCall?.[0];
    };

    it("offers nothing for a selection run past a region that does not clamp", async () => {
      const { gamma, after } = mountFile({ overflow: "none" });
      select(gamma, 2, after, 3);
      await settle();
      expect(comment()).toBeNull();
    });

    it("hands over no empty line at either end of what is read off the page (UI-802)", async () => {
      const { seen, file, after } = mountFile();
      const br = '<br style="display: inline">';
      file.innerHTML = `<div>${br}${br}</div><pre style="white-space: pre">  code\n\n  more\n\n</pre>`;
      select(file.firstChild as Node, 0, after, 3);
      expect((await shown(seen)).text).toBe("  code\n\n  more");
    });

    // Its text is read off the page there, not the browser's own.
    it("reads what can be selected in what cannot, on its line or on one of its own (UI-799)", async () => {
      const { seen, file, alpha, after } = mountFile();
      const no = "display: inline; user-select: none";
      const row = "display: block; user-select: none";
      const name =
        '<span style="display: inline; user-select: all">@bot-one</span>';
      const [first] = file.querySelectorAll("p");
      for (const [html, text] of [
        [`Alpha <a style="${no}">B${name}</a> beta`, "Alpha @bot-one beta"],
        [`Alpha <a style="${no}">@bot-one</a> beta`, "Alpha beta"],
        [
          `Alpha<div style="${row}">by ${name}<br></div>beta`,
          "Alpha\n@bot-one\nbeta",
        ],
        [`Alpha<div style="${row}">by<br></div>beta`, "Alphabeta"],
      ] as const) {
        (first as Element).innerHTML = html;
        select(first?.firstChild ?? alpha, 0, after, 3);
        expect((await shown(seen)).text.split("\n\n")[0]).toBe(text);
        window.getSelection()?.removeAllRanges();
        await waitFor(() => expect(comment()).toBeNull());
      }
    });

    it("reads a region that stands in what cannot be selected by that", async () => {
      const { seen, file, after } = mountFile();
      (file.parentElement as Element).setAttribute(
        "style",
        "user-select: none",
      );
      file.innerHTML =
        '<p>by <span style="display: inline; user-select: all">@bot-one</span></p>';
      select(file.firstChild?.firstChild as Text, 0, after, 3);
      expect((await shown(seen)).text).toBe("@bot-one");
    });

    it("moves the end of a selection run past the region's end to that end", async () => {
      const { seen, file, gamma, after } = mountFile();
      select(gamma, 2, after, 3);
      const selection = await shown(seen);
      expect(selection.clamped).toEqual({ start: false, end: true });
      expect(selection.start).toEqual({ node: gamma, offset: 2 });
      expect(selection.end).toEqual({
        node: file,
        offset: file.childNodes.length,
      });
      expect(selection.range.endContainer).toBe(file);
      // The region's words alone, not the footer's.
      expect(selection.text).toBe("mma delta.\n\n  code\n  more");
    });

    describe.each([
      { realm: false, where: "" },
      { realm: true, where: ", of its own realm" },
    ])("in another window$where (UI-471)", ({ realm }) => {
      afterEach(closeWindows);
      if (realm) ownRealm();

      it("moves the end of a selection run past the region's end there to that end", async () => {
        const other = openWindow();
        const seen = vi.fn();
        renderThere(
          other,
          <SelectionActionProvider>
            <File overflow="clamp" />
            <SelectionAction<string>>
              {(selection) => {
                seen(selection);
                return <button type="button">Comment</button>;
              }}
            </SelectionAction>
          </SelectionActionProvider>,
        );
        const file = other.querySelector('[data-testid="file"]') as Element;
        const gamma = file.querySelectorAll("p")[1]?.firstChild as Text;
        const after = other.querySelector('[data-testid="after"]')
          ?.firstChild as Text;
        const range = other.createRange();
        range.setStart(gamma, 2);
        range.setEnd(after, 3);
        const chosen = other.getSelection() as Selection;
        chosen.removeAllRanges();
        chosen.addRange(range);
        await waitFor(() => expect(seen).toHaveBeenCalled());
        const selection = seen.mock.lastCall?.[0];
        expect(selection.clamped).toEqual({ start: false, end: true });
        expect(selection.end).toEqual({
          node: file,
          offset: file.childNodes.length,
        });
        expect(selection.text).toBe("mma delta.\n\n  code\n  more");
      });
    });

    it("moves the start of a selection run in from before the region to its start", async () => {
      const { seen, file, title, alpha } = mountFile();
      select(title, 2, alpha, 5);
      const selection = await shown(seen);
      expect(selection.clamped).toEqual({ start: true, end: false });
      expect(selection.start).toEqual({ node: file, offset: 0 });
      expect(selection.end).toEqual({ node: alpha, offset: 5 });
      expect(selection.text).toBe("Alpha");
    });

    it("takes a select-all around the region as the whole region", async () => {
      const { seen, title, after } = mountFile();
      select(title, 0, after, after.length);
      const selection = await shown(seen);
      expect(selection.clamped).toEqual({ start: true, end: true });
      expect(selection.text).toBe(
        "Alpha beta.\n\nGamma delta.\n\n  code\n  more",
      );
    });

    it("offers nothing for a selection that lies outside the region on one side", async () => {
      const { title } = mountFile();
      select(title, 0, title, 5);
      await settle();
      expect(comment()).toBeNull();
    });

    it("offers nothing for a selection that runs on into another region", async () => {
      const { gamma } = mountFile({ next: true });
      select(gamma, 2, textOf("next", "p"), 4);
      await settle();
      expect(comment()).toBeNull();
    });

    it("offers nothing for a select-all around another region too", async () => {
      const { title } = mountFile({ next: true });
      const last = textOf("next", "p");
      select(title, 0, last, (last as Text).length);
      await settle();
      expect(comment()).toBeNull();
    });
  });
});

describe.each([
  { realm: false, where: "" },
  { realm: true, where: ", of its own realm" },
])("SelectionAction in another window$where (UI-471)", ({ realm }) => {
  afterEach(closeWindows);
  if (realm) ownRealm();

  function mountThere(other: Document) {
    const onQuote = vi.fn();
    renderThere(
      other,
      <SelectionActionProvider>
        <Entry id="first" body="Alpha beta gamma." />
        <Entry id="second" body="Zeta eta." />
        <SelectionAction<string>>
          {({ text, value, dismiss }) => (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onQuote(value, text);
                dismiss();
              }}
            >
              Quote reply
            </Button>
          )}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    return onQuote;
  }

  const textThere = (other: Document, id: string) =>
    other.querySelector(`[data-testid="${id}"] p`)?.firstChild as Node;

  function selectThere(
    other: Document,
    start: Node,
    from: number,
    end: Node,
    to: number,
  ) {
    const range = other.createRange();
    range.setStart(start, from);
    range.setEnd(end, to);
    const selection = other.getSelection() as Selection;
    selection.removeAllRanges();
    selection.addRange(range);
  }

  const actionThere = (other: Document) =>
    [...other.querySelectorAll("button")].find(
      (el) => el.textContent === "Quote reply",
    ) ?? null;

  const shownThere = (other: Document) =>
    waitFor(() => {
      const found = actionThere(other);
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });

  it("acts on text selected there, with that region's value", async () => {
    const other = openWindow();
    const onQuote = mountThere(other);
    const alpha = textThere(other, "first");
    selectThere(other, alpha, 0, alpha, 5);
    fireEvent.click(await shownThere(other));
    expect(onQuote).toHaveBeenCalledWith("first", "Alpha");
    expect(other.getSelection()?.rangeCount).toBe(0);
    expect(document.activeElement).toBe(opener);
  });

  it("stays away when the selection there runs into the next region", async () => {
    const other = openWindow();
    mountThere(other);
    selectThere(
      other,
      textThere(other, "first"),
      0,
      textThere(other, "second"),
      4,
    );
    await settle();
    expect(actionThere(other)).toBeNull();
  });

  it("goes once the selection there does", async () => {
    const other = openWindow();
    mountThere(other);
    const alpha = textThere(other, "first");
    selectThere(other, alpha, 0, alpha, 5);
    await shownThere(other);
    other.getSelection()?.removeAllRanges();
    await waitFor(() => expect(actionThere(other)).toBeNull());
  });

  it("survives its own press there collapsing the selection", async () => {
    const other = openWindow();
    const onQuote = mountThere(other);
    const zeta = textThere(other, "second");
    selectThere(other, zeta, 0, zeta, 4);
    const button = await shownThere(other);
    fireEvent.pointerDown(button);
    other.getSelection()?.removeAllRanges();
    fireEvent.pointerUp(button);
    await settle();
    fireEvent.click(button);
    expect(onQuote).toHaveBeenCalledWith("second", "Zeta");
  });

  it("waits for a drag there to end before it shows", async () => {
    const other = openWindow();
    mountThere(other);
    const first = other.querySelector('[data-testid="first"]') as HTMLElement;
    fireEvent.pointerDown(first);
    const alpha = textThere(other, "first");
    selectThere(other, alpha, 0, alpha, 5);
    await settle();
    expect(actionThere(other)).toBeNull();
    fireEvent.pointerUp(first);
    await shownThere(other);
  });

  describe("in a window 328 × 365 there, this one 800 × 600", () => {
    afterEach(() => {
      vi.restoreAllMocks();
      for (const key of ["clientWidth", "clientHeight"] as const)
        Reflect.deleteProperty(document.documentElement, key);
    });

    /** That window's size, a selection and its region, the action 120 × 28. */
    function stage(
      other: Document,
      selection: { top: number; bottom: number },
      region: { top: number; bottom: number; right: number },
    ) {
      const sizes = [
        [document.documentElement, 800, 600],
        [other.documentElement, 328, 365],
      ] as const;
      for (const [root, width, height] of sizes) {
        Object.defineProperty(root, "clientWidth", {
          configurable: true,
          value: width,
        });
        Object.defineProperty(root, "clientHeight", {
          configurable: true,
          value: height,
        });
      }
      Object.defineProperty(other.defaultView, "innerHeight", { value: 365 });
      const lines = DOMRect.fromRect({
        x: 0,
        y: selection.top,
        width: 40,
        height: selection.bottom - selection.top,
      });
      // happy-dom gives each window a Range class of its own.
      const there = (other.defaultView as unknown as typeof window).Range;
      for (const ranges of [Range, there]) {
        vi.spyOn(ranges.prototype, "getBoundingClientRect").mockReturnValue(
          lines,
        );
        vi.spyOn(ranges.prototype, "getClientRects").mockReturnValue([
          lines,
        ] as unknown as DOMRectList);
      }
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
        function (this: Element) {
          if (this.getAttribute("data-slot") === "selection-action")
            return DOMRect.fromRect({ x: 0, y: 0, width: 120, height: 28 });
          return DOMRect.fromRect({
            x: 0,
            y: region.top,
            width: region.right,
            height: region.bottom - region.top,
          });
        },
      );
    }

    async function placed(other: Document) {
      const alpha = textThere(other, "first");
      selectThere(other, alpha, 0, alpha, 5);
      return waitFor(() => {
        const box = other.querySelector<HTMLElement>(
          "[data-slot=selection-action]",
        );
        if (!box?.style.top) throw new Error("not placed");
        return box;
      });
    }

    it("floats over the selection's first line where that window ends below it, inside its edge", async () => {
      const other = openWindow();
      stage(
        other,
        { top: 300, bottom: 330 },
        { top: 0, bottom: 340, right: 600 },
      );
      mountThere(other);
      const box = await placed(other);
      // Under the last line, 336 to 364, would run past 365 less 8.
      expect(box.style.top).toBe(`${300 - GAP - 28}px`);
      expect(box.style.left).toBe("8px");
    });

    it("keeps off the bars that window's scroll-padding marks", async () => {
      const other = openWindow();
      other.documentElement.style.scrollPaddingTop = "60px";
      stage(
        other,
        { top: 20, bottom: 40 },
        { top: 0, bottom: 340, right: 300 },
      );
      mountThere(other);
      const box = await placed(other);
      expect(box.style.visibility).toBe("hidden");
    });

    it("is a bar at that window's foot for touch", async () => {
      const other = openWindow();
      stage(
        other,
        { top: 100, bottom: 120 },
        { top: 0, bottom: 340, right: 300 },
      );
      Object.assign(other.defaultView as object, {
        matchMedia: (query: string) => ({
          matches: query !== POINTER_FINE,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      });
      mountThere(other);
      const alpha = textThere(other, "first");
      selectThere(other, alpha, 0, alpha, 5);
      const action = await shownThere(other);
      expectAtFoot(action.parentElement as Element, action);
    });
  });
});
