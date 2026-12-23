// @vitest-environment happy-dom
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { act } from "react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import {
  mountToolbar,
  open,
  popupOf,
  pressEscape,
  triggersIn,
  unmountToolbar,
} from "./toolbar.ts";

interface Rule {
  selector: string;
  body: string;
}

/** Every style rule of plain CSS, those inside at-rules too. */
function rulesOf(css: string): Rule[] {
  return [
    ...css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{};]+)\{([^{}]*)\}/g),
  ].map(([, selector, body]) => ({ selector: selector.trim(), body }));
}

/** The class names a selector, or a stylesheet's source, spells. */
const classesIn = (selector: string): string[] =>
  [...selector.matchAll(/\.((?:\\.|[\w-])+)/g)].map(([, name]) =>
    name.replace(/\\(.)/g, "$1"),
  );

const LOOKS = join(import.meta.dirname, "../../../packages/ui/src/css");
/** The part classes some look draws. The contract names others, which mean "the default". */
const drawn = new Set(
  readdirSync(LOOKS)
    .filter((file) => file.endsWith(".css"))
    .flatMap((file) =>
      classesIn(
        readFileSync(join(LOOKS, file), "utf8").replace(
          /\/\*[\s\S]*?\*\//g,
          "",
        ),
      ),
    ),
);

let rules: Rule[] = [];
let ruled = new Set<string>();

beforeAll(() => {
  // The stylesheet the manager loads, built as main.ts builds it. By Node: Vite and Tailwind do
  // not run where `URL` is happy-dom's. Into a directory of its own, so a Storybook running from
  // this tree keeps the one it serves.
  const entry = execFileSync(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      `const { buildToolbar } = await import(${JSON.stringify(join(import.meta.dirname, "../.storybook/toolbar/build.ts"))});
      process.stdout.write(await buildToolbar("TEST"));`,
    ],
    { encoding: "utf8" },
  );
  rules = rulesOf(
    readFileSync(join(dirname(entry), "dist/island.css"), "utf8"),
  );
  ruled = new Set(rules.flatMap(({ selector }) => classesIn(selector)));
}, 60_000);

afterEach(() => {
  unmountToolbar();
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A phone: no fine pointer, narrower than any breakpoint. */
const asPhone = () =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: !/pointer: fine|hover: hover|min-width/.test(query),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));

/** Opens the toolbar's menu for `slot` and each popup under it, reading the page after each. */
async function visitAll(
  slot: "ui" | "terminal",
  read: (popup: HTMLElement) => void,
) {
  const { trigger } = mountToolbar(slot);
  async function visit(from: HTMLElement) {
    await open(from);
    const popup = popupOf(from);
    if (!popup) throw new Error(`${from.ariaLabel} opened nothing`);
    read(popup);
    for (const next of triggersIn(popup)) await visit(next);
    const box = popup.querySelector("input");
    if (box) {
      // What the menu draws once nothing matches.
      await act(async () => {
        const { set } =
          Object.getOwnPropertyDescriptor(
            HTMLInputElement.prototype,
            "value",
          ) ?? {};
        set?.call(box, "no theme is called this");
        box.dispatchEvent(new Event("input", { bubbles: true }));
      });
      read(popup);
    }
    await pressEscape();
  }
  await visit(trigger);
}

const cases = (["pointer", "phone"] as const).flatMap((device) =>
  (["ui", "terminal"] as const).map((slot) => ({ device, slot })),
);

it.each(cases)(
  "has a rule for every class the $slot menu draws with, on a $device",
  async ({ device, slot }) => {
    if (device === "phone") asPhone();
    // Rows of their own, with an edit mark: what the preview's editor saved, which the toolbar's
    // store reads.
    localStorage.setItem(
      "orz-storybook-theme-custom",
      JSON.stringify([
        {
          id: "custom-paper",
          label: "Paper",
          light: { base: { theme: "solarized" } },
        },
      ]),
    );
    const missing = new Map<string, string>();
    let read = 0;
    let custom = false;
    await visitAll(slot, (popup) => {
      custom ||= popup.textContent?.includes("Paper") ?? false;
      for (const el of document.querySelectorAll(
        "[data-orz-toolbar] *, [data-orz-toolbar-layer] *",
      ))
        for (const name of el.classList) {
          read++;
          // An icon's name, which lucide writes on it and nothing styles.
          if (/^lucide(-|$)/.test(name) || ruled.has(name)) continue;
          if (name.startsWith("orz-") && !drawn.has(name)) continue;
          missing.set(
            name,
            el.closest("[data-slot]")?.getAttribute("data-slot") ?? el.tagName,
          );
        }
    });
    expect(read).toBeGreaterThan(100);
    expect(custom).toBe(true);
    expect(Object.fromEntries(missing)).toEqual({});
  },
);

/** What the rules for the wrapper Radix places a popup in declare on this one, or on its scrim. */
const declaredOn = (wrapper: Element, before = false): string =>
  rules
    .filter(({ selector }) => {
      if (!selector.startsWith("[data-radix-popper-content-wrapper]"))
        return false;
      const [of, pseudo] = selector.split(/::?(?=before$)/);
      return (pseudo !== undefined) === before && wrapper.matches(of);
    })
    .map(({ body }) => body)
    .join("\n");

it.each(["ui", "terminal"] as const)(
  "lays the %s menu, and each menu opened from it, along a phone's bottom edge over a scrim",
  async (slot) => {
    asPhone();
    const opened: (string | null)[] = [];
    await visitAll(slot, (popup) => {
      opened.push(popup.getAttribute("data-slot"));
      expect(popup.getAttribute("data-form")).toBe("sheet");
      const wrapper = popup.parentElement as HTMLElement;
      // Over the place Radix writes inline on the wrapper.
      const own = declaredOn(wrapper);
      expect(own).toMatch(/transform:\s*none\s*!important/);
      expect(own).toMatch(
        /inset:\s*auto 0 var\(--orz-menu-sheet-bottom,\s*0px\) 0\s*!important/,
      );
      expect(declaredOn(wrapper, true)).toMatch(
        /background-color:\s*var\(--orz-color-scrim\)/,
      );
    });
    expect(opened).toContain("popover-content");
    if (slot === "ui") expect(opened).toContain("dropdown-menu-content");
  },
);

it("takes Storybook's reset back from everything the menus draw", async () => {
  const back = rules.filter(({ body }) => /\ball:\s*revert-layer/.test(body));
  expect(back).toHaveLength(1);
  await visitAll("ui", (popup) => {
    for (const el of [popup, ...popup.querySelectorAll("*")])
      expect(el.matches(back[0].selector), el.outerHTML.slice(0, 80)).toBe(
        true,
      );
  });
});

it("has no rule for the class of Storybook's sidebar", () => {
  expect(ruled.has("container")).toBe(false);
});
