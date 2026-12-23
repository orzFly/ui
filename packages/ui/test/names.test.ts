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
import { lookIn, namesIn, partsIn } from "../src/names/shape.ts";
import * as sibling from "./fixtures/contract/contract.ts";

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

/**
 * Every value of a part's dimensions beside every value of each other one, the rest at their
 * defaults, and each dimension without a default also left out. Not every combination: a Pane has
 * 31,104, seconds of work, and a dimension's class can only be mistaken for one other's.
 */
function combinations(part: PartName): Record<string, string | undefined>[] {
  const each = dimensionsOf(part).map(
    ([dimension, { values, default: fallback }]) =>
      (fallback === undefined ? [undefined, ...values] : values).map(
        (value) => ({ [dimension]: value }),
      ),
  );
  if (each.length < 2) return each[0] ?? [{}];
  return each.flatMap((one, i) =>
    each
      .slice(i + 1)
      .flatMap((other) =>
        one.flatMap((a) => other.map((b) => ({ ...a, ...b }))),
      ),
  );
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
    "read back every pair of %s's values",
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

  it("write a data-slot in dev and tests, and none in a build with short names", () => {
    const written = kind === "readable" ? "code-editor" : undefined;
    expect(names.slotOf("code-editor")).toBe(written);
    const el = element("");
    names.setSlot(el, "code-editor");
    expect(el.dataset.slot).toBe(written);
    expect(el.hasAttribute("data-slot")).toBe(kind === "readable");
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

describe("another contract's names", () => {
  it("are worked out from it alone", () => {
    expect(namesIn(sibling.CONTRACT)).toEqual([
      "orz-gauge",
      "orz-gauge--tone-calm",
      "orz-gauge--tone-loud",
      "orz-gauge--side-start",
      "orz-gauge--side-end",
      "orz-gauge-mark",
      "orz-dial",
    ]);
    expect(lookIn(sibling, "gauge-mark")).toBe("gauge");
    expect(lookIn(sibling, "dial")).toBe("dial");
    expect(partsIn(sibling, "gauge")).toEqual(["gauge", "gauge-mark"]);
  });

  describe.each([
    ["readable", readable, (name: string) => name],
    ["hashed", hashed, shortName],
  ])("in a %s build", (kind, build, spelt) => {
    const names = build.namesOf(sibling.CONTRACT);
    const element = (classes: string) => {
      const el = document.createElement("div");
      el.className = classes;
      return el;
    };

    it("are spelt as @orz/ui's own are", () => {
      expect(names.cls("orz-gauge--side-end")).toBe(
        spelt("orz-gauge--side-end"),
      );
      expect(names.sel("orz-dial")).toBe(`.${spelt("orz-dial")}`);
      expect(names.partClass("gauge", { side: "start" })).toBe(
        ["orz-gauge", "orz-gauge--tone-calm", "orz-gauge--side-start"]
          .map(spelt)
          .join(" "),
      );
      expect(names.partClass("gauge-mark")).toBe(spelt("orz-gauge-mark"));
    });

    it("read a part's dimensions back", () => {
      const el = element(names.partClass("gauge", { tone: "loud" }));
      expect(names.readPart(el, "gauge")).toEqual({ tone: "loud" });
      expect(names.readPart(el, "dial")).toBeNull();
      expect(() =>
        names.readPart(element(names.cls("orz-gauge")), "gauge"),
      ).toThrow("orz-gauge carries no tone");
    });

    it("refuse a part the contract does not hold", () => {
      const part = "dail" as never;
      const refusal = "orz-dail is not in this contract";
      expect(() => names.partClass(part)).toThrow(refusal);
      expect(() => names.readPart(element("orz-dial"), part)).toThrow(refusal);
    });

    it("refuse a name the contract does not hold, where the build shortens it", () => {
      // @orz/ui's own, which this contract does not name.
      const other = () => names.cls("orz-button" as never);
      if (kind === "hashed")
        expect(other).toThrow("orz-button is not in this contract");
      else expect(other()).toBe("orz-button");
    });
  });

  it("are typed by it", () => {
    const names = readable.namesOf(sibling.CONTRACT);
    names.partClass("gauge", { tone: "loud", side: null });
    // @ts-expect-error: not a value of the dimension
    names.partClass("gauge", { tone: "quiet" });
    // @ts-expect-error: not a part of this contract
    expect(() => names.partClass("button")).toThrow();
    // @ts-expect-error: not a class of this contract
    names.cls("orz-gauge--tone-quiet");
    const state = names.readPart(document.createElement("i"), "gauge");
    const tone: "calm" | "loud" | undefined = state?.tone;
    // @ts-expect-error: a dimension without a default may be absent
    const side: "start" | "end" = state?.side;
    expect([tone, side]).toEqual([undefined, undefined]);
  });
});
