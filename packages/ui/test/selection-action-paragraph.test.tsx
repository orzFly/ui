import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seenIn } from "../src/components/selection-action/seen.ts";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";

// Three clicks on a paragraph pick that paragraph alone (UI-783, UI-797), and all of it (UI-786). WebKit ends
// such a selection at the next paragraph outside a shadow root, so that of one before a code block has the whole
// block in it, passes words in a `display: contents` the same way, and it and Chrome pick an icon that comes
// next, and end one at a box in the paragraph that breaks no line.
// Every selection here is as a real mouse left it in WebKit (Playwright's 26.0 and WebKitGTK 2.54),
// Chrome and Firefox.

type Point = [node: Node, offset: number];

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
    return this.anchor?.[0] ?? null;
  }
  get anchorOffset() {
    return this.anchor?.[1] ?? 0;
  }
  get focusNode() {
    return this.focus?.[0] ?? null;
  }
  get focusOffset() {
    return this.focus?.[1] ?? 0;
  }
  /** The ends in the page's order. */
  ends(): [Point, Point] | null {
    const { anchor, focus } = this;
    if (anchor === null || focus === null) return null;
    const outer = ([node, offset]: Point): Point => {
      const root = node.getRootNode();
      return root === document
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
  toString() {
    return this.live()?.toString() ?? "";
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
        {({ text }) => {
          texts.push(text);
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
  }: { detail?: number; to?: Element; toY?: number; shiftKey?: boolean } = {},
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
  await settle();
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
        <svg />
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
