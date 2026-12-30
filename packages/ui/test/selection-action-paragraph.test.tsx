import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SelectionAction,
  SelectionActionProvider,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";

// Three clicks on a paragraph pick that paragraph alone (UI-783). WebKit ends such a selection at the
// next paragraph outside a shadow root, so that of one before a code block has the whole block in it.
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
  /** To the edge of the paragraph the moving end is in, which here is one text. */
  modify = vi.fn((_: string, way: string) => {
    const [node] = this.focus as Point;
    this.focus = [node, way === "forward" ? (node as Text).length : 0];
  });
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
    expect(selection.modify).not.toHaveBeenCalled();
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
    expect(selection.modify).not.toHaveBeenCalled();
  });
});
