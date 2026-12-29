// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { LAYER } from "../.storybook/toolbar/island.tsx";
import { islandCss, SCOPE } from "../.storybook/toolbar/island-css.ts";
import {
  mountToolbar,
  open,
  popupOf,
  pressEscape,
  triggersIn,
  unmountToolbar,
} from "./toolbar.ts";

afterEach(unmountToolbar);

const LOOKS = join(import.meta.dirname, "../../../packages/ui/src/css");
const bases = readdirSync(LOOKS)
  .filter((file) => file.endsWith(".base.css"))
  .map((file) =>
    readFileSync(join(LOOKS, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, ""),
  )
  .join("\n");

/** The z-index a popup's look gives it, which Radix copies onto its wrapper in the layer. */
function zIndexOf(popup: Element): number {
  const slot = popup.getAttribute("data-slot");
  const values = new Set(
    [...bases.matchAll(/([^{};]+)\{([^{}]*)/g)]
      .filter(([, selector]) =>
        // The popup's own rule, not one for what stands in it: it ends a selector.
        new RegExp(`\\.orz-${slot}(?![\\w-])[^\\s>+~,]*\\s*(?:,|$)`).test(
          selector,
        ),
      )
      .flatMap(([, , body]) => /\bz-index:\s*(-?\d+)/.exec(body)?.[1] ?? []),
  );
  // One value in every form, or this test cannot say which the popup takes.
  expect([...values], `z-index of ${slot}`).toHaveLength(1);
  return Number([...values][0]);
}

it("portals every popup the toolbar's menu opens into the layer, each after the one it opened from", async () => {
  const { host, layer, trigger } = mountToolbar();
  const opened: string[] = [];
  /**
   * Opens `trigger`, holds its popup to the layer, then each popup opened from inside that one, a
   * submenu included, so a popup added to ThemeMenu later is held to it too.
   */
  async function visit(trigger: HTMLElement, from: Element | null) {
    const name = trigger.getAttribute("aria-label") ?? trigger.textContent;
    await open(trigger);
    const popup = popupOf(trigger);
    expect(popup, `${name} opens a popup`).not.toBeNull();
    if (!popup) return;
    opened.push(String(name));
    // Nothing portals beside the layer, where the island lifts nothing. Radix's focus guards,
    // which draw nothing, take the ends of <body>.
    expect(
      [...document.body.children].filter(
        (el) =>
          el !== host &&
          el !== layer &&
          !el.hasAttribute("data-radix-focus-guard"),
      ),
      name ?? undefined,
    ).toEqual([]);
    expect(layer.contains(popup), name ?? undefined).toBe(true);
    // The island's base rules reach it.
    expect(popup.closest(SCOPE), name ?? undefined).toBe(layer);
    if (from !== null) {
      // At one z-index, the later one in the document is drawn over the earlier: neither the layer
      // nor the element a ThemeMenu holds its popups in stacks one apart from another.
      const over = zIndexOf(popup) - zIndexOf(from);
      const isLater =
        from.compareDocumentPosition(popup) & Node.DOCUMENT_POSITION_FOLLOWING;
      expect(
        over || (isLater ? 1 : -1),
        `${name} is drawn over the popup it opened from`,
      ).toBeGreaterThan(0);
    }
    for (const next of triggersIn(popup)) await visit(next, popup);
    await pressEscape();
  }
  await visit(trigger, null);
  // The ▾ at the end of the mode row, whose menu fell under the theme menu (UI-539).
  expect(opened).toContain("Mode options");
});

it("stacks nothing but the layer, over Storybook's sidebar resize handle", () => {
  const css = islandCss().replace(/\/\*[\s\S]*?\*\//g, "");
  const stacked = [
    ...css.matchAll(/([^{};]+)\{[^{}]*?\bz-index:\s*([^;}]+)/g),
  ].map(([, selector, value]) => ({
    selector: selector.trim(),
    value: value.trim(),
  }));
  // An overlay lifted on its own goes over the overlays opened from it.
  expect(stacked.map(({ selector }) => selector)).toEqual([`[${LAYER}]`]);
  // The handle is at 100 in Storybook's manager.
  expect(Number(stacked[0].value)).toBeGreaterThan(100);
});
