import { expect } from "vitest";

const ICON_SIZE = "[&_svg:not([class*='size-'])]:size-";

/** The size class a button gives an icon that sets none of its own. */
export const iconSize = (button: HTMLElement) => {
  const sizes = button.className
    .split(/\s+/)
    .filter((each) => each.startsWith(ICON_SIZE));
  expect(sizes).toHaveLength(1);
  return sizes[0];
};

/**
 * The size a button's icon draws at under the default style: the icon's own
 * `size-*`, or else the one its button gives an icon that sets none.
 */
export const drawnIconSize = (button: HTMLElement) => {
  const svg = button.querySelector("svg");
  if (svg === null) throw new Error("no icon in the button");
  const own = (svg.getAttribute("class") ?? "")
    .split(/\s+/)
    .filter((each) => each.startsWith("size-"));
  expect(own.length).toBeLessThanOrEqual(1);
  return own[0] ?? `size-${iconSize(button).slice(ICON_SIZE.length)}`;
};
