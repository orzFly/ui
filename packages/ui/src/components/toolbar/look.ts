import type { CSSProperties } from "react";
import type { PartState } from "../../contract.ts";

/** A toolbar's `size`: the size of the controls in it that are given none. */
export type ToolbarSize = PartState<"toolbar">["size"];

/**
 * The status colour a button's look carries into a menu item, where it stands
 * in the ⋯ menu: its `intent`, or the danger a `destructive` button is drawn
 * in.
 */
export const menuIntent = (
  variant: string | null | undefined,
  intent: "success" | "warning" | "danger" | null | undefined,
) => intent ?? (variant === "destructive" ? "danger" : undefined);

export const iconSize = (size: ToolbarSize) =>
  size === "xs"
    ? ("icon-xs" as const)
    : size === "sm"
      ? ("icon-sm" as const)
      : ("icon" as const);
export const textSize = (size: ToolbarSize) => size;

// Written on the hidden label beside the overflow machinery's style, so it
// holds with any look off as that does; picked by the size that picks the
// button's icon size, which no rule has to read back from the button. Each a
// single object: `useLabelHost` memoizes the label's host on it.
const UI_SM: CSSProperties = {
  fontSize: "var(--orz-text-ui-sm, 0.75rem)",
  lineHeight: "var(--orz-text-ui-sm--line-height, 1.125rem)",
};
const UI: CSSProperties = {
  fontSize: "var(--orz-text-ui, 0.8125rem)",
  lineHeight: "var(--orz-text-ui--line-height, 1.25rem)",
};
const PROSE_SM: CSSProperties = {
  fontSize: "var(--orz-text-prose-sm, 0.875rem)",
  lineHeight: "var(--orz-text-prose-sm--line-height, 1.25rem)",
};

/**
 * The type a text size sets on a button's words, which its hidden
 * `ToolbarLabel` keeps in the icon size it turns to: there it would take the
 * icon button's larger type and be measured wider than it shows.
 */
export const textType = (size: string | null | undefined) =>
  size === "xs" || size === "sm" ? UI_SM : size === "lg" ? PROSE_SM : UI;
