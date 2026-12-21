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

/**
 * The type a text size sets on a button's words, which its hidden
 * `ToolbarLabel` keeps in the icon size it turns to: there it would take the
 * icon button's larger type and be measured wider than it shows.
 */
export const textType = (size: string | null | undefined) =>
  size === "xs" || size === "sm" ? "text-ui-sm" : "text-ui";
