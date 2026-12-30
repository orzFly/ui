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
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";

// Three clicks on a paragraph pick that paragraph alone (UI-783), and all of it (UI-786). WebKit ends such
// a selection at the next paragraph outside a shadow root, so that of one before a code block has the whole
// block in it, and it and Chrome end one at a box in the paragraph that breaks no line.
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
/** How far down the window each element with an id begins, and all that is in it; the rest are at its top. */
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
  const box = DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 20 });
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
    this: Range,
  ) {
    return (this.toString().trim() === ""
      ? []
      : [box]) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    box,
  ] as unknown as DOMRectList);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const y = TOPS[this.closest("[id]")?.id ?? ""] ?? 0;
      return DOMRect.fromRect({ x: 0, y, width: 400 });
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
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
});

describe("The arrow keys after three clicks", () => {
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
