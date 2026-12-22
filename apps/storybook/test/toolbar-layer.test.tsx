// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { act } from "react";
import { afterEach, expect, it } from "vitest";
import {
  createToolbar,
  defaultThemeId,
  LAYER,
  type ToolHandle,
} from "../.storybook/toolbar/island.tsx";
import { islandCss, SCOPE } from "../.storybook/toolbar/island-css.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let cleanup = () => {};
afterEach(() => cleanup());

function mountToolbar() {
  const toolbar = createToolbar({
    ui: { theme: defaultThemeId, mode: "system" },
  });
  const host = document.createElement("span");
  host.setAttribute("data-orz-toolbar", "");
  document.body.append(host);
  let handle: ToolHandle | undefined;
  act(() => {
    handle = toolbar.mount(host, "ui", toolbar.store, () => {});
  });
  const layer = document.querySelector<HTMLElement>(`[${LAYER}]`);
  if (!layer) throw new Error("no layer");
  cleanup = () => {
    act(() => handle?.unmount());
    host.remove();
    layer.remove();
  };
  return { host, layer };
}

/** Opens a popup as a pointer does: a menu on the press, a popover on the click. */
const open = (trigger: HTMLElement) =>
  act(async () => {
    trigger.dispatchEvent(
      new PointerEvent("pointerdown", {
        bubbles: true,
        cancelable: true,
        button: 0,
        pointerType: "mouse",
      }),
    );
    trigger.click();
  });

const pressEscape = () =>
  act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });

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
        new RegExp(`\\.orz-${slot}(?![\\w-])`).test(selector),
      )
      .flatMap(([, , body]) => /\bz-index:\s*(-?\d+)/.exec(body)?.[1] ?? []),
  );
  // One value in every form, or this test cannot say which the popup takes.
  expect([...values], `z-index of ${slot}`).toHaveLength(1);
  return Number([...values][0]);
}

/** The child of `layer` that holds `el`: the wrapper a popup's portal put there. */
function placeIn(layer: HTMLElement, el: Element): Element {
  let at = el;
  while (at.parentElement !== layer) {
    if (at.parentElement === null) throw new Error("outside the layer");
    at = at.parentElement;
  }
  return at;
}

it("portals every popup the toolbar's menu opens into the layer, each after the one it opened from", async () => {
  const { host, layer } = mountToolbar();
  const opened: string[] = [];
  /**
   * Opens `trigger`, holds its popup to the layer, then each popup opened from inside that one, a
   * submenu included, so a popup added to ThemeMenu later is held to it too.
   */
  async function visit(trigger: HTMLElement, from: Element | null) {
    const name = trigger.getAttribute("aria-label") ?? trigger.textContent;
    await open(trigger);
    const id = trigger.getAttribute("aria-controls");
    const popup = id === null ? null : document.getElementById(id);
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
      // At one z-index, the later one is drawn over the earlier.
      const order = [...layer.children];
      const over = zIndexOf(popup) - zIndexOf(from);
      expect(
        over ||
          order.indexOf(placeIn(layer, popup)) -
            order.indexOf(placeIn(layer, from)),
        `${name} is drawn over the popup it opened from`,
      ).toBeGreaterThan(0);
    }
    for (const next of popup.querySelectorAll<HTMLElement>(
      "[aria-haspopup]:not(:disabled, [aria-disabled=true])",
    )) {
      // The filter box's popup is the list below it, already in this one.
      const list = next.getAttribute("aria-controls");
      if (list && popup.contains(document.getElementById(list))) continue;
      await visit(next, popup);
    }
    await pressEscape();
  }
  const trigger = host.querySelector<HTMLElement>("button");
  if (!trigger) throw new Error("no trigger");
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
