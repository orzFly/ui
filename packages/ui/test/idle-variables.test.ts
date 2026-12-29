import postcss, { type Declaration } from "postcss";
import selectorParser from "postcss-selector-parser";
import { describe, expect, it } from "vitest";
import { CONTRACTS } from "../../../scripts/contracts.ts";
import { flatSelector, landsOn } from "../src/vite/selectors.ts";
import { compiledLooks } from "./compile-looks.ts";

// Tailwind draws a ring, a shadow or a gradient by variables that one more declaration reads. An
// `@apply` may leave the variable alone, with nothing that reads it: `ring-lip` is no width but the
// colour named `lip`, so `ring-lip ring-(--orz-background)` came to a colour for a ring nobody had
// drawn, and what was to hide the rows under a held filter hid none of them (UI-753). It throws
// nothing, and the class reads as if it did its work.

const looks = compiledLooks(CONTRACTS.map((contract) => contract.package));

/** What Tailwind writes beside the property it is for, for another class to read that may not be there. */
const BESIDE: Readonly<Record<string, string>> = {
  "--tw-font-weight": "font-weight",
  "--tw-leading": "line-height",
  "--tw-outline-style": "outline-style",
  "--tw-duration": "transition-duration",
  "--tw-scale-z": "scale",
  // `shadow-raised` is a shadow, and a colour's name as well.
  "--tw-shadow-color": "--tw-shadow",
};

/** A part drawn on another's element, whose own look reads what it sets. */
const DRAWN_ON: Readonly<Record<string, string>> = {
  "toolbar-search-input": "input",
};

interface Rule {
  file: string;
  selector: string;
  /** The parts it lands on, a pseudo-element apart from its part, as a variable does not reach one. */
  on: string[];
  declarations: Declaration[];
}

const PSEUDO = /::?(before|after|placeholder|backdrop)\b/;

function rulesIn(file: string, css: string): Rule[] {
  const found: Rule[] = [];
  postcss.parse(css).walkRules((rule) => {
    if (rule.parent?.type === "atrule" && "name" in rule.parent)
      if (/keyframes$/.test(String(rule.parent.name))) return;
    const selector = flatSelector(rule);
    const on = new Set<string>();
    selectorParser((root) => {
      root.each((one) => {
        const [, pseudo] = PSEUDO.exec(String(one)) ?? [];
        for (const part of landsOn(one))
          for (const host of [part, DRAWN_ON[part] ?? part])
            on.add(pseudo ? `${host}::${pseudo}` : host);
      });
    }).processSync(selector);
    const declarations = rule.nodes.filter((node) => node.type === "decl");
    found.push({ file, selector, on: [...on], declarations });
  });
  return found;
}

const read = (value: string) =>
  [...value.matchAll(/var\(\s*(--tw-[\w-]+)/g)].map(([, name = ""]) => name);

/** The variables of Tailwind's a rule sets that nothing reads, on any part it lands on. */
function idle(files: Iterable<readonly [file: string, css: string]>): string[] {
  const all = [...files];
  const rules = all.flatMap(([file, css]) => rulesIn(file, css));
  const animated = new Set<string>();
  for (const [, css] of all)
    postcss.parse(css).walkAtRules(/keyframes$/, (frames) => {
      frames.walkDecls(({ value }) => {
        for (const name of read(value)) animated.add(name);
      });
    });

  // From what a property reads on a part, to what those variables read there in turn.
  const reached = new Map<string, Set<string>>();
  const mark = (on: string[], value: string) => {
    let isNew = false;
    for (const part of on) {
      const names = reached.get(part) ?? new Set();
      reached.set(part, names);
      for (const name of read(value)) {
        isNew ||= !names.has(name);
        names.add(name);
      }
    }
    return isNew;
  };
  const isRead = (on: string[], name: string) =>
    animated.has(name) || on.some((part) => reached.get(part)?.has(name));
  for (let isNew = true; isNew; ) {
    isNew = false;
    for (const { on, declarations } of rules)
      for (const { prop, value } of declarations)
        if (!prop.startsWith("--tw-") || isRead(on, prop))
          isNew = mark(on, value) || isNew;
  }

  const said = new Map<string, Set<string>>();
  for (const { file, selector, declarations } of rules) {
    const key = `${file} ${selector}`;
    const props = said.get(key) ?? new Set();
    said.set(key, props);
    for (const { prop } of declarations) props.add(prop);
  }
  return rules.flatMap(({ file, selector, on, declarations }) =>
    declarations
      .filter(
        ({ prop }) =>
          prop.startsWith("--tw-") &&
          on.length > 0 &&
          !isRead(on, prop) &&
          !said.get(`${file} ${selector}`)?.has(BESIDE[prop] ?? ""),
      )
      .map(({ prop, value }) => `${file}: ${selector} { ${prop}: ${value} }`),
  );
}

describe("a variable of Tailwind's that a look sets", () => {
  it("is read by something on the part, or it draws nothing", () => {
    expect(idle([...looks].map(([{ file }, css]) => [file, css]))).toEqual([]);
  });

  it("is found where a class is taken for a colour with nothing to colour", () => {
    const ring = ".orz-x { box-shadow: var(--tw-ring-shadow) } .orz-x[data-on]";
    expect(idle([["x.css", `${ring} { --tw-ring-color: red }`]])).toHaveLength(
      1,
    );
    // With a width there is a ring, and it reads the colour.
    const drawn = `${ring} { --tw-ring-color: red; --tw-ring-shadow: 0 0 0 5px var(--tw-ring-color) }`;
    expect(idle([["x.css", drawn]])).toEqual([]);
    // On what stands before a part, the part's own shadow reads nothing.
    expect(
      idle([["x.css", drawn.replace("[data-on]", "::before")]]),
    ).toHaveLength(2);
  });
});
