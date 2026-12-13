import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { useState } from "react";
import { compile } from "tailwindcss";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCardSelect,
  BoardCards,
  BoardColumn,
} from "../src/components/board.tsx";
import { weigh } from "./icon-size.ts";

// The copy a drag holds is a card with the card's own classes: held, it floats; let go, it eases
// back to the card's look as it glides into place, and the card that replaces it must look the
// same (UI-492); so must its box to tick, which shows on the copy as it will on that card
// (UI-493). A rule written for one of these that loses the cascade draws nothing and says
// nothing, as the settle's `scale-100` once did. happy-dom computes no styles, so the classes are
// compiled as an app compiles them and the cascade is read here: the heaviest rule that holds,
// the last of those.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");
const THEME = read("theme.css");
const RAYMOND = read("styles/raymond.css");
// theme.css imports it, so an app's build has its variants: its `data-selected:` reads
// `[data-selected="true"]` alone, where Tailwind's own reads the attribute whatever its value.
const SHADCN = read("vendor/shadcn-tailwind.css");

interface Rule {
  conditions: string[];
  selector: string;
  declarations: Record<string, string>;
}

function rulesOf(css: string): Rule[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (from: number, to: number, conditions: string[]) => {
    let head = "";
    for (let i = from; i < to; i++) {
      const c = text[i];
      if (c !== "{") {
        head += c;
        continue;
      }
      let end = i + 1;
      for (let open = 1; open > 0; end++) {
        if (text[end] === "{") open++;
        if (text[end] === "}") open--;
      }
      const prelude = head.trim();
      head = "";
      if (prelude.startsWith("@")) {
        walk(i + 1, end - 1, [...conditions, prelude]);
      } else {
        const declarations: Record<string, string> = {};
        for (const part of text.slice(i + 1, end - 1).split(";")) {
          const colon = part.indexOf(":");
          if (colon > 0)
            declarations[part.slice(0, colon).trim()] = part
              .slice(colon + 1)
              .trim();
        }
        rules.push({ conditions, selector: prelude, declarations });
      }
      i = end - 1;
    }
  };
  walk(0, text.length, []);
  return rules;
}

/** A block of `css` that starts with `head`, braces balanced. */
function blockOf(css: string, head: string): string {
  const start = css.indexOf(head);
  expect(start, head).toBeGreaterThanOrEqual(0);
  let end = css.indexOf("{", start) + 1;
  for (let open = 1; open > 0; end++) {
    if (css[end] === "{") open++;
    if (css[end] === "}") open--;
  }
  return css.slice(start, end);
}

interface Looks {
  /** prefers-reduced-motion: reduce */
  reduce?: boolean;
  raymond?: boolean;
  /** A coarse primary pointer, which no `data-pointer` here overrides. */
  touch?: boolean;
  /** The style an element starts from as it is first drawn, which a transition leaves. */
  starting?: boolean;
}

/** Whether an at-rule around a rule holds under `looks`; the pointer hovers nothing here. */
function holds(condition: string, looks: Looks): boolean {
  if (condition.startsWith("@layer")) return true;
  if (condition === "@media (prefers-reduced-motion: reduce)")
    return looks.reduce === true;
  // Tailwind's own spacing, or none, as a class's `[@media(hover:hover)]:` writes it.
  if (condition.replace(/:\s*/, ": ") === "@media (hover: hover)") return true;
  if (condition === "@media (pointer: coarse)") return looks.touch === true;
  // No `data-pointer` stands above anything here to force a pointer either way.
  if (condition === "@container not style(--orz-pointer: fine)") return true;
  if (condition === "@container style(--orz-pointer: coarse)") return false;
  // Tailwind's fallback for a browser without @property, which every browser here has.
  if (condition.startsWith("@supports ((-webkit-hyphens: none)")) return false;
  if (condition === "@container style(--orz-style: raymond)")
    return looks.raymond === true;
  if (condition === "@starting-style") return looks.starting === true;
  throw new Error(`unread condition: ${condition}`);
}

/**
 * `el.matches(selector)`, reading each `:is(A *)` or `:not(A *)` in it (a `group-` variant's,
 * raymond's `:root`) against the ancestors here: happy-dom matches a descendant combinator inside
 * them as if it were not there.
 */
function matches(el: Element, selector: string): boolean {
  let rest = selector;
  for (;;) {
    const pseudo = /:(is|not)\(/g;
    let found:
      | { from: number; to: number; not: boolean; ancestor: string }
      | undefined;
    for (let m = pseudo.exec(rest); m && !found; m = pseudo.exec(rest)) {
      let end = m.index + m[0].length;
      for (let depth = 1; depth > 0; end++) {
        if (rest[end] === "(") depth++;
        if (rest[end] === ")") depth--;
      }
      const inside = rest.slice(m.index + m[0].length, end - 1);
      if (inside.endsWith(" *"))
        found = {
          from: m.index,
          to: end,
          not: m[1] === "not",
          ancestor: inside.slice(0, -2),
        };
    }
    if (!found) return el.matches(rest);
    let inside = false;
    for (let at = el.parentElement; at; at = at.parentElement)
      if (at.matches(found.ancestor)) inside = true;
    if (inside === found.not) return false;
    rest = rest.slice(0, found.from) + rest.slice(found.to);
  }
}

/** The value the cascade gives `el` for `property`, from the heaviest rule, then the last. */
function cascaded(
  rules: readonly Rule[],
  el: Element,
  property: string,
  looks: Looks = {},
): string | undefined {
  let best: { weight: ReturnType<typeof weigh>; value: string } | undefined;
  for (const rule of rules) {
    const value = rule.declarations[property];
    if (value === undefined) continue;
    if (!rule.conditions.every((c) => holds(c, looks))) continue;
    if (!matches(el, rule.selector)) continue;
    const weight = weigh(rule.selector);
    const heavier =
      best &&
      (weight[0] - best.weight[0] ||
        weight[1] - best.weight[1] ||
        weight[2] - best.weight[2]);
    // Of two that weigh the same, the later in the stylesheet.
    if (heavier === undefined || heavier >= 0) best = { weight, value };
  }
  return best?.value;
}

let rules: Rule[] = [];
let classes = "";
/** The rules of the board's, its card's box's and its copy's classes, which the box reads. */
let boxRules: Rule[] = [];
let boardClasses = "";
let boxClasses = "";
let ghostClasses = "";

beforeAll(async () => {
  render(
    <Board
      columns={[{ id: "todo", items: ["a"] }]}
      onMove={() => {}}
      onSelectedChange={() => {}}
      aria-label="Board"
    >
      <BoardColumn id="todo">
        <BoardCards>
          <BoardCard id="a" data-testid="a">
            <BoardCardLink href="#a">A</BoardCardLink>
            <BoardCardSelect id="a" />
          </BoardCard>
        </BoardCards>
      </BoardColumn>
    </Board>,
  );
  const a = screen.getByTestId("a");
  classes = a.className;
  boardClasses = screen.getByRole("group", { name: "Board" }).className;
  boxClasses =
    a.querySelector("[data-slot=board-card-select]")?.className ?? "";
  // The copy's holder is drawn only under a drag.
  const at = { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse" };
  fireEvent.pointerDown(a, { ...at, clientX: 10, clientY: 10 });
  act(() => {
    window.dispatchEvent(
      new PointerEvent("pointermove", { ...at, clientX: 40, clientY: 40 }),
    );
  });
  ghostClasses =
    document.querySelector("[data-slot=board-ghost]")?.className ?? "";
  cleanup();
  const source = [
    SHADCN,
    blockOf(RAYMOND, "@custom-variant raymond {"),
    blockOf(THEME, "@custom-variant touch {"),
    ...[...THEME.matchAll(/@utility (shadow-[\w-]+) \{/g)].map((m) =>
      blockOf(THEME, m[0]),
    ),
    // Tailwind's own theme, which an app imports, holds it.
    "@theme { --ease-out: cubic-bezier(0, 0, 0.2, 1); }",
    "@tailwind utilities;",
  ].join("\n");
  const compiler = await compile(source, { base: import.meta.dirname });
  rules = rulesOf(compiler.build(classes.split(/\s+/)));
  boxRules = rulesOf(
    compiler.build(
      [boardClasses, boxClasses, ghostClasses].join(" ").split(/\s+/),
    ),
  );
});

afterEach(() => {
  document.body.replaceChildren();
});

/** A card with the board's classes and these attributes, as the copy or as itself. */
function card(...attributes: string[]) {
  const el = document.createElement("li");
  el.className = classes;
  // A tick as React writes it.
  for (const name of attributes)
    el.setAttribute(name, name === "data-selected" ? "true" : "");
  document.body.append(el);
  return el;
}

/** What draws a card's size and depth. */
function look(el: Element, looks?: Looks) {
  const scale = cascaded(rules, el, "scale", looks);
  return {
    scale:
      scale === "var(--tw-scale-x) var(--tw-scale-y)"
        ? cascaded(rules, el, "--tw-scale-x", looks)
        : scale,
    shadow: cascaded(rules, el, "--tw-shadow", looks),
    ring: cascaded(rules, el, "--tw-ring-shadow", looks),
  };
}

// The copy carries what the card had: its tick and whether its details are open.
const KINDS = [
  { kind: "a card", marks: [] },
  { kind: "a ticked card", marks: ["data-selected"] },
  { kind: "the card whose details are open", marks: ["data-current"] },
];

describe("a Board card's copy (UI-492)", () => {
  it.each(KINDS)(
    "floats while held, at 1.02 with the overlay's shadow: $kind",
    ({ marks }) => {
      const held = look(card("data-lifted", "data-held", ...marks));
      expect(held).toEqual({
        ...look(card(...marks)),
        scale: "1.02",
        shadow: "var(--shadow-overlay)",
      });
    },
  );

  it.each(KINDS)(
    "eases back to the card's own size and depth once let go: $kind",
    ({ marks }) => {
      const settling = card("data-lifted", ...marks);
      expect(look(settling)).toEqual(look(card(...marks)));
      expect(cascaded(rules, settling, "transition-property")).toBe(
        "scale,box-shadow,border-color",
      );
    },
  );

  it("is not scaled under reduced motion, nor eased", () => {
    const reduce = { reduce: true };
    expect(look(card("data-lifted", "data-held"), reduce).scale).toBe("100%");
    expect(
      cascaded(rules, card("data-lifted"), "transition-property", reduce),
    ).toBe("none");
  });

  it.each(KINDS)(
    "is the card's raised face under raymond, held or let go: $kind",
    ({ marks }) => {
      const raymond = { raymond: true };
      const own = look(card(...marks), raymond);
      expect(own.shadow).toBe("var(--shadow-raised)");
      expect(look(card("data-lifted", "data-held", ...marks), raymond)).toEqual(
        {
          ...own,
          scale: "100%",
        },
      );
      expect(look(card("data-lifted", ...marks), raymond)).toEqual(own);
      expect(
        cascaded(rules, card("data-lifted"), "transition-property", raymond),
      ).toBe("none");
    },
  );
});

/** A box to tick in a card with these marks, in `parent`. */
function boxIn(parent: Element, marks: readonly string[]) {
  const el = document.createElement("li");
  el.className = classes;
  // What the box reads the card's states by (UI-508), as its classes are; a tick as React
  // writes it, which the copy clones: the box reads `[data-selected=true]`, as the app's build
  // of shadcn's `data-selected:` does.
  el.setAttribute("data-slot", "board-card");
  for (const name of marks)
    el.setAttribute(name, name === "data-selected" ? "true" : "");
  const box = document.createElement("span");
  box.className = boxClasses;
  el.append(box);
  parent.append(el);
  return box;
}

/** The box of a drag's copy with these marks, its holder with `holder`'s. */
function copyBox(marks: readonly string[], holder: readonly string[] = []) {
  const ul = document.createElement("ul");
  ul.className = ghostClasses;
  // What the box reads the holder's states by (UI-505), as its classes are.
  ul.setAttribute("data-slot", "board-ghost");
  for (const name of holder) ul.setAttribute(name, "");
  document.body.append(ul);
  return boxIn(ul, ["data-lifted", ...marks]);
}

/** The box of a card on the board with these marks, the board with `board`'s. */
function boardBox(marks: readonly string[], board: readonly string[] = []) {
  const div = document.createElement("div");
  div.className = boardClasses;
  div.setAttribute("data-slot", "board");
  for (const name of board) div.setAttribute(name, "");
  document.body.append(div);
  return boxIn(div, marks);
}

const shown = (box: Element, looks?: Looks) =>
  cascaded(boxRules, box, "opacity", looks);

// The copy stands out of the board, under no hover: the board marks it with what its box shows
// by, and as the copy glides into place, with what the card it lands as will show it by.
describe("a Board card's box on its copy, let go (UI-493)", () => {
  it("shows while the pointer holds the copy, as on hover", () => {
    expect(shown(copyBox(["data-held", "data-hovered"]))).toBe("100%");
  });

  it("goes in the glide, in the glide's own time, where the card it lands as shows none", () => {
    const box = copyBox([], ["data-settling"]);
    const holder = box.closest("ul") as Element;
    expect(shown(box)).toBe("0%");
    expect(cascaded(boxRules, box, "transition-property")).toBe("opacity");
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = cascaded(boxRules, holder, property);
      expect(glide, property).toBeDefined();
      expect(cascaded(boxRules, box, property), property).toBe(glide);
    }
  });

  it.each([
    { kind: "the pointer rests where it lands", marks: ["data-hovered"] },
    { kind: "the board has ticks", holder: ["data-selecting"] },
    { kind: "the card is ticked", marks: ["data-selected"] },
  ])(
    "stays through the glide where the card it lands as shows it: $kind",
    ({ marks = [], holder = [] }) => {
      expect(shown(copyBox(marks, ["data-settling", ...holder]))).toBe("100%");
    },
  );

  it("stays through the glide on a touch screen, which shows every box", () => {
    expect(shown(copyBox([], ["data-settling"]), { touch: true })).toBe("100%");
  });
});

describe("a Board card's box, landed under the pointer (UI-493)", () => {
  it("shows on a card the board marks hovered, as on the browser's own hover", () => {
    expect(shown(boardBox([]))).toBe("0%");
    expect(shown(boardBox(["data-hovered"]))).toBe("100%");
    expect(shown(boardBox([], ["data-selecting"]))).toBe("100%");
  });
});

// The board takes a tick the app took off on the drop off the copy as it glides (UI-500): its
// ring is a shadow, its edge a colour, and both ease off in the glide's time.
describe("a Board card's copy, its tick taken off as it glides (UI-500)", () => {
  it("eases its ticked edge and ring to the card's own, in the time the copy glides", () => {
    const ticked = card("data-lifted", "data-selected");
    const plain = card("data-lifted");
    expect(look(ticked).ring).not.toBe(look(plain).ring);
    // Its edge is the primary's, a colour of the theme's this build leaves out.
    expect(classes.split(/\s+/)).toContain("data-selected:border-primary");
    for (const el of [ticked, plain])
      expect(cascaded(rules, el, "transition-property")?.split(",")).toEqual(
        expect.arrayContaining(["box-shadow", "border-color"]),
      );
    const holder = document.createElement("ul");
    holder.className = ghostClasses;
    holder.setAttribute("data-settling", "");
    document.body.append(holder);
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = cascaded(boxRules, holder, property);
      expect(glide, property).toBeDefined();
      expect(cascaded(rules, plain, property), property).toBe(glide);
    }
  });

  it("is there at once under reduced motion and raymond, as the copy is", () => {
    for (const looks of [{ reduce: true }, { raymond: true }])
      expect(
        cascaded(rules, card("data-lifted"), "transition-property", looks),
      ).toBe("none");
  });
});

/** A board whose app ticks a, from out of it, as it would on the drop. */
function Ticking() {
  const [selected, setSelected] = useState<string[]>([]);
  return (
    <>
      <button type="button" onClick={() => setSelected(["a"])}>
        tick
      </button>
      <Board
        columns={[{ id: "todo", items: ["a"] }]}
        selected={selected}
        onMove={() => {}}
        onSelectedChange={setSelected}
        aria-label="Board"
      >
        <BoardColumn id="todo">
          <BoardCards>
            <BoardCard id="a" data-testid="a">
              <BoardCardLink href="#a">A</BoardCardLink>
              <BoardCardSelect id="a" />
            </BoardCard>
          </BoardCards>
        </BoardColumn>
      </Board>
    </>
  );
}

// The board gives the copy a tick the app adds as it glides, which happy-dom draws no differently
// whatever the attribute's value: the look it draws is read from the rules an app's build makes,
// where an empty `data-selected` draws an unticked card (UI-509).
describe("a Board card's copy, ticked as it glides (UI-509)", () => {
  it("looks as the ticked card it lands as, its edge, ring and box, by default and under raymond", async () => {
    render(<Ticking />);
    const at = {
      pointerId: 1,
      isPrimary: true,
      button: 0,
      pointerType: "mouse",
    };
    fireEvent.pointerDown(screen.getByTestId("a"), {
      ...at,
      clientX: 10,
      clientY: 10,
    });
    act(() => {
      window.dispatchEvent(
        new PointerEvent("pointermove", { ...at, clientX: 40, clientY: 40 }),
      );
    });
    const ghost = document.querySelector<HTMLElement>(
      "[data-slot=board-ghost]",
    );
    const copy = ghost?.querySelector<HTMLElement>("[data-slot=board-card]");
    if (!ghost || !copy) throw new Error("no copy");
    // It glides, as its classes have it in a browser.
    ghost.style.setProperty("transition-property", "transform");
    ghost.style.setProperty("transition-duration", "150ms");
    await act(async () => {
      window.dispatchEvent(
        new PointerEvent("pointerup", { ...at, clientX: 40, clientY: 40 }),
      );
      await new Promise((done) => requestAnimationFrame(done));
    });
    expect(ghost.hasAttribute("data-settling")).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "tick" }));
    expect(ghost.isConnected).toBe(true);
    // Its edge is the primary's, a colour of the theme's this build leaves out, set by the same
    // variant as its ring.
    expect(look(copy)).toEqual(look(card("data-lifted", "data-selected")));
    expect(look(copy).ring).not.toBe(look(card("data-lifted")).ring);
    // Raymond fills a ticked card with the primary, and writes on it in the primary's ink.
    expect(cascaded(rules, copy, "--foreground", { raymond: true })).toBe(
      "var(--primary-foreground)",
    );
    const box = copy.querySelector("[data-slot=board-card-select]");
    if (!box) throw new Error("no box");
    expect(shown(box)).toBe("100%");
    expect(
      box.querySelector("[role=checkbox]")?.getAttribute("data-state"),
    ).toBe("checked");
  });
});

// A stack's cards besides the grabbed one are drawn where they land as the copy glides into the
// grabbed card's place, and fade in there in the glide's own time (UI-496).
describe("a Board stack's other cards, let down (UI-496)", () => {
  it("fade in where they land, in the time the copy glides", () => {
    const landing = card("data-landing");
    const starting = { starting: true };
    expect(cascaded(rules, landing, "opacity", starting)).toBe("0%");
    expect(cascaded(rules, card(), "opacity", starting)).toBeUndefined();
    // A card's own list, which keeps the fade going once the drag lets the card go: an app that
    // shows the move late starts it late (UI-498).
    const own = cascaded(rules, card(), "transition-property");
    expect(own?.split(",")).toContain("opacity");
    expect(cascaded(rules, landing, "transition-property")).toBe(own);
    const holder = document.createElement("ul");
    holder.className = ghostClasses;
    holder.setAttribute("data-settling", "");
    document.body.append(holder);
    for (const property of [
      "transition-duration",
      "transition-timing-function",
    ]) {
      const glide = cascaded(boxRules, holder, property);
      expect(glide, property).toBeDefined();
      expect(cascaded(rules, landing, property), property).toBe(glide);
    }
  });

  it("are there at once under reduced motion and raymond, as the copy is", () => {
    for (const looks of [{ reduce: true }, { raymond: true }])
      expect(
        cascaded(rules, card("data-landing"), "transition-property", looks),
      ).toBe("none");
  });
});
