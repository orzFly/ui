import { describe, expect, it } from "vitest";
import {
  CONTRACT,
  dimensionsOf,
  NAMES,
  type PartName,
} from "../src/contract.ts";
import { collisions, shortName } from "../src/names/hash.ts";
import * as hashed from "../src/names/hashed.ts";
import * as readable from "../src/names/readable.ts";

describe("shortName", () => {
  it("gives the names their pinned short names", () => {
    expect(shortName("orz-button")).toBe("XXfZR");
    expect(shortName("orz-button--variant-default")).toBe("O9dGG");
    expect(shortName("orz-button--size-default")).toBe("EJcvo");
    expect(shortName("orz-button--intent-danger")).toBe("TeyPm");
    expect(shortName("orz-button-group")).toBe("PQYCC");
  });

  it("gives every name in the contract a capital and four of 0-9a-zA-Z, none twice", () => {
    expect(new Set(NAMES).size).toBe(NAMES.length);
    for (const name of NAMES)
      expect(shortName(name)).toMatch(/^[A-Z][0-9a-zA-Z]{4}$/);
    expect(new Set(NAMES.map(shortName)).size).toBe(NAMES.length);
    expect(collisions(NAMES)).toEqual([]);
  });

  it("reports two names a hash gives one short name", () => {
    const fake = (name: string) =>
      name === "orz-button--size-xs"
        ? shortName("orz-button")
        : shortName(name);
    expect(collisions(NAMES, fake)).toEqual([
      ["orz-button", "orz-button--size-xs"],
    ]);
  });
});

/** Every combination of a part's values, each dimension without a default also left out. */
function combinations(part: PartName): Record<string, string | undefined>[] {
  let out: Record<string, string | undefined>[] = [{}];
  for (const [dimension, { values, default: fallback }] of dimensionsOf(part)) {
    const choices = fallback === undefined ? [undefined, ...values] : values;
    out = out.flatMap((combo) =>
      choices.map((value) => ({ ...combo, [dimension]: value })),
    );
  }
  return out;
}

describe.each([
  ["readable", readable],
  ["hashed", hashed],
])("the %s names", (kind, names) => {
  const element = (classes: string) => {
    const el = document.createElement("button");
    el.className = classes;
    return el;
  };

  it("spell a name as the build does", () => {
    expect(names.cls("orz-button")).toBe(
      kind === "readable" ? "orz-button" : "XXfZR",
    );
    expect(names.sel("orz-button-group")).toBe(
      kind === "readable" ? ".orz-button-group" : ".PQYCC",
    );
  });

  it("write the part's class and one per dimension, defaults included", () => {
    expect(
      names.partClass("button", { variant: "ghost", size: "icon-xs" }),
    ).toBe(
      ["orz-button", "orz-button--variant-ghost", "orz-button--size-icon-xs"]
        .map((name) => names.cls(name as never))
        .join(" "),
    );
    expect(names.partClass("button").split(" ")).toEqual(
      [
        "orz-button",
        "orz-button--variant-default",
        "orz-button--size-default",
      ].map((name) => names.cls(name as never)),
    );
  });

  it.each(Object.keys(CONTRACT) as PartName[])(
    "read back every combination of %s's values",
    (part) => {
      for (const combo of combinations(part)) {
        const el = element(names.partClass(part, combo as never));
        const expected = Object.fromEntries(
          dimensionsOf(part).flatMap(([dimension, { default: fallback }]) => {
            const value = combo[dimension] ?? fallback;
            return value === undefined ? [] : [[dimension, value]];
          }),
        );
        expect(names.readPart(el, part)).toEqual(expected);
      }
    },
  );

  it("read nothing off an element without the part's class", () => {
    expect(names.readPart(element("rounded"), "button")).toBeNull();
  });

  it("throw when a dimension with a default carries no value", () => {
    const el = element(
      [names.cls("orz-button"), names.cls("orz-button--variant-ghost")].join(
        " ",
      ),
    );
    expect(() => names.readPart(el, "button")).toThrow(/carries no size/);
  });
});
