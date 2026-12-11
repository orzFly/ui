import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { compile } from "tailwindcss";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import {
  Board,
  BoardCard,
  BoardCardLink,
  BoardCards,
  BoardColumn,
} from "../src/components/board.tsx";
import { weigh } from "./icon-size.ts";

// The copy a drag holds is a card with the card's own classes: held, it floats; let go, it eases
// back to the card's look as it glides into place, and the card that replaces it must look the
// same (UI-492). A rule written for one of these that loses the cascade draws nothing and says
// nothing, as the settle's `scale-100` once did. happy-dom computes no styles, so the classes are
// compiled as an app compiles them and the cascade is read here: the heaviest rule that holds,
// the last of those.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's class.
const read = (path: string) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");
const THEME = read("theme.css");
const RAYMOND = read("styles/raymond.css");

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
}

/** Whether an at-rule around a rule holds under `looks`; the pointer hovers nothing here. */
function holds(condition: string, looks: Looks): boolean {
  if (condition.startsWith("@layer")) return true;
  if (condition === "@media (prefers-reduced-motion: reduce)")
    return looks.reduce === true;
  if (condition === "@media (hover: hover)") return true;
  // Tailwind's fallback for a browser without @property, which every browser here has.
  if (condition.startsWith("@supports ((-webkit-hyphens: none)")) return false;
  if (condition === "@container style(--orz-style: raymond)")
    return looks.raymond === true;
  throw new Error(`unread condition: ${condition}`);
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
    // raymond's `:is(:root *)` holds for any element on the page; happy-dom misreads it.
    if (!el.matches(rule.selector.replace(":is(:root *)", ""))) continue;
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

beforeAll(async () => {
  render(
    <Board columns={[{ id: "todo", items: ["a"] }]} onMove={() => {}}>
      <BoardColumn id="todo">
        <BoardCards>
          <BoardCard id="a" data-testid="a">
            <BoardCardLink href="#a">A</BoardCardLink>
          </BoardCard>
        </BoardCards>
      </BoardColumn>
    </Board>,
  );
  classes = screen.getByTestId("a").className;
  cleanup();
  const source = [
    blockOf(RAYMOND, "@custom-variant raymond {"),
    ...[...THEME.matchAll(/@utility (shadow-[\w-]+) \{/g)].map((m) =>
      blockOf(THEME, m[0]),
    ),
    "@tailwind utilities;",
  ].join("\n");
  const compiler = await compile(source, { base: import.meta.dirname });
  rules = rulesOf(compiler.build(classes.split(/\s+/)));
});

afterEach(() => {
  document.body.replaceChildren();
});

/** A card with the board's classes and these attributes, as the copy or as itself. */
function card(...attributes: string[]) {
  const el = document.createElement("li");
  el.className = classes;
  for (const name of attributes) el.setAttribute(name, "");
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
        "scale,box-shadow",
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
