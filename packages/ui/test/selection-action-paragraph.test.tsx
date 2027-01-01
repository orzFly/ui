import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  isDrawnAfter,
  seenIn,
} from "../src/components/selection-action/seen.ts";
import {
  SelectionAction,
  SelectionActionProvider,
  type TextSelection,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";
import { answerAs, ENGINES } from "./select-rules.ts";

// Three clicks on a paragraph pick that paragraph alone (UI-783, UI-797), and all of it (UI-786). WebKit ends
// such a selection at the next paragraph outside a shadow root, so that of one before a code block has the whole
// block in it, passes words in a `display: contents` the same way, and it and Chrome pick an icon that comes
// next, and end one at a box in the paragraph that breaks no line.
// Every selection here is as a real mouse left it in WebKit (Playwright's 26.0 and WebKitGTK 2.54),
// Chrome and Firefox.

type Point = [node: Node, offset: number];

/** What is taken off the page takes the selection of it along. */
const isOnPage = (end: Point | null): end is Point =>
  end?.[0].isConnected === true;

/** An end as the selection itself tells it: in Chrome and WebKit the place of the host, for all that is in a shadow root. */
function told(end: Point | null): [Node | null, number] {
  if (!isOnPage(end)) return [null, 0];
  const root = end[0].getRootNode();
  if (root === document) return end;
  const { host } = root as ShadowRoot;
  const holder = host.parentNode as Node;
  return [holder, [...holder.childNodes].indexOf(host)];
}

/** The window's selection, set from outside as a browser sets it, its ends told as `getComposedRanges` does. */
class FakeSelection {
  anchor: Point | null = null;
  focus: Point | null = null;
  /** As Chrome and WebKit on Linux tell it; three clicks have "none" in WebKit on a Mac, and in Firefox. */
  direction = "forward";
  setBaseAndExtent = vi.fn(
    (anchor: Node, from: number, focus: Node, to: number) => {
      this.anchor = [anchor, from];
      this.focus = [focus, to];
      document.dispatchEvent(new Event("selectionchange"));
    },
  );
  addRange = vi.fn((range: Range) => {
    this.anchor = [range.startContainer, range.startOffset];
    this.focus = [range.endContainer, range.endOffset];
    document.dispatchEvent(new Event("selectionchange"));
  });
  removeAllRanges() {
    this.anchor = null;
    this.focus = null;
    document.dispatchEvent(new Event("selectionchange"));
  }
  get anchorNode() {
    return told(this.anchor)[0];
  }
  get anchorOffset() {
    return told(this.anchor)[1];
  }
  get focusNode() {
    return told(this.focus)[0];
  }
  get focusOffset() {
    return told(this.focus)[1];
  }
  /** The ends in the page's order. */
  ends(): [Point, Point] | null {
    const { anchor, focus } = this;
    if (!isOnPage(anchor) || !isOnPage(focus)) return null;
    const isInOne = anchor[0].getRootNode() === focus[0].getRootNode();
    const outer = ([node, offset]: Point): Point => {
      const root = node.getRootNode();
      return isInOne || root === document
        ? [node, offset]
        : [(root as ShadowRoot).host, 0];
    };
    const range = document.createRange();
    range.setStart(...outer(anchor));
    range.collapse(true);
    return range.comparePoint(...outer(focus)) < 0
      ? [focus, anchor]
      : [anchor, focus];
  }
  get rangeCount() {
    return this.live() === null ? 0 : 1;
  }
  live(): Range | null {
    const ends = this.ends();
    if (ends?.some(([node]) => node.getRootNode() !== document) !== false)
      return null;
    const range = document.createRange();
    range.setStart(...ends[0]);
    range.setEnd(...ends[1]);
    return range;
  }
  getRangeAt() {
    return this.live() as Range;
  }
  /** Of lines in one shadow root, as Chrome has it: those alone, and nothing that a slot between them takes in. */
  toString() {
    const ends = this.ends();
    if (ends === null || ends[0][0].getRootNode() !== ends[1][0].getRootNode())
      return "";
    const range = document.createRange();
    range.setStart(...ends[0]);
    range.setEnd(...ends[1]);
    return range.toString();
  }
  getComposedRanges({ shadowRoots = [] }: GetComposedRangesOptions = {}) {
    const ends = this.ends();
    if (ends === null) return [];
    const [start, end] = ends.map(([node, offset], i): Point => {
      const root = node.getRootNode() as ShadowRoot;
      if (root === (document as Node) || shadowRoots.includes(root))
        return [node, offset];
      const { host } = root;
      const at = [...(host.parentNode as Node).childNodes].indexOf(host);
      return [host.parentNode as Node, at + i];
    }) as [Point, Point];
    return [
      {
        startContainer: start[0],
        startOffset: start[1],
        endContainer: end[0],
        endOffset: end[1],
        collapsed: start[0] === end[0] && start[1] === end[1],
      },
    ];
  }
}

let selection: FakeSelection;
/** How far down the window each element with an id begins, a line high, and all that is in it; the rest are at its top. */
const TOPS: Record<string, number> = {
  zero: 20,
  before: 60,
  badge: 80,
  code: 100,
  more: 200,
  after: 300,
  last: 340,
};

beforeEach(() => {
  selection = new FakeSelection();
  vi.spyOn(window, "getSelection").mockReturnValue(
    selection as unknown as Selection,
  );
  const box = (at: Element | null, width: number) => {
    const id = at?.closest("[id]")?.id ?? "";
    // The region goes down to the foot of `before`, which is the last in it where something stands after it.
    const height = id === "region" ? 80 : 20;
    return DOMRect.fromRect({ x: 0, y: TOPS[id] ?? 0, width, height });
  };
  const hasBox = (el: Element) => getComputedStyle(el).display !== "contents";
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
    this: Range,
  ) {
    const at = this.startContainer;
    return (this.toString().trim() === ""
      ? []
      : [
          box(at.nodeType === 1 ? (at as Element) : at.parentElement, 10),
        ]) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, "getClientRects").mockImplementation(function (
    this: Element,
  ) {
    return (hasBox(this) ? [box(this, 10)] : []) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return hasBox(this) ? box(this, 400) : DOMRect.fromRect();
    },
  );
  // A browser says so of an element with no box itself, though the words in it are drawn.
  Element.prototype.checkVisibility = function () {
    return hasBox(this);
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, "checkVisibility");
});

const texts: string[] = [];
const ranges: Range[] = [];

function Region({ children }: { children: ReactNode }) {
  return (
    <div id="region" ref={useSelectionRegion("one")}>
      {children}
    </div>
  );
}

const Code = ({ id }: { id: string }) => (
  <div id={id}>
    <div className="host" />
    <button type="button" style={{ userSelect: "none" }}>
      <span>Copy</span>
    </button>
  </div>
);

/** `body` in a region, two lines of code in the shadow root of each `.host`. */
function show(body: ReactNode, outside?: ReactNode) {
  texts.length = 0;
  render(
    <SelectionActionProvider>
      <Region>{body}</Region>
      {outside}
      <SelectionAction>
        {({ text, range }) => {
          texts.push(text);
          ranges.push(range);
          return <button type="button">Quote reply</button>;
        }}
      </SelectionAction>
    </SelectionActionProvider>,
  );
  for (const host of document.querySelectorAll(".host")) {
    host.attachShadow({ mode: "open" }).innerHTML =
      "<div>let a = 1;</div><div>let b = 2;</div>";
  }
  for (const badge of document.querySelectorAll(".badge")) {
    badge.attachShadow({ mode: "open" }).innerHTML =
      '<span style="display: inline">badge</span>';
  }
}

const PROSE = (
  <>
    <p id="zero">Zero stands first.</p>
    <p id="before">Before the code.</p>
    <Code id="code" />
    <p id="after">After the code.</p>
    <p id="last">Last of them all.</p>
  </>
);

const el = (id: string) => document.getElementById(id) as HTMLElement;
const words = (id: string) => el(id).firstChild as Text;
const end = (id: string): Point => [words(id), words(id).length];
/** A line of the code in `id`, by its text. */
const line = (id: string, n: number) =>
  el(id).querySelector(".host")?.shadowRoot?.children[n]?.firstChild as Text;
/** Where WebKit has a paragraph before that code end: at what comes next outside the shadow root. */
const pastCode = (id: string): Point => [
  el(id).querySelector("span") as HTMLElement,
  0,
];

/**
 * Until the selection has been read, and what is set for it. A read waits for the next frame, which
 * is called back before one asked for later, however busy the machine.
 */
const settle = () =>
  act(async () => {
    for (let i = 0; i < 3; i++)
      await new Promise((resolve) => requestAnimationFrame(resolve));
  });

const mouse = (y: number, detail = 1, shiftKey = false) => ({
  button: 0,
  clientY: y,
  detail,
  shiftKey,
});

/** Presses at `from`, has the browser select from `anchor` to `focus`, and lets go at `to`. */
async function press(
  from: Element,
  y: number,
  [anchor, focus]: [Point, Point] | [],
  {
    detail = 1,
    to = from,
    toY = y,
    shiftKey = false,
    isRead = true,
  }: {
    detail?: number;
    to?: Element;
    toY?: number;
    shiftKey?: boolean;
    /** Not where the next press comes before the frame this one is read in, on a busy machine. */
    isRead?: boolean;
  } = {},
) {
  fireEvent.pointerDown(from, mouse(y, 0, shiftKey));
  fireEvent.mouseDown(from, mouse(y, detail, shiftKey));
  if (anchor && focus) {
    selection.anchor = anchor;
    selection.focus = focus;
    document.dispatchEvent(new Event("selectionchange"));
  }
  fireEvent.pointerUp(to, mouse(toY, 0, shiftKey));
  fireEvent.mouseUp(to, mouse(toY, detail, shiftKey));
  fireEvent.click(to, mouse(toY, detail, shiftKey));
  if (isRead) await settle();
}

/** Three clicks on `id`'s words, the browser ending what it selects at `focus`, and what is let go of where. */
async function triple(
  id: string,
  focus: Point,
  more: { to?: Element; toY?: number; anchor?: Point } = {},
) {
  const y = (TOPS[id] as number) + 10;
  await press(el(id), y, [
    [words(id), 0],
    [words(id), 0],
  ]);
  await press(
    el(id),
    y,
    [
      [words(id), 0],
      [words(id), 6],
    ],
    { detail: 2 },
  );
  await press(el(id), y, [more.anchor ?? [words(id), 0], focus], {
    detail: 3,
    ...more,
  });
}

const action = () => screen.queryByRole("button", { name: "Quote reply" });

describe("Three clicks on a paragraph before a code block", () => {
  it.each([
    ["the block's own button", () => pastCode("code")],
    ["the paragraph after it", (): Point => [el("after"), 0]],
  ])(
    "pick that paragraph alone where WebKit ends them at %s",
    async (_, at) => {
      show(PROSE);
      await triple("before", at());
      expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
      expect(texts.at(-1)).toBe("Before the code.");
      expect(action()).toBeTruthy();
    },
  );

  it("do so at a fourth click too", async () => {
    show(PROSE);
    await triple("before", pastCode("code"));
    await press(el("before"), 70, [[words("before"), 0], pastCode("code")], {
      detail: 4,
    });
    expect(selection.ends()?.[1]).toEqual(end("before"));
    expect(texts.at(-1)).toBe("Before the code.");
  });

  it("do so beside the paragraph's words, where they land on what holds them all", async () => {
    show(PROSE);
    await press(el("region"), 70, [[words("before"), 0], pastCode("code")], {
      detail: 3,
    });
    expect(selection.ends()?.[1]).toEqual(end("before"));
  });

  it("do so before two blocks in a row, and stop at an icon in a block's title", async () => {
    show(
      <>
        <p id="before">Before the code.</p>
        <Code id="code" />
        <Code id="more" />
        <p id="after">After the code.</p>
      </>,
    );
    await triple("before", [el("after"), 0]);
    expect(selection.ends()?.[1]).toEqual(end("before"));
    const root = el("code").querySelector(".host")?.shadowRoot as ShadowRoot;
    root.innerHTML = "<div><svg></svg><span>a.patch</span></div>";
    await triple("before", [root.querySelector("span") as HTMLElement, 0]);
    expect(selection.ends()?.[1]).toEqual(end("before"));
  });

  it("do so where the block stands after the region, which has no part in it", async () => {
    show(<p id="before">Before the code.</p>, <Code id="code" />);
    await triple("before", pastCode("code"));
    expect(texts.at(-1)).toBe("Before the code.");
    expect(action()).toBeTruthy();
  });

  it("leave a selection outside every region as it is", async () => {
    show(
      <p id="last">Last of them all.</p>,
      <>
        <p id="before">Before the code.</p>
        <Code id="code" />
      </>,
    );
    await triple("before", pastCode("code"));
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it("keep what stands in the paragraph's own line in a shadow root", async () => {
    show(
      <>
        <p id="before">
          Before the{" "}
          <span id="badge" className="badge" style={{ display: "inline" }} />
        </p>
        <p id="after">After it.</p>
      </>,
    );
    // On the line above the badge's.
    await triple("before", [el("after"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    expect(texts.at(-1)).toBe("Before the badge");
  });

  it("end in that shadow root where a code block follows it", async () => {
    show(
      <>
        <p id="before">
          Before the{" "}
          <span id="badge" className="badge" style={{ display: "inline" }} />
        </p>
        <Code id="code" />
      </>,
    );
    await triple("before", pastCode("code"));
    const badge = document
      .querySelector(".badge")
      ?.shadowRoot?.querySelector("span")?.firstChild as Text;
    expect(selection.ends()?.[1]).toEqual([badge, 5]);
    expect(texts.at(-1)).toBe("Before the badge");
  });

  it("find nothing left to do once the app has done as much itself", async () => {
    show(PROSE);
    const own = vi.fn((event: MouseEvent) => {
      if (event.detail !== 3) return;
      selection.focus = end("before");
      document.dispatchEvent(new Event("selectionchange"));
    });
    document.addEventListener("click", own);
    await triple("before", pastCode("code"));
    document.removeEventListener("click", own);
    expect(own).toHaveBeenCalled();
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    expect(texts.at(-1)).toBe("Before the code.");
  });
});

describe("A selection that has a code block in it stays as it is", () => {
  const untouched = () =>
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();

  it("where the third click is held and dragged past the block", async () => {
    show(PROSE);
    await triple("before", [el("last"), 0], { to: el("after"), toY: 310 });
    untouched();
    expect(texts.at(-1)).toBe(
      "Before the code.\n\nlet a = 1;\nlet b = 2;\n\nAfter the code.",
    );
  });

  it("where it is dragged into the block, or up over it", async () => {
    show(PROSE);
    const host = el("code").querySelector(".host") as Element;
    await triple("before", [line("code", 0), 10], { to: host, toY: 110 });
    untouched();
    expect(texts.at(-1)).toBe("Before the code.\n\nlet a = 1;");
    await triple("after", [words("before"), 0], {
      anchor: [el("last"), 0],
      to: el("before"),
      toY: 70,
    });
    untouched();
  });

  it("where it is let go of beside the block, on what holds them all", async () => {
    show(PROSE);
    await triple("before", pastCode("code"), { to: el("region"), toY: 110 });
    untouched();
  });

  it("where it is let go of lower down, on what is written before the words", async () => {
    show(PROSE, null);
    const aside = document.createElement("aside");
    document.body.prepend(aside);
    await triple("before", [el("last"), 0], { to: aside, toY: 310 });
    aside.remove();
    untouched();
  });

  it("where Chrome takes the gap above the block for its first line", async () => {
    show(PROSE);
    await triple("before", [line("code", 1), 0], { to: el("region"), toY: 95 });
    untouched();
    expect(texts.at(-1)).toBe("Before the code.\n\nlet a = 1;");
  });

  it("where a plain drag ends just where three clicks would", async () => {
    show(PROSE);
    await press(
      el("before"),
      70,
      [
        [words("before"), 0],
        [el("after"), 0],
      ],
      {
        to: el("after"),
        toY: 310,
      },
    );
    untouched();
  });

  it("where one click on something else selects it all", async () => {
    show(PROSE);
    await press(el("zero"), 30, [
      [words("before"), 0],
      [el("last"), 0],
    ]);
    untouched();
  });

  it("where it is let go of on the block's title, which is not picked", async () => {
    show(
      <>
        <p id="before">Before the code.</p>
        <div id="code">
          <div id="title" style={{ userSelect: "none" }}>
            a.js
          </div>
          <div className="host" />
        </div>
        <p id="after">After the code.</p>
      </>,
    );
    await triple("before", [el("after"), 0], { to: el("title"), toY: 105 });
    untouched();
  });

  it("where the keyboard takes it on from three clicks", async () => {
    show(PROSE);
    await triple("before", pastCode("code"));
    selection.setBaseAndExtent.mockClear();
    selection.focus = pastCode("code");
    document.dispatchEvent(new Event("selectionchange"));
    await settle();
    untouched();
    expect(texts.at(-1)).toBe("Before the code.\n\nlet a = 1;\nlet b = 2;");
  });

  it("where the keyboard selects it all after three clicks that selected nothing", async () => {
    show(PROSE);
    await triple("before", [words("before"), 0]);
    selection.anchor = [words("zero"), 0];
    selection.focus = end("last");
    document.dispatchEvent(new Event("selectionchange"));
    await settle();
    untouched();
    expect(texts.at(-1)).toMatch(/^Zero.*let b = 2;.*all\.$/s);
  });

  it("where three clicks on something else select nothing", async () => {
    show(
      <>
        <p id="before">Before the code.</p>
        <button type="button" id="zero">
          Next
        </button>
        <Code id="code" />
        <p id="after">After the code.</p>
      </>,
    );
    await press(
      el("before"),
      70,
      [
        [words("before"), 0],
        [words("after"), 5],
      ],
      {
        to: el("after"),
        toY: 310,
      },
    );
    for (const detail of [1, 2, 3]) await press(el("zero"), 80, [], { detail });
    untouched();
  });

  it("where the browser ends three clicks at the block's start itself", async () => {
    show(PROSE);
    // Chrome, then Firefox, then either end of a list, a table or a picture.
    for (const at of [
      [line("code", 0).parentNode as Node, 0],
      [el("before"), 1],
      [el("code"), 0],
    ] as Point[]) {
      await triple("before", at);
      untouched();
      expect(texts.at(-1)).toBe("Before the code.");
    }
  });

  it("where three clicks are on a line of the code, or on the paragraph after it", async () => {
    show(PROSE);
    const host = el("code").querySelector(".host") as Element;
    const b = line("code", 1);
    await press(
      host,
      130,
      [
        [b, 0],
        [b, 10],
      ],
      { detail: 3 },
    );
    untouched();
    expect(texts.at(-1)).toBe("let b = 2;");
    await triple("after", [el("last"), 0]);
    untouched();
    expect(texts.at(-1)).toBe("After the code.");
  });
});

describe("Paragraphs dragged over after three clicks", () => {
  it("end with the one the clicks were on, dragged up, and go on from their start", async () => {
    show(PROSE);
    await triple("before", [words("zero"), 0], {
      anchor: pastCode("code"),
      to: el("zero"),
      toY: 30,
    });
    expect(selection.anchor).toEqual(end("before"));
    expect(selection.focus).toEqual([words("zero"), 0]);
  });

  it("end with the one the mouse was let go of on, dragged down", async () => {
    show(PROSE);
    await triple("zero", pastCode("code"), { to: el("before"), toY: 70 });
    expect(selection.anchor).toEqual([words("zero"), 0]);
    expect(selection.focus).toEqual(end("before"));
  });

  it("end with it in the gap over the block too, whose lines WebKit has no place for a mouse in", async () => {
    show(PROSE);
    await triple("zero", pastCode("code"), { to: el("region"), toY: 95 });
    expect(selection.focus).toEqual(end("before"));
  });

  it("end with it before two blocks in a row", async () => {
    show(
      <>
        <p id="zero">Zero stands first.</p>
        <p id="before">Before the code.</p>
        <Code id="code" />
        <Code id="more" />
        <p id="after">After the code.</p>
      </>,
    );
    await triple("zero", [el("after"), 0], { to: el("before"), toY: 70 });
    expect(selection.focus).toEqual(end("before"));
  });
});

describe("The arrow keys after three clicks", () => {
  it("take none of a shadow root's lines while the end is before them, on what holds it", async () => {
    show(PROSE);
    await triple("before", end("before"));
    selection.focus = [el("code").querySelector(".host") as Element, 0];
    document.dispatchEvent(new Event("selectionchange"));
    await settle();
    expect(texts.at(-1)).toBe("Before the code.");
  });

  it("move the end they point to, on a Mac, whose selection keeps no direction", async () => {
    show(PROSE);
    selection.direction = "none";
    await triple("before", pastCode("code"));
    expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
    expect(texts.at(-1)).toBe("Before the code.");
    // Set by its two ends, it would have one.
    expect(selection.addRange).toHaveBeenCalledTimes(1);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });
});

describe("A Shift click after three clicks", () => {
  const shift = (id: string, at: [Point, Point]) =>
    press(el(id), (TOPS[id] as number) + 10, at, { shiftKey: true });

  it("takes the whole of the paragraph clicked, as WebKit forgets to once a script has set the selection", async () => {
    show(PROSE);
    await triple("before", pastCode("code"));
    await shift("after", [
      [words("before"), 0],
      [words("after"), 5],
    ]);
    expect(selection.ends()).toEqual([[words("before"), 0], end("after")]);
    expect(texts.at(-1)).toBe(
      "Before the code.\n\nlet a = 1;\nlet b = 2;\n\nAfter the code.",
    );
    // Up from there: the paragraph the clicks were on stays in it.
    await shift("zero", [
      [words("before"), 0],
      [words("zero"), 5],
    ]);
    expect(selection.ends()).toEqual([[words("zero"), 0], end("before")]);
    expect(selection.focus).toEqual([words("zero"), 0]);
  });

  it("ends with the paragraph clicked, where the browser goes on by the paragraph itself", async () => {
    show(PROSE);
    await triple("zero", [el("before"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    await shift("before", [[words("zero"), 0], pastCode("code")]);
    expect(selection.ends()).toEqual([[words("zero"), 0], end("before")]);
  });

  it("goes by the letter once the keyboard has moved the end", async () => {
    show(PROSE);
    await triple("before", pastCode("code"));
    selection.focus = [words("before"), 10];
    document.dispatchEvent(new Event("selectionchange"));
    await shift("after", [
      [words("before"), 0],
      [words("after"), 5],
    ]);
    expect(selection.ends()?.[1]).toEqual([words("after"), 5]);
  });
});

/** What stands in a line and breaks none, by the styles its look gives it. */
const INLINE = {
  "a person's initials": (
    <span style={{ display: "inline-flex", userSelect: "none" }}>
      <span style={{ display: "block", position: "absolute" }}>AB</span>
    </span>
  ),
  "a link with a button of its own": (
    <span style={{ display: "inline", position: "relative" }}>
      <a href="#file" style={{ display: "inline-block" }}>
        notes.txt
      </a>
      <button
        type="button"
        style={{ display: "block", position: "absolute", userSelect: "none" }}
      >
        <svg />
      </button>
    </span>
  ),
  "what cannot be picked": (
    <span style={{ display: "inline", userSelect: "none" }}>set</span>
  ),
  "a button with an icon and a label": (
    <span style={{ display: "inline-flex", userSelect: "none" }}>
      <svg style={{ display: "block" }} />
      <span style={{ display: "block" }}>Press</span>
    </span>
  ),
  "a tag with an icon": (
    <span style={{ display: "inline-flex" }}>
      <svg style={{ display: "block" }} />
      Beta
    </span>
  ),
  "a mark placed over the end of a word": (
    <span style={{ display: "inline", position: "relative" }}>
      word
      <span style={{ display: "block", position: "absolute" }}>
        <svg style={{ display: "inline" }} />
      </span>
    </span>
  ),
};
const paragraphs = (el: ReactNode) => (
  <>
    <p id="zero">Zero stands first.</p>
    <p id="before">Before {el} after it.</p>
    <p id="after">After it all.</p>
  </>
);
/** The words between two ends, as they stand in the page. */
function rangeText(ends: [Point, Point] | null): string {
  const range = document.createRange();
  if (ends === null) return "";
  range.setStart(...ends[0]);
  range.setEnd(...ends[1]);
  return range.toString();
}
const own = (id: string) =>
  [...el(id).childNodes].filter((node) => node.nodeType === 3) as Text[];

describe("Three clicks on a paragraph with something in it that breaks no line (UI-786)", () => {
  const whole = () => {
    const [first, last] = own("before") as [Text, Text];
    return [
      [first, 0],
      [last, last.length],
    ];
  };

  describe.each(Object.entries(INLINE))("%s", (_, inline) => {
    it.each([
      [
        "before it, in Chrome",
        0,
        (texts: Text[]): Point => [texts[0] as Text, 7],
      ],
      [
        "before it, in WebKit",
        0,
        (texts: Text[]): Point => [texts[1] as Text, 0],
      ],
      ["after it", 1, (): Point => [el("after"), 0]],
    ])("are all of it, clicked %s", async (_, from, to) => {
      show(paragraphs(inline));
      const texts = own("before");
      await triple("before", to(texts), { anchor: [texts[from] as Text, 0] });
      expect(selection.ends()?.[0]).toEqual(whole()[0]);
      expect(rangeText(selection.ends())).toMatch(/^Before .* after it\.$/);
      expect(action()).toBeTruthy();
    });
  });

  it("are all of it where the browser stopped in the middle of a tag's word", async () => {
    show(paragraphs(INLINE["a tag with an icon"]));
    const [first] = own("before") as [Text];
    const tag = el("before").querySelector("span")?.lastChild as Text;
    await triple("before", [tag, 1], { anchor: [first, 0] });
    expect(selection.ends()).toEqual(whole());
  });

  it("are left as Firefox has them, which is all of it", async () => {
    show(paragraphs(INLINE["a person's initials"]));
    await triple("before", [el("before"), 3], { anchor: [el("before"), 0] });
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it("are all of it in a shadow root, whose words stand in it with no box of their own", async () => {
    show(
      <>
        <p id="zero">Zero stands first.</p>
        <div id="before" />
      </>,
    );
    const root = el("before").attachShadow({ mode: "open" });
    root.innerHTML =
      'One.<br>Before <span style="display: block; position: absolute"></span> after it.';
    const [, first, last] = [...root.childNodes].filter(
      (node) => node.nodeType === 3,
    ) as [Text, Text, Text];
    await press(
      el("before"),
      70,
      [
        [first, 0],
        [first, 7],
      ],
      { detail: 3 },
    );
    expect(selection.ends()).toEqual([
      [first, 0],
      [last, last.length],
    ]);
  });

  it("stop with the region, where its line goes on past it", async () => {
    function Title() {
      const region = useSelectionRegion("title");
      return (
        <p id="before">
          alice renamed{" "}
          <span id="zero" ref={region} style={{ display: "inline" }}>
            Before {INLINE["a person's initials"]} after it.
          </span>{" "}
          today
        </p>
      );
    }
    render(
      <SelectionActionProvider>
        <Title />
        <SelectionAction>
          {() => <button type="button">Quote reply</button>}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const [first, last] = own("zero") as [Text, Text];
    await triple("zero", [first, 7], { anchor: [first, 0] });
    expect(selection.ends()).toEqual([
      [first, 0],
      [last, last.length],
    ]);
  });

  it("dragged on, end and begin with whole paragraphs", async () => {
    show(paragraphs(INLINE["a person's initials"]));
    const [first, last] = own("before") as [Text, Text];
    await triple("before", [el("last") ?? el("after"), 1], {
      anchor: [last, 0],
      to: el("after"),
      toY: 310,
    });
    expect(selection.anchor).toEqual([first, 0]);
    await triple("before", [words("zero"), 0], {
      anchor: [first, 7],
      to: el("zero"),
      toY: 30,
    });
    // Up, so that it goes on from its start.
    expect(selection.anchor).toEqual([last, last.length]);
    expect(selection.focus).toEqual([words("zero"), 0]);
  });
});

/** A person in the text: a link that cannot be selected, to press, but for the name in it, to copy. */
const Who = ({
  name = "@bot-one",
  select = "all",
}: {
  name?: string;
  select?: "all" | "text" | "auto";
}) => (
  <a href="#who" style={{ display: "inline", userSelect: "none" }}>
    <span style={{ display: "inline" }}>B</span>
    <span className="name" style={{ display: "inline", userSelect: select }}>
      {name}
    </span>
  </a>
);

describe.each(ENGINES)(
  "Three clicks on a paragraph with a name that alone can be selected in a link (UI-799), in %s",
  (engine) => {
    beforeEach(() => answerAs(engine));
    const nameIn = (root: ParentNode, n = 0) =>
      root.querySelectorAll(".name")[n]?.firstChild as Text;
    const lines = (line: ReactNode) => (
      <>
        <p id="zero">Zero stands first.</p>
        <p id="before">{line}</p>
        <p id="after">After it all.</p>
      </>
    );
    /** The third click, by which Chrome takes the paragraph's own words alone, the `n`th of its texts. */
    async function third(n = 0) {
      const text = own("before")[n] as Text;
      const picked: [Point, Point] = [
        [text, 0],
        [text, text.length],
      ];
      await press(el("before"), 70, picked, { detail: 3 });
      return selection.ends();
    }
    const start = (): Point => [own("before")[0] as Text, 0];
    const no = (inner: ReactNode) => (
      <span style={{ display: "inline", userSelect: "none" }}>{inner}</span>
    );

    it("take it in at the end, and at the start", async () => {
      show(lines(<>Some words {<Who />}</>));
      expect(await third()).toEqual([start(), [nameIn(el("before")), 8]]);
      cleanup();
      show(lines(<>{<Who />} some words.</>));
      const [words] = own("before") as [Text];
      expect(await third()).toEqual([
        [nameIn(el("before")), 0],
        [words, words.length],
      ]);
    });

    it("take in both, and pass what else cannot be selected on the way", async () => {
      show(
        lines(
          <>
            {no("x")}
            <Who name="@bot-two" /> say words <Who />
            {no(<svg style={{ display: "inline" }} />)}
          </>,
        ),
      );
      expect(await third()).toEqual([
        [nameIn(el("before")), 0],
        [nameIn(el("before"), 1), 8],
      ]);
    });

    it("take in one that is `text`, and one some boxes further in", async () => {
      for (const line of [
        <Who key="" select="text" />,
        no(
          <>
            <b style={{ display: "inline" }}>by</b> <Who />
          </>,
        ),
      ]) {
        show(lines(<>Some words {line}</>));
        expect(await third()).toEqual([start(), [nameIn(el("before")), 8]]);
        cleanup();
      }
    });

    it("have none of a link that has no such name", async () => {
      show(lines(<>Some words {no("@bot-one")}</>));
      await third();
      expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    });

    // Chrome and the older Safari have it written there; the others leave it to what is round it, as the standard does.
    it("take in an `auto` one where the browser has it be selected", async () => {
      show(lines(<>Some words {<Who select="auto" />}</>));
      await third();
      const [node] = selection.ends()?.[1] ?? [];
      const isIn = engine === "Chrome" || engine === "Safari 26";
      expect(node).toBe(isIn ? nameIn(el("before")) : own("before")[0]);
    });

    it("end where the letters that can be selected do, within the name", async () => {
      show(lines(<>Some words {<Who />}</>));
      const name = nameIn(el("before"));
      name.parentElement?.insertAdjacentHTML(
        "beforeend",
        '<i style="display: inline; user-select: none">!</i>',
      );
      expect(await third()).toEqual([start(), [name, 8]]);
    });

    it("stop at a line of its own in what cannot be selected, once it has a name", async () => {
      const row = (inner: ReactNode) =>
        no(<span style={{ display: "block" }}>{inner}</span>);
      show(lines(<>Some words {row(<Who />)} and more.</>));
      await third();
      expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
      cleanup();
      show(lines(<>Some words {row("x")} and more.</>));
      await third();
      expect(selection.ends()?.[1]).toEqual([own("before")[1], 10]);
    });

    it("go on from the name past what stands by it in the link, and no further than a row in it", async () => {
      const row = (inner: string) => (
        <span style={{ display: "inline" }}>
          <span style={{ display: "block" }}>{inner}</span>
        </span>
      );
      show(
        lines(
          <>
            Some words{" "}
            {no(
              <>
                {row("x")}
                <span style={{ display: "inline", userSelect: "text" }}>
                  @bot-one{row("bot-two")}
                </span>
              </>,
            )}
          </>,
        ),
      );
      const name = [...el("before").querySelectorAll("span")]
        .flatMap(({ childNodes }) => [...childNodes])
        .find((node) => node.nodeValue === "@bot-one") as Text;
      const picked: [Point, Point] = [
        [name, 0],
        [name, 4],
      ];
      await press(el("before"), 70, picked, { detail: 3 });
      expect(selection.ends()).toEqual([start(), [name, 8]]);
    });

    const NAME =
      '<i style="display: inline">B</i><span class="name" style="display: inline; user-select: all">@bot-one</span>';
    const holder = lines(
      <>
        Some words <span id="in" style={{ display: "inline" }} />
      </>,
    );

    it("take in one that a slot in such a box takes in", async () => {
      show(holder);
      el("in").innerHTML = NAME;
      el("in").attachShadow({ mode: "open" }).innerHTML =
        '<span style="display: inline; user-select: none"><slot style="display: contents"></slot></span>';
      expect(await third()).toEqual([start(), [nameIn(el("before")), 8]]);
    });

    it("take in one in a shadow root", async () => {
      show(holder);
      const root = el("in").attachShadow({ mode: "open" });
      root.innerHTML = `<span style="display: inline; user-select: none">${NAME}</span>`;
      await third();
      expect(texts.at(-1)).toBe("Some words @bot-one");
    });
  },
);

describe("A line that does end within the paragraph is no longer than that", () => {
  const untouched = () => {
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    expect(action()).toBeTruthy();
  };
  const initials = INLINE["a person's initials"];

  it("at a br, and is whole between two", async () => {
    show(
      <p id="before">
        First line.
        <br />
        Before {initials} after it.
        <br />
        Third line.
      </p>,
    );
    const [first, from, to, third] = own("before") as Text[];
    await triple("before", [el("before"), 2], { anchor: [first as Text, 0] });
    untouched();
    await triple("before", [from as Text, 7], { anchor: [from as Text, 0] });
    expect(selection.ends()).toEqual([
      [from, 0],
      [to, to?.length],
    ]);
    selection.setBaseAndExtent.mockClear();
    await triple("before", [third as Text, 11], { anchor: [third as Text, 0] });
    untouched();
  });

  it("at a line feed the page keeps, a log's or a mail's", async () => {
    const pre = (whiteSpace: "pre-wrap" | "pre-line") => (
      <div id="before" style={{ whiteSpace }}>
        {"First line.\nBefore "}
        {initials}
        {" after it.\nThird line."}
      </div>
    );
    for (const kind of ["pre-wrap", "pre-line"] as const) {
      show(pre(kind));
      const [from, to] = own("before") as [Text, Text];
      await triple("before", [from, 12], { anchor: [from, 0] });
      untouched();
      await triple("before", [from, 19], { anchor: [from, 12] });
      const all = [
        [from, 12],
        [to, 10],
      ];
      expect(selection.ends()).toEqual(all);
      await triple("before", [to, 11], { anchor: [to, 0] });
      expect(selection.ends()?.[0]).toEqual(all[0]);
      selection.setBaseAndExtent.mockClear();
      await triple("before", [to, to.length], { anchor: [to, 11] });
      untouched();
      cleanup();
    }
  });

  it.each([
    [
      "a picture in a row of its own",
      <img key="" alt="" style={{ display: "block" }} />,
    ],
    [
      "a block of words",
      <span key="" style={{ display: "block" }}>
        A row.
      </span>,
    ],
    [
      "a label that cannot be picked, in a row of its own",
      <span key="" style={{ display: "block", userSelect: "none" }}>
        Label
      </span>,
    ],
    [
      "a box in the line that has rows in it",
      <span key="" style={{ display: "inline-block" }}>
        <span style={{ display: "block" }}>One.</span>
        <span style={{ display: "block" }}>Two.</span>
      </span>,
    ],
    [
      "a box in the line that has a break in it",
      <span key="" style={{ display: "inline-block" }}>
        One.
        <br />
        Two.
      </span>,
    ],
  ])("at %s", async (_, block) => {
    show(paragraphs(block));
    const [first, last] = own("before") as [Text, Text];
    await triple("before", [first, 7], { anchor: [first, 0] });
    untouched();
    await triple("before", [el("after"), 0], { anchor: [last, 0] });
    untouched();
  });

  it("where the browser goes into a box in the line, up to the end of its first row", async () => {
    show(
      paragraphs(
        <span id="box" style={{ display: "inline-block" }}>
          One.
          <br />
          Two.
        </span>,
      ),
    );
    await triple("before", [el("box"), 1]);
    untouched();
    expect(texts.at(-1)).toBe("Before One.");
  });

  it("at the edge of a cell, of a list item, and of a list in it", async () => {
    show(
      <>
        <table>
          <tbody>
            <tr>
              <td id="zero">Cell one {initials}</td>
              <td>Cell two</td>
            </tr>
          </tbody>
        </table>
        <ul>
          <li id="before" style={{ display: "list-item" }}>
            Before {initials} after it.
            <ul style={{ display: "block" }}>
              <li id="after">Inner item</li>
            </ul>
          </li>
        </ul>
      </>,
    );
    await triple("zero", [words("zero"), 9]);
    untouched();
    const [first, last] = own("before") as [Text, Text];
    await triple("before", [first, 7], { anchor: [first, 0] });
    expect(selection.ends()).toEqual([
      [first, 0],
      [last, last.length],
    ]);
  });

  it("nowhere, for what is written in: that keeps its own selection", async () => {
    show(
      <div id="before" contentEditable suppressContentEditableWarning>
        Before {initials} after it.
      </div>,
    );
    await triple("before", [words("before"), 7]);
    untouched();
  });
});

describe("A Shift click after three clicks that were taken to the whole paragraph", () => {
  const shift = (id: string, at: [Point, Point]) =>
    press(el(id), (TOPS[id] as number) + 10, at, { shiftKey: true });
  const initials = INLINE["a person's initials"];

  it("goes on by the paragraph, and keeps the whole of the one it started from", async () => {
    show(paragraphs(initials));
    const [first, last] = own("before") as [Text, Text];
    await triple("before", [el("after"), 0], { anchor: [last, 0] });
    await shift("after", [
      [first, 0],
      [words("after"), 3],
    ]);
    expect(selection.ends()).toEqual([[first, 0], end("after")]);
    await shift("zero", [
      [first, 0],
      [words("zero"), 5],
    ]);
    expect(selection.anchor).toEqual([el("after"), 0]);
    expect(selection.focus).toEqual([words("zero"), 0]);
  });

  it("takes the whole of a paragraph it comes to", async () => {
    show(paragraphs(initials));
    const [first, last] = own("before") as [Text, Text];
    await triple("zero", [el("before"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    await shift("before", [
      [words("zero"), 0],
      [first, 7],
    ]);
    expect(selection.ends()).toEqual([
      [words("zero"), 0],
      [last, last.length],
    ]);
  });

  it("goes on from the paragraph of the three clicks, not from all it has come to since", async () => {
    show(
      <>
        <p id="zero">Zero stands first.</p>
        <p id="after">In the middle.</p>
        <p id="before">Before {initials} after it.</p>
      </>,
    );
    const [first, last] = own("before") as [Text, Text];
    await triple("after", [el("before"), 0]);
    await shift("before", [
      [words("after"), 0],
      [first, 7],
    ]);
    expect(selection.ends()).toEqual([
      [words("after"), 0],
      [last, last.length],
    ]);
    await shift("zero", [
      [words("after"), 0],
      [words("zero"), 5],
    ]);
    expect(rangeText(selection.ends())).toBe(
      "Zero stands first.In the middle.",
    );
  });

  it("goes by the letter in Firefox, whatever it stops at", async () => {
    vi.stubGlobal("CSS", {
      supports: (name: string, value: string) =>
        name === "-moz-orient" && value === "inline",
    });
    show(paragraphs(initials));
    const [first] = own("before") as [Text];
    await triple("zero", [el("zero"), 1], { anchor: [el("zero"), 0] });
    await shift("before", [
      [el("zero"), 0],
      [first, 7],
    ]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

const CONTENTS = { display: "contents" } as const;
const INLINE_BOX = { display: "inline" } as const;
const NAME = (
  <a id="name" href="#alice" style={INLINE_BOX}>
    alice
  </a>
);
const ICON = <svg style={{ display: "block" }} />;
/** What a browser passes over on its way from a paragraph's end to the next place for a caret, and where it stops. */
const PASSED: [string, ReactNode, () => Point][] = [
  [
    "a name in a `display: contents`, in WebKit",
    <p key="" id="next">
      <span style={CONTENTS}>{NAME}</span>
    </p>,
    () => [el("after"), 0],
  ],
  [
    "a paragraph in two of them, in WebKit",
    <div key="" style={CONTENTS}>
      <div style={CONTENTS}>
        <p id="next">alice</p>
      </div>
    </div>,
    () => [el("after"), 0],
  ],
  [
    "words straight in one, in WebKit",
    <div key="" id="next" style={CONTENTS}>
      alice
    </div>,
    () => [el("after"), 0],
  ],
  [
    "a row that begins with one, in WebKit",
    <header key="" id="next" style={{ display: "flex" }}>
      <span style={CONTENTS}>
        <a href="#alice" style={{ display: "block" }}>
          alice
        </a>
      </span>
      <a id="number" href="#two" style={{ display: "block" }}>
        2
      </a>
    </header>,
    () => [el("number"), 0],
  ],
  [
    "a list that is one, in WebKit",
    <ul key="" id="next" style={CONTENTS}>
      <li>alice</li>
      <li>bob</li>
    </ul>,
    () => [el("after"), 0],
  ],
  [
    "a button in one, in WebKit",
    <p key="" id="next">
      <span style={CONTENTS}>
        <button id="press" type="button" style={{ display: "inline-block" }}>
          Press
        </button>
      </span>{" "}
      alice
    </p>,
    () => [words("press"), 5],
  ],
  [
    "a picture in one, in Chrome and WebKit",
    <p key="" id="next">
      <span id="holder" style={CONTENTS}>
        <img alt="" style={INLINE_BOX} />
      </span>{" "}
      alice
    </p>,
    () => [el("holder"), 1],
  ],
  [
    "a row's icon, in Chrome and WebKit",
    <div key="" id="next" style={{ display: "flex" }}>
      {ICON}
      <span id="label" style={{ display: "block" }}>
        alice
      </span>
    </div>,
    () => [el("label"), 0],
  ],
  [
    "a drawing in a row of its own, in Chrome and WebKit",
    <div key="" id="next">
      {ICON}
    </div>,
    () => [el("after"), 0],
  ],
];

describe.each([
  ["in the region too", true],
  ["after the region", false],
])("Three clicks before what a browser passes over, %s (UI-797)", (_, isIn) => {
  const AFTER = <p id="after">After it all.</p>;
  /** The last of the paragraphs, `next` after it. */
  const page = (next: ReactNode, last: ReactNode = "Before the code.") => {
    const own = (
      <>
        <p id="zero">Zero stands first.</p>
        <p id="before">{last}</p>
      </>
    );
    const rest = (
      <>
        {next}
        {AFTER}
      </>
    );
    if (isIn)
      show(
        <>
          {own}
          {rest}
        </>,
      );
    else show(own, <article id="next">{rest}</article>);
  };

  describe.each(PASSED)("%s", (_, next, at) => {
    it("pick the paragraph they were on", async () => {
      page(next);
      await triple("before", at());
      expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
      expect(texts.at(-1)).toBe("Before the code.");
      expect(action()).toBeTruthy();
    });

    it("do so clicked beside it, on what holds what comes next as well", async () => {
      page(next);
      // In a row of columns that stands beside it, no lower.
      TOPS.next = 60;
      const from = document.body;
      await press(from, 70, [[words("before"), 0], at()], { detail: 3 });
      delete TOPS.next;
      expect(selection.ends()?.[1]).toEqual(end("before"));
    });

    it("end with it, dragged down to it or up from it", async () => {
      page(next);
      await triple("zero", at(), { to: el("before"), toY: 70 });
      expect(selection.anchor).toEqual([words("zero"), 0]);
      expect(selection.focus).toEqual(end("before"));
      expect(texts.at(-1)).toBe("Zero stands first.Before the code.");
      await triple("before", [words("zero"), 0], {
        anchor: at(),
        to: el("zero"),
        toY: 30,
      });
      expect(selection.anchor).toEqual(end("before"));
      expect(selection.focus).toEqual([words("zero"), 0]);
      expect(texts.at(-1)).toBe("Zero stands first.Before the code.");
    });

    it("end with it, let go of beside it, on what holds them all", async () => {
      TOPS.next = 100;
      page(next);
      await triple("zero", at(), { to: document.body, toY: 70 });
      delete TOPS.next;
      expect(selection.focus).toEqual(end("before"));
    });

    it("go on past it where they are dragged past it", async () => {
      page(next);
      const last: Point = [words("after"), 13];
      await triple("before", last, { to: el("after"), toY: 310 });
      expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
      expect(selection.focus).toEqual(last);
      // Out of the region it is no longer one region's words.
      expect(action() !== null).toBe(isIn);
    });
  });

  it("go on to what comes next where they are dragged on to it, or into the gap over it", async () => {
    TOPS.next = 100;
    for (const [to, toY] of [
      ["name", 110],
      ["region", 90],
    ] as const) {
      page(PASSED[0]?.[1]);
      // The gap between two regions is in neither.
      const on = isIn || to === "name" ? el(to) : document.body;
      await triple("before", [el("after"), 0], { to: on, toY });
      expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
      if (isIn) expect(texts.at(-1)).toBe("Before the code.alice");
      else expect(action()).toBeNull();
      cleanup();
    }
    delete TOPS.next;
  });

  it.each([
    [
      "a row that begins with an icon",
      PASSED[7]?.[1],
      (): Point => [el("after"), 0],
    ],
    ["a row of several items", PASSED[3]?.[1], (): Point => [el("after"), 0]],
    ["a drawing", PASSED[8]?.[1], () => end("after")],
  ])(
    "go on to what the browser took for the mouse in the gap over %s",
    async (_, next, at) => {
      TOPS.next = 100;
      TOPS.label = 100;
      TOPS.number = 100;
      page(next);
      // In the one gap it is on what holds both, in the other on what holds the two regions.
      const on = isIn ? el("region") : document.body;
      await triple("zero", at(), { to: on, toY: 90 });
      expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
      for (const id of ["next", "label", "number"]) delete TOPS[id];
    },
  );

  it("go on to what the browser took for the mouse on a button in between", async () => {
    page(
      <button id="next" type="button" style={{ userSelect: "none" }}>
        Press
      </button>,
    );
    await triple("before", [el("after"), 1], { to: el("next"), toY: 90 });
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it("have the words in a `display: contents` at the paragraph's end", async () => {
    page(
      <p id="next">Next.</p>,
      <>
        {"Before "}
        <span id="tail" style={CONTENTS}>
          the code.
        </span>
      </>,
    );
    await triple("before", [el("next"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    expect(texts.at(-1)).toBe("Before the code.");
    await triple("before", [words("before"), 7]);
    expect(selection.ends()?.[1]).toEqual(end("tail"));
    expect(texts.at(-1)).toBe("Before the code.");
  });

  it("have none of those in one that is not drawn", async () => {
    page(
      <p id="next">Next.</p>,
      <>
        Before the code.
        <span style={{ display: "contents", visibility: "hidden" }}> No.</span>
      </>,
    );
    await triple("before", [words("before"), 7]);
    expect(selection.ends()?.[1]).toEqual(end("before"));
  });

  it("stop at a line's own end, a name in a `display: contents` on the line after it", async () => {
    page(
      null,
      <>
        First line.
        <br />
        <span style={CONTENTS}>{NAME}</span>
        <br />
        Third line.
      </>,
    );
    await triple("before", [el("before"), 4]);
    expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
    expect(texts.at(-1)).toBe("First line.");
  });

  it("go on by the paragraph with a Shift click, and end with the one it was on", async () => {
    page(PASSED[0]?.[1]);
    await triple("zero", [el("before"), 0]);
    await press(
      el("before"),
      70,
      [
        [words("zero"), 0],
        [el("after"), 0],
      ],
      {
        shiftKey: true,
      },
    );
    expect(selection.ends()).toEqual([[words("zero"), 0], end("before")]);
  });

  it("take no longer over a long list than its length", async () => {
    const items = Array.from({ length: 200 }, (_, i) => (
      <li key={String(i)}>alice</li>
    ));
    page(<ul style={CONTENTS}>{items}</ul>);
    const styles = vi.spyOn(window, "getComputedStyle");
    await triple("zero", [el("after"), 0], { to: el("before"), toY: 70 });
    expect(selection.focus).toEqual(end("before"));
    expect(styles.mock.calls.length).toBeLessThan(200 * 10);
  });

  it("leave the words written in an editor to it", async () => {
    show(
      <div id="editor" contentEditable suppressContentEditableWarning>
        <p id="before">Before the code.</p>
        {PASSED[0]?.[1]}
        {AFTER}
      </div>,
    );
    await triple("before", [el("after"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });
});

describe("A press that comes before the one before it was read (UI-800)", () => {
  const picked = (): [Point, Point] => [[words("before"), 0], pastCode("code")];
  /** Clicks up to the `last`, each as WebKit has it, over the code block, and none but the last one read. */
  async function hurry(last: number, isRead = true) {
    for (let detail = 3; detail <= last; detail++)
      await press(el("before"), 70, picked(), {
        detail,
        isRead: isRead && detail === last,
      });
  }

  it.each([4, 5, 6])(
    "is the %ith click, and leaves the paragraph alone picked",
    async (last) => {
      show(PROSE);
      await hurry(last);
      expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
      expect(texts.at(-1)).toBe("Before the code.");
      expect(action()).toBeTruthy();
    },
  );

  it("is a Shift click, and goes on by the paragraph from the one clicked", async () => {
    show(PROSE);
    await hurry(3, false);
    // By the letter, as the selection was set by a script as the button went down.
    await press(
      el("after"),
      310,
      [
        [words("before"), 0],
        [words("after"), 5],
      ],
      {
        shiftKey: true,
      },
    );
    expect(selection.anchor).toEqual([words("before"), 0]);
    expect(selection.focus).toEqual(end("after"));
  });

  it("is a Shift click on the same paragraph, and leaves that alone picked", async () => {
    show(PROSE);
    await hurry(3, false);
    await press(
      el("before"),
      70,
      [
        [words("before"), 0],
        [words("before"), 5],
      ],
      {
        detail: 4,
        shiftKey: true,
      },
    );
    expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
    expect(texts.at(-1)).toBe("Before the code.");
  });

  it("is dragged on, and ends with the paragraph it was let go of on", async () => {
    show(PROSE);
    await hurry(3, false);
    await press(
      el("before"),
      70,
      [
        [words("before"), 0],
        [el("last"), 0],
      ],
      {
        detail: 4,
        to: el("after"),
        toY: 310,
      },
    );
    expect(texts.at(-1)?.split(/\n+/)).toEqual([
      "Before the code.",
      "let a = 1;",
      "let b = 2;",
      "After the code.",
    ]);
  });

  it("finds the paragraph alone picked as it goes down, to drag it away by", async () => {
    show(PROSE);
    await hurry(3, false);
    fireEvent.pointerDown(el("before"), mouse(70, 0));
    expect(selection.ends()).toEqual([[words("before"), 0], end("before")]);
    fireEvent.mouseDown(el("before"), mouse(70, 4));
    fireEvent.dragStart(el("before"));
    await settle();
    expect(texts.at(-1)).toBe("Before the code.");
  });

  it("picks what it picks itself, elsewhere", async () => {
    show(PROSE);
    await hurry(3, false);
    await press(
      el("last"),
      350,
      [
        [words("last"), 0],
        [words("last"), 4],
      ],
      {
        detail: 2,
      },
    );
    expect(texts.at(-1)).toBe("Last");
    await hurry(3, false);
    await press(el("last"), 350, [
      [words("last"), 2],
      [words("last"), 2],
    ]);
    expect(action()).toBeNull();
  });
});

describe("Three clicks before a slot, and on what is in it", () => {
  it("have no words of it, or those alone", async () => {
    show(
      <>
        <p id="before">Before the code.</p>
        <div id="card">Slotted.</div>
        <p id="after">After it all.</p>
      </>,
    );
    const root = el("card").attachShadow({ mode: "open" });
    root.innerHTML = "<slot></slot>";
    const slot = root.firstChild as HTMLSlotElement;
    // Not in this DOM: which of the page's nodes a slot has, and which slot one is in.
    slot.assignedNodes = () => [words("card")];
    Object.defineProperty(words("card"), "assignedSlot", { value: slot });
    await triple("before", [el("card"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    expect(texts.at(-1)).toBe("Before the code.");
    // As Firefox has those on the slotted words themselves.
    await press(
      el("card"),
      10,
      [
        [el("card"), 0],
        [el("card"), 1],
      ],
      { detail: 3 },
    );
    expect(texts.at(-1)).toBe("Slotted.");
  });
});

/**
 * Gives `host` a shadow root of `rows`, whose slots take in what of the page is named for them. This DOM does not tell
 * which nodes a slot has, nor which slot one is in.
 */
function slotted(host: Element, rows: string): ShadowRoot {
  const root = host.attachShadow({ mode: "open" });
  root.innerHTML = rows;
  for (const slot of root.querySelectorAll("slot")) {
    const taken = [...host.children].filter(
      (kid) => (kid.getAttribute("slot") ?? "") === slot.name,
    );
    slot.assignedNodes = ({ flatten = false } = {}) =>
      taken.flatMap((kid) =>
        flatten && kid.localName === "slot"
          ? (kid as HTMLSlotElement).assignedNodes({ flatten })
          : [kid],
      );
    for (const kid of taken)
      Object.defineProperty(kid, "assignedSlot", { value: slot });
  }
  return root;
}

// Notes between lines of code: each is the page's own, in a slot of the shadow root that draws the lines, as
// `@pierre/diffs` has them. Chrome tells a selection's ends in the document's order, a shadow root's lines before
// every note, wherever the notes stand; what it lights and copies is by the order they are drawn in.
describe("A selection where notes stand in slots between lines of code (UI-798)", () => {
  // By the names in `TOPS`, each row is where the note in it is, or between the two.
  const ROWS = `
    <div id="zero">line 1</div>
    <div id="before"><slot name="one"></slot></div>
    <div id="more">line 2</div>
    <div id="after"><slot name="two"></slot></div>
    <div id="last">line 3<slot name="none"></slot></div>
    <div id="last">line 4</div>`.replace(/\n\s*/g, "");
  let root: ShadowRoot;
  const row = (n: number) => root.children[n] as HTMLElement;
  /** The words of line `n`, from 1. */
  const code = (n: number) => row([0, 2, 4, 5][n - 1] as number).firstChild;
  const at = (n: number, offset = 0): Point => [code(n) as Text, offset];

  /** Two notes in a file, `turned` with the lower written first, and prose on either side of it. */
  function showNotes(
    one: ReactNode = <p id="before">Note one here.</p>,
    isTurned = false,
    two: ReactNode = <p id="after">Note two here.</p>,
  ) {
    const notes = [
      <div key="one" slot="one">
        <b id="head">Alice</b>
        {one}
      </div>,
      <div key="two" slot="two">
        {two}
      </div>,
    ];
    show(
      <>
        <p id="zero">Zero stands first.</p>
        <div id="file">{isTurned ? notes.reverse() : notes}</div>
        <p id="last">Last of them all.</p>
      </>,
    );
    root = slotted(el("file"), ROWS);
  }

  it("is of the note three clicks were on, though its end is told first", async () => {
    showNotes();
    // From the note's own start to the line under it.
    const ends: [Point, Point] = [
      [words("before"), 0],
      [row(2), 0],
    ];
    [selection.anchor, selection.focus] = ends;
    expect(selection.ends()).toEqual([...ends].reverse());
    await triple("before", ends[1]);
    expect(texts.at(-1)).toBe("Note one here.");
    expect(action()).toBeTruthy();
    // It is lit and copied right as it is, and the arrow keys go on from there.
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    // Not all the file has from there on, the note under it too.
    expect(String(ranges.at(-1))).toBe("Note one here.");
    await triple("after", [row(4), 0]);
    expect(texts.at(-1)).toBe("Note two here.");
  });

  it("is of that note where the hand shook, and at a fourth click", async () => {
    showNotes();
    const y = (TOPS.before as number) + 10;
    const ends: [Point, Point] = [
      [words("before"), 0],
      [row(2), 0],
    ];
    await press(el("before"), y, ends, { detail: 3, toY: y + 2 });
    expect(texts.at(-1)).toBe("Note one here.");
    selection.removeAllRanges();
    await settle();
    texts.length = 0;
    await press(el("before"), y, ends, { detail: 4 });
    expect(texts.at(-1)).toBe("Note one here.");
  });

  it("is of all of the note's paragraph where the browser stopped at a person in it", async () => {
    showNotes(
      <p id="before">
        {"Note "}
        <span style={{ display: "inline", position: "absolute" }}>
          <svg style={{ display: "inline" }} />
        </span>
        <span id="rest" style={{ display: "inline" }}>
          one here.
        </span>
      </p>,
    );
    await press(
      el("rest"),
      70,
      [
        [words("rest"), 0],
        [row(2), 0],
      ],
      { detail: 3 },
    );
    expect(texts.at(-1)).toBe("Note one here.");
    expect(selection.setBaseAndExtent).toHaveBeenCalledExactlyOnceWith(
      words("before"),
      0,
      row(2),
      0,
    );
  });

  it("is of the line three clicks were on, where WebKit passes the note under it", async () => {
    showNotes();
    const line = code(1) as Text;
    const pick = (to: Point, detail: number) =>
      press(row(0), 30, [[line, 0], to], { detail });
    // Of the word, and then of the line, the selection itself tells the same.
    await pick([line, 4], 2);
    const { focusNode, focusOffset } = selection;
    await pick([row(2), 0], 3);
    expect([focusNode, focusOffset]).toEqual([
      selection.focusNode,
      selection.focusOffset,
    ]);
    expect(texts.at(-1)).toBe("line 1");
    // The note was lit with it.
    expect(selection.ends()).toEqual([at(1), at(1, line.length)]);
  });

  it("is of the one paragraph of a note that has several", async () => {
    showNotes(
      <>
        <p id="before">Note one here.</p>
        <p id="badge">Its second.</p>
      </>,
    );
    await triple("before", [el("badge"), 0]);
    expect(texts.at(-1)).toBe("Note one here.");
    await triple("badge", [row(2), 0]);
    expect(texts.at(-1)).toBe("Its second.");
  });

  it.each<[string, () => [Point, Point], string]>([
    [
      "from a note down to a line",
      () => [[words("before"), 5], at(2, 4)],
      "one here.\nline",
    ],
    [
      "from a line up to a note",
      () => [at(3, 4), [words("before"), 5]],
      "one here.\nline 2\nNote two here.\nline",
    ],
    [
      "from a line down to a note",
      () => [at(1, 5), [words("before"), 4]],
      "1\nAlice\nNote",
    ],
    [
      "from a note to the next",
      () => [
        [words("before"), 9],
        [words("after"), 4],
      ],
      "here.\nline 2\nNote",
    ],
    [
      "from a line to one past a note",
      () => [at(1, 5), at(2, 4)],
      "1\nAlice\nNote one here.\nline",
    ],
    [
      "from a line to the one right under it",
      () => [at(3, 5), at(4, 4)],
      // The browser's own words, as the slot between them is empty.
      "3line",
    ],
    [
      "from a note out to the prose under the file",
      () => [
        [words("after"), 9],
        [words("last"), 4],
      ],
      "here.\nline 3\nline 4\nLast",
    ],
  ])("dragged %s is what is between the two", async (_, ends, text) => {
    showNotes();
    const [from, to] = ends();
    await press(el("zero"), 30, [from, to], { to: el("last"), toY: 350 });
    expect(texts.at(-1)?.replace(/\n+/g, "\n")).toBe(text);
    // Pressed at the one or at the other.
    selection.removeAllRanges();
    await press(el("last"), 350, [to, from], { to: el("zero"), toY: 30 });
    expect(texts.at(-1)?.replace(/\n+/g, "\n")).toBe(text);
  });

  it("goes by the lines two notes are on, not by which was written first", async () => {
    showNotes(undefined, true);
    const ends: [Point, Point] = [
      [words("before"), 9],
      [words("after"), 4],
    ];
    const { getClientRects } = Range.prototype;
    const { contexts } = vi.mocked(getClientRects).mock;
    contexts.length = 0;
    await press(el("before"), 70, ends, { to: el("after"), toY: 310 });
    // The action is placed by what is picked at either end.
    const measured = contexts.map(String);
    expect(measured).toContain("here.");
    expect(measured).toContain("Note");
    expect(texts.at(-1)?.replace(/\n+/g, "\n")).toBe("here.\nline 2\nNote");
    expect(ranges.at(-1)?.collapsed).toBe(false);
    expect(ranges.at(-1)?.intersectsNode(el("before"))).toBe(true);
    expect(ranges.at(-1)?.intersectsNode(el("after"))).toBe(true);
  });

  it("is of the note clicked where WebKit goes on to one that was written next and stands above it", async () => {
    showNotes(undefined, true);
    // From the lower note's own start to the start of the upper one: nothing of the lower is between the two.
    await triple("after", [words("head"), 0]);
    expect(texts.at(-1)).toBe("Note two here.");
    expect(selection.anchor).toEqual([words("after"), 0]);
    expect(selection.focus).toEqual(end("after"));
    // Where the hand shook too.
    selection.removeAllRanges();
    await triple("after", [words("head"), 0], { toY: 312 });
    expect(texts.at(-1)).toBe("Note two here.");
    // Chrome ends it at the line under it, which is what is told first there.
    selection.setBaseAndExtent.mockClear();
    await triple("after", [row(4), 0]);
    expect(texts.at(-1)).toBe("Note two here.");
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it("is of the paragraph the hand shook on, though what comes next stands beside it", async () => {
    showNotes();
    TOPS.more = 40;
    // A line of the right column, higher up than the note, and on past the note's foot.
    const next: Point = [el("after"), 0];
    await press(el("before"), 70, [[words("before"), 0], next], {
      detail: 3,
      toY: 72,
    });
    expect(texts.at(-1)).toBe("Note one here.");
    TOPS.more = 200;
  });

  it("dragged on by the paragraph ends with the one the mouse was let go of on", async () => {
    showNotes();
    const drag = async (to: Element, toY: number, focus: Point) => {
      selection.removeAllRanges();
      await press(el("before"), 70, [[words("before"), 0], focus], {
        detail: 3,
        to,
        toY,
      });
      return texts.at(-1)?.replace(/\n+/g, "\n");
    };
    // WebKit, which has no place for its end in a shadow root, goes on to the next note, over the line between.
    const next: Point = [el("after"), 0];
    expect(await drag(el("before"), 72, next)).toBe("Note one here.");
    expect(await drag(row(2), 200, next)).toBe("Note one here.\nline 2");
    expect(await drag(el("after"), 310, [row(4), 0])).toBe(
      "Note one here.\nline 2\nNote two here.",
    );
  });
});

describe("What a drag from three clicks on a note has, by where the mouse was", () => {
  // The upper note's row goes down to the foot of its second paragraph.
  const ROWS =
    '<div id="badge"><slot name="one"></slot></div><div id="more">line</div><div id="after"><slot name="two"></slot></div>';
  const upper = (
    <div key="one" slot="one">
      <p id="before">Upper one.</p>
      <p id="badge">Upper two.</p>
    </div>
  );
  const lower = (
    <div key="two" slot="two">
      <p id="after">Lower one.</p>
      <p id="last">Lower two.</p>
    </div>
  );
  const drag = (to: string, focus: Point) =>
    press(el("before"), 70, [[words("before"), 0], focus], {
      detail: 3,
      to: el(to),
      toY: (TOPS[to] as number) + 10,
    });

  it("is none of the line under the note, let go of on the note's next paragraph", async () => {
    show(<div id="file">{[upper, lower]}</div>);
    slotted(el("file"), ROWS);
    // WebKit's end, over the line.
    await drag("badge", [el("after"), 0]);
    expect(texts.at(-1)?.split(/\n+/)).toEqual(["Upper one.", "Upper two."]);
  });

  it("is no more of a lower note than was come to, though that was written first", async () => {
    show(
      <>
        <div id="file">{[lower, upper]}</div>
        <p id="zero">Below them all.</p>
      </>,
    );
    slotted(el("file"), ROWS);
    await drag("after", [el("zero"), 0]);
    expect(texts.at(-1)?.split(/\n+/)).toEqual([
      "Upper one.",
      "Upper two.",
      "line",
      "Lower one.",
    ]);
  });
});

describe("Three clicks, and where the mouse was", () => {
  it("dragged to the row under a br have that one too, which stands in the same block", async () => {
    const INLINE_ROW = { display: "inline" };
    show(
      <>
        <p>
          <span id="before" style={INLINE_ROW}>
            Row one.
          </span>
          <br style={INLINE_ROW} />
          <span id="badge" style={INLINE_ROW}>
            Row two.
          </span>
        </p>
        <p id="after">After it.</p>
      </>,
    );
    const drag = (to: string, toY: number, focus: Point) =>
      press(el("before"), 70, [[words("before"), 0], focus], {
        detail: 3,
        to: el(to),
        toY,
      });
    await drag("badge", 90, [el("after"), 0]);
    // The selection's own words, which has no line feed of a `br` here.
    expect(texts.at(-1)).toBe("Row one.Row two.");
    selection.removeAllRanges();
    await drag("before", 72, [el("after"), 0]);
    expect(texts.at(-1)).toBe("Row one.");
  });

  it("on what cannot be selected stay on the paragraph the browser took them for, the one before it", async () => {
    show(PROSE);
    const button = el("code").querySelector("button") as Element;
    await press(button, 110, [[words("before"), 0], end("before")], {
      detail: 3,
    });
    expect(texts.at(-1)).toBe("Before the code.");
  });
});

describe("Three clicks in a slot, wherever the region is", () => {
  it("change nothing on a note that is no region, though the browser goes on to one that is", async () => {
    function Notes() {
      return (
        <div id="file">
          <p slot="two" id="after">
            Note two here.
          </p>
          <p slot="one" id="before" ref={useSelectionRegion("note")}>
            Note one here.
          </p>
        </div>
      );
    }
    render(
      <SelectionActionProvider>
        <Notes />
        <SelectionAction>
          {() => <button type="button">Quote reply</button>}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    slotted(
      el("file"),
      '<div><slot name="one"></slot></div><div>line</div><div><slot name="two"></slot></div>',
    );
    await triple("after", [words("before"), 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
    expect(action()).toBeNull();
  });

  it("are on the note alone where it is the region, and the lines around it are in none", async () => {
    show(<p id="zero">Zero stands first.</p>);
    cleanup();
    function Note() {
      return (
        <div id="file">
          <div slot="one">
            <p id="before" ref={useSelectionRegion("note")}>
              Note one here.
            </p>
          </div>
        </div>
      );
    }
    texts.length = 0;
    render(
      <SelectionActionProvider>
        <Note />
        <SelectionAction>
          {({ text }) => {
            texts.push(text);
            return <button type="button">Quote reply</button>;
          }}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const root = slotted(
      el("file"),
      '<div>line 1</div><div><slot name="one"></slot></div><div>line 2</div>',
    );
    await triple("before", [root.children[2] as Element, 0]);
    expect(texts.at(-1)).toBe("Note one here.");
    expect(action()).toBeTruthy();
    // Of words in the note alone the browser's own text is all.
    vi.spyOn(selection, "toString").mockReturnValue("one, as it has it");
    await press(el("before"), 70, [
      [words("before"), 5],
      [words("before"), 8],
    ]);
    expect(texts.at(-1)).toBe("one, as it has it");
    // From a line around it, into it: that is not the region's.
    await press(
      el("before"),
      70,
      [
        [root.children[0]?.firstChild as Text, 2],
        [words("before"), 4],
      ],
      { to: el("before"), toY: 71 },
    );
    expect(action()).toBeNull();
  });

  it("dragged out of a note that clamps them end at its edge", async () => {
    let handed: TextSelection<string> | undefined;
    function Note() {
      const ref = useSelectionRegion("note", { overflow: "clamp" });
      return (
        <div id="file">
          <div slot="one" id="note" ref={ref}>
            <p id="before">Note one here.</p>
          </div>
        </div>
      );
    }
    render(
      <SelectionActionProvider>
        <Note />
        <SelectionAction<string>>
          {(given) => {
            handed = given;
            return <button type="button">Quote reply</button>;
          }}
        </SelectionAction>
      </SelectionActionProvider>,
    );
    const root = slotted(
      el("file"),
      '<div><slot name="one"></slot></div><div>line 2</div>',
    );
    const line = root.children[1] as Element;
    await press(
      el("before"),
      70,
      [
        [words("before"), 5],
        [line.firstChild as Text, 4],
      ],
      { to: line, toY: 90 },
    );
    expect(handed?.text).toBe("one here.");
    expect(handed?.clamped).toEqual({ start: false, end: true });
    expect(handed?.end).toEqual({ node: el("note"), offset: 1 });
  });

  it("are on the words alone in a slot that is itself in a slot", async () => {
    show(
      <div id="card">
        <div slot="one">
          <p id="before">Note one here.</p>
          <p id="after">Note two here.</p>
        </div>
      </div>,
    );
    const outer = slotted(
      el("card"),
      '<div>line 1</div><section><slot name="one"></slot></section><div>line 2</div>',
    );
    const inner = slotted(
      outer.querySelector("section") as Element,
      "<div>inner 1</div><div><slot></slot></div><div>inner 2</div>",
    );
    await triple("before", [el("after"), 0]);
    expect(texts.at(-1)).toBe("Note one here.");
    await triple("after", [inner.children[2] as Element, 0]);
    expect(texts.at(-1)).toBe("Note two here.");
  });

  it("dragged on have the words a slot has of its own, where it takes none", async () => {
    show(
      <>
        <p id="before">Before the code.</p>
        <div id="card" />
      </>,
    );
    const root = slotted(
      el("card"),
      "<div>line 1</div><div><slot><p>Its own one.</p></slot></div><div>line 2</div>",
    );
    const own = root.querySelector("p")?.firstChild as Text;
    await press(
      el("before"),
      70,
      [
        [words("before"), 7],
        [own, 7],
      ],
      { to: own.parentElement as Element, toY: 90 },
    );
    expect(texts.at(-1)?.split(/\n+/)).toEqual([
      "the code.",
      "line 1",
      "Its own",
    ]);
  });

  it("are in the order two slots in one slot are drawn in", async () => {
    show(
      <div id="card">
        <p slot="two" id="after">
          Note two here.
        </p>
        <p slot="one" id="before">
          Note one here.
        </p>
      </div>,
    );
    const outer = slotted(
      el("card"),
      '<section><slot name="one"></slot><slot name="two"></slot></section><div>line</div>',
    );
    slotted(outer.firstChild as Element, "<div>inner</div><slot></slot>");
    await press(
      el("before"),
      70,
      [
        [words("before"), 5],
        [words("after"), 8],
      ],
      { to: el("after"), toY: 310 },
    );
    expect(texts.at(-1)?.split(/\n+/)).toEqual(["one here.", "Note two"]);
  });

  it("have the words a slot in their own line takes in", async () => {
    show(
      <div id="card">
        <b slot="one" style={{ display: "inline" }}>
          slotted
        </b>
      </div>,
    );
    const root = slotted(
      el("card"),
      '<p>Some <slot name="one" style="display: contents"></slot> words.</p><p>line 2</p>',
    );
    const [line, next] = root.children as unknown as [Element, Element];
    await press(
      line,
      10,
      [
        [line.firstChild as Text, 0],
        [next, 0],
      ],
      { detail: 3 },
    );
    expect(texts.at(-1)).toBe("Some slotted words.");
  });
});

it("A place among what a host has is neither before what its shadow root draws nor after", () => {
  show(PROSE);
  const host = el("code").querySelector(".host") as Element;
  const inside = { node: line("code", 1) as Node, offset: 2 };
  for (const offset of [0, host.childNodes.length]) {
    expect(isDrawnAfter({ node: host, offset }, inside)).toBe(false);
    expect(isDrawnAfter(inside, { node: host, offset })).toBe(false);
  }
  const before = { node: words("before"), offset: 3 };
  expect(isDrawnAfter(inside, before)).toBe(true);
  expect(isDrawnAfter(before, inside)).toBe(false);
  expect(isDrawnAfter(before, before)).toBe(false);
});

it("Nothing is seen between two ends the wrong way round", () => {
  show(PROSE);
  const page = document.documentElement;
  const [before, after] = [end("zero"), end("last")].map(([node, offset]) => ({
    node,
    offset,
  })) as [{ node: Node; offset: number }, { node: Node; offset: number }];
  for (const first of [true, false]) {
    expect(seenIn(page, before, after, first)).not.toBeNull();
    expect(seenIn(page, after, before, first)).toBeNull();
    expect(
      seenIn(
        page,
        { node: words("last"), offset: 0 },
        { node: el("last"), offset: 0 },
        first,
      ),
    ).toBeNull();
  }
});
