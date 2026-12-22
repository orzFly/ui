import { act } from "react";
import {
  createToolbar,
  defaultThemeId,
  LAYER,
  type ToolHandle,
} from "../.storybook/toolbar/island.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let cleanup = () => {};
export const unmountToolbar = () => cleanup();

/** Mounts the toolbar's menu for `slot`, as manager.ts does. */
export function mountToolbar(slot: "ui" | "terminal" = "ui") {
  const toolbar = createToolbar({
    ui: { theme: defaultThemeId, mode: "system" },
  });
  const host = document.createElement("span");
  host.setAttribute("data-orz-toolbar", "");
  document.body.append(host);
  let handle: ToolHandle | undefined;
  act(() => {
    handle = toolbar.mount(host, slot, toolbar.store, () => {});
  });
  const layer = document.querySelector<HTMLElement>(`[${LAYER}]`);
  if (!layer) throw new Error("no layer");
  cleanup = () => {
    cleanup = () => {};
    act(() => handle?.unmount());
    host.remove();
    layer.remove();
  };
  const trigger = host.querySelector<HTMLElement>("button");
  if (!trigger) throw new Error("no trigger");
  return { host, layer, trigger };
}

/** Opens a popup as a pointer does: a menu on the press, a popover on the click. */
export const open = (trigger: HTMLElement) =>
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

export const pressEscape = () =>
  act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });

/** The popup `trigger` has open. */
export function popupOf(trigger: HTMLElement): HTMLElement | null {
  const id = trigger.getAttribute("aria-controls");
  return id === null ? null : document.getElementById(id);
}

/** The buttons in `popup` that open a popup of their own. */
export const triggersIn = (popup: Element): HTMLElement[] =>
  [
    ...popup.querySelectorAll<HTMLElement>(
      "[aria-haspopup]:not(:disabled, [aria-disabled=true])",
    ),
  ].filter((next) => {
    // The filter box's popup is the list below it, already in this one.
    const list = next.getAttribute("aria-controls");
    return !list || !popup.contains(document.getElementById(list));
  });
