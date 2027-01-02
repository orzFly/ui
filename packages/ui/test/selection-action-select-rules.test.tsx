import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seenIn } from "../src/components/selection-action/seen.ts";
import {
  SelectionAction,
  SelectionActionProvider,
  type SelectionOverflow,
  type TextSelection,
  useSelectionRegion,
} from "../src/components/selection-action.tsx";
import { isInSelectable, isSelectableIn } from "../src/lib/selectable.ts";
import { answerAs, ENGINES, letsSelect } from "./select-rules.ts";

// What counts as picked is what the browser lets be picked, by what each answers for `user-select` and its prefixed
// name (UI-805). From iOS 27.3 on Safari says `auto` of all that stands in what cannot be selected.

beforeEach(() => {
  vi.spyOn(Range.prototype, "getClientRects").mockImplementation(function (
    this: Range,
  ) {
    const box = DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 20 });
    return (this.toString().trim() === ""
      ? []
      : [box]) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, "getClientRects").mockReturnValue([
    DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 20 }),
  ] as unknown as DOMRectList);
});

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  cleanup();
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

/** Every way to write a rule: with the one name, the other, both, or neither. */
const WAYS = ["none", "text", "auto"].flatMap((value) => [
  `user-select: ${value}`,
  `-webkit-user-select: ${value}`,
  `-webkit-user-select: ${value}; user-select: ${value}`,
]);

const isPrefixedAlone = (way: string) => /^-webkit-[^;]*$/.test(way);

/** What the page is told of `els`: two ways to write their rules with one answer cannot be told apart. */
const toldOf = (els: Element[]) =>
  els
    .map((el) => {
      const { userSelect, webkitUserSelect } = getComputedStyle(el);
      return `${userSelect}/${webkitUserSelect}`;
    })
    .join(" ");

/** One entry of a list, with a header outside the region. */
function Entry({ id, overflow }: { id: string; overflow?: SelectionOverflow }) {
  return (
    <article>
      <header id={`${id}-head`} />
      <div id={id} ref={useSelectionRegion(id, { overflow })}>
        <p>Alpha beta gamma.</p>
      </div>
    </article>
  );
}

const NO = "display: inline; user-select: none";
const ALL = "display: inline; user-select: all";
/** A time that only the button round it says cannot be selected, and an icon. */
const TIME = `<button style="${NO}"><span>Actions</span> <time>21:23</time></button>`;
const ICON = `<button style="${NO}"><svg></svg></button>`;
const WHO = `<a style="${NO}"><i style="display: inline">B</i><span style="${ALL}">@bot-one</span></a>`;
const FACE = `<a style="${NO}"><b style="display: inline"><i style="display: inline">XY</i></b></a>`;

let picked: TextSelection<string> | null = null;
const taken = () =>
  screen.queryByRole("button", { name: "Quote reply" }) === null
    ? null
    : picked;

/** Two entries, the words of the first `words`, and `from` its start selected to right before `to` in the second's header. */
async function pick(
  head: string,
  to: string,
  words = "<p>Alpha beta gamma.</p>",
  overflow?: SelectionOverflow,
) {
  picked = null;
  render(
    <SelectionActionProvider>
      <Entry id="one" overflow={overflow} />
      <Entry id="two" />
      <SelectionAction<string>>
        {(selection) => {
          picked = selection;
          return <button type="button">Quote reply</button>;
        }}
      </SelectionAction>
    </SelectionActionProvider>,
  );
  const one = document.getElementById("one") as HTMLElement;
  one.innerHTML = words;
  (document.getElementById("two-head") as HTMLElement).innerHTML = head;
  const end = document.querySelector(`#two-head ${to}`)?.firstChild as Text;
  window.getSelection()?.setBaseAndExtent(one, 0, end, 0);
  fireEvent(document, new Event("selectionchange"));
  await act(async () => {
    for (let i = 0; i < 3; i++)
      await new Promise((resolve) => requestAnimationFrame(resolve));
  });
  return one;
}

describe.each(ENGINES)("In %s", (engine) => {
  it("the words that can be selected are those the browser has so, however it is written", () => {
    answerAs(engine, false);
    const truths = new Map<string, Set<boolean>>();
    const wrong: { told: string; ways: string[] }[] = [];
    for (const outer of ["", ...WAYS])
      for (const mid of ["", ...WAYS])
        for (const inner of ["", ...WAYS]) {
          document.body.innerHTML = `<p style="${outer}"><b style="${mid}"><i style="${inner}"><u>a</u></i></b></p>`;
          const els = [...document.body.querySelectorAll("*")];
          const last = els.at(-1) as Element;
          const is = letsSelect(last, engine, false);
          const told = toldOf(els);
          truths.set(told, (truths.get(told) ?? new Set()).add(is));
          let isIn = true;
          for (const el of els)
            isIn = isSelectableIn(el, getComputedStyle(el), isIn);
          if (isIn !== is || isInSelectable(last.firstChild as Text) !== is)
            wrong.push({ told, ways: [outer, mid, inner] });
        }
    expect(wrong.filter(({ told }) => truths.get(told)?.size === 1)).toEqual(
      [],
    );
    // Where one answer stands for two, the prefixed name was written with nothing beside it.
    for (const { ways } of wrong) expect(ways.some(isPrefixedAlone)).toBe(true);
    if (engine !== "Safari 27.3") expect(wrong).toEqual([]);
  });

  // What is handed down comes from the box it is drawn in, not from the one it is written in.
  it("the words in a shadow root, and those a slot takes in, go by what they are drawn in", () => {
    answerAs(engine, false);
    document.body.innerHTML = "<div><i>a</i></div>";
    const host = document.body.firstElementChild as HTMLElement;
    const word = host.firstElementChild as HTMLElement;
    const root = host.attachShadow({ mode: "open" });
    const told = WAYS.filter((way) => !isPrefixedAlone(way));
    for (const outer of told)
      for (const inner of told) {
        host.setAttribute("style", outer);
        root.innerHTML = `<b>b</b><p style="-webkit-user-select: text; user-select: text"><u style="${inner}"><slot></slot></u></p>`;
        // happy-dom has no such thing.
        const value = root.querySelector("slot");
        Object.defineProperty(word, "assignedSlot", {
          configurable: true,
          value,
        });
        for (const el of [root.querySelector("b") as Element, word])
          expect([outer, inner, isInSelectable(el.firstChild as Text)]).toEqual(
            [outer, inner, letsSelect(el, engine, false)],
          );
      }
  });

  it.each([
    ["a time in a button", TIME, "b"],
    ["an icon in a button", `${ICON}<time>21:23</time>`, "time"],
  ])(
    "a selection that ends past %s in the next header is the region's still",
    async (_, head, to) => {
      answerAs(engine);
      const one = await pick(`${head}<b>alice</b>`, to);
      const words = one.querySelector("p")?.firstChild as Text;
      expect(taken()?.end).toEqual({ node: words, offset: words.length });
      expect(taken()?.value).toBe("one");
    },
  );

  it("one that ends past a word that can be selected there is not", async () => {
    answerAs(engine);
    await pick(`${TIME}<i>by</i> <b>alice</b>`, "b");
    expect(taken()).toBeNull();
  });

  it.each([
    [
      "in the middle",
      `Alpha ${FACE} beta ${WHO} gamma.`,
      "Alpha beta @bot-one gamma.",
    ],
    ["at the start", `${WHO} says so.`, "@bot-one says so."],
    ["at the end", `So says ${WHO}`, "So says @bot-one"],
  ])(
    "a face's letters are no part of the text, and the name by it is, %s",
    async (_, words, text) => {
      answerAs(engine);
      const one = await pick(
        `${TIME}<b>alice</b>`,
        "b",
        `<p>${words}</p>`,
        "clamp",
      );
      expect(taken()?.text).toBe(text);
      // The first letter and the last, which the action stands by.
      const ends = [true, false].map((first) =>
        seenIn(one, { node: one, offset: 0 }, { node: one, offset: 1 }, first),
      );
      expect(ends.map(String)).toEqual([text.at(0), text.at(-1)]);
    },
  );
});
