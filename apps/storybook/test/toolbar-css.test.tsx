// @vitest-environment happy-dom
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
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

let rules: Rule[] = [];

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
        /inset:\s*auto 0 var\(--menu-sheet-bottom,\s*0px\) 0\s*!important/,
      );
      expect(declaredOn(wrapper, true)).toMatch(
        /background-color:\s*var\(--color-scrim\)/,
      );
    });
    expect(opened).toContain("popover-content");
    if (slot === "ui") expect(opened).toContain("dropdown-menu-content");
  },
);
