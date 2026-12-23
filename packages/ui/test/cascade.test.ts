import { afterEach, describe, expect, it } from "vitest";
import { matches } from "./cascade.ts";

afterEach(() => {
  document.body.replaceChildren();
});

/** The elements of `html` on the page, by id. */
function page(html: string) {
  document.body.innerHTML = html;
  return (id: string) => document.getElementById(id) as HTMLElement;
}

const TREE = `
  <div id="root" class="root">
    <div id="list" class="list">
      <div id="a" class="row"><b id="mark"></b></div>
      <div id="b" class="row"><i id="text">x</i></div>
      <div id="c" class="row last"></div>
    </div>
  </div>`;

describe("matches", () => {
  // Each is read before the change as well: an answer kept from then is what this is about.
  it.each<[string, string, string, string]>([
    ["its own", ".row:not([data-off])[data-on]", "a", "a"],
    ["its parent's", ".list[data-on] > .row", "a", "list"],
    ["an ancestor's above its parent", ".root[data-on] .row", "a", "root"],
    ["one inside :is()", ".row:is(.root[data-on] *)", "a", "root"],
    ["one a :has() looks at", ".row:has([data-on])", "a", "mark"],
    [
      "one a :has() looks at deeper",
      ".root:has(> .list > .row > [data-on])",
      "root",
      "mark",
    ],
    ["the row before's", ".row[data-on] + .row", "b", "a"],
    ["an earlier row's", ".row[data-on] ~ .row", "c", "a"],
    ["one a :has() looks at beside it", ".row:has(+ [data-on])", "a", "b"],
  ])(
    "follows an attribute as it comes and goes: %s",
    (_, selector, on, changed) => {
      const at = page(TREE);
      for (let round = 0; round < 2; round++) {
        expect(matches(at(on), selector)).toBe(false);
        at(changed).setAttribute("data-on", "");
        expect(matches(at(on), selector)).toBe(true);
        at(changed).removeAttribute("data-on");
      }
      expect(matches(at(on), selector)).toBe(false);
    },
  );

  it("follows a row moved, and one filled", () => {
    const at = page(TREE);
    expect(matches(at("a"), ".row:first-child")).toBe(true);
    expect(matches(at("c"), ".row:empty")).toBe(true);
    at("list").append(at("a"));
    at("c").append("text");
    expect(matches(at("a"), ".row:first-child")).toBe(false);
    expect(matches(at("a"), ".row:last-child:nth-child(3)")).toBe(true);
    expect(matches(at("c"), ".row:empty")).toBe(false);
  });

  it("reads all of a compound, whatever stands between its parentheses", () => {
    const at = page(TREE);
    const selector = ":where(.row)[data-on]:not(.last):not([data-off])";
    expect(matches(at("a"), selector)).toBe(false);
    at("a").setAttribute("data-on", "");
    expect(matches(at("a"), selector)).toBe(true);
    at("a").setAttribute("data-off", "");
    expect(matches(at("a"), selector)).toBe(false);
  });

  it.each<[string, string[]]>([
    [".row", ["a", "b", "c"]],
    ["div.row, #mark", ["a", "b", "c", "mark"]],
    [".row:not(.last, :has(i))", ["a"]],
    [".row:not(.root > .list > :first-child)", ["b", "c"]],
    [".row:nth-child(odd)", ["a", "c"]],
    [".row:nth-child(-n + 2)", ["a", "b"]],
    [".row:nth-child(2)", ["b"]],
    [".list > * + *", ["b", "c"]],
    [":is(.root, .list) > :is(b, .row:has(> b))", ["a"]],
    ['[class~="last"]', ["c"]],
    ["[class*='as'][id=c]", ["c"]],
    ['[class^="ROW" i]:not([class$="last"])', ["a", "b"]],
    [":root .row:only-child", []],
    [".row::before", []],
  ])("reads %s", (selector, ids) => {
    page(TREE);
    const found = [...document.body.querySelectorAll("[id]")]
      .filter((el) => matches(el, selector))
      .map((el) => el.id);
    expect(found.sort()).toEqual([...ids].sort());
  });

  it("reads a class name as CSS escapes it", () => {
    const at = page(`<p id="p" class="hover:[&_a]:p-1.5 2xl"></p>`);
    expect(matches(at("p"), ".hover\\:\\[\\&_a\\]\\:p-1\\.5.\\32 xl")).toBe(
      true,
    );
    expect(matches(at("p"), ".hover\\:p-1")).toBe(false);
  });

  it("takes a state from the attribute a test sets for it", () => {
    const at = page(TREE);
    expect(matches(at("a"), ".row:hover:not(:active)")).toBe(false);
    at("a").setAttribute("data-hover", "");
    expect(matches(at("a"), ".row:hover:not(:active)")).toBe(true);
  });

  it("throws on what it cannot read, rather than answer no", () => {
    const at = page(TREE);
    expect(() => matches(at("a"), ".row:target")).toThrow(
      "unread pseudo-class",
    );
    expect(() => matches(at("a"), ".row:lang(en)")).toThrow(
      "unread pseudo-class",
    );
    expect(() => matches(at("a"), "> .row")).toThrow("unread selector");
  });
});
