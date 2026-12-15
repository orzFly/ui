/**
 * A toggle of a `ToolbarGroup` with a `selection`, which Radix marks with
 * `data-state=on` (and a single choice with `aria-checked` rather than
 * `aria-pressed`): held down as a key that stays down is.
 */
export const TOGGLE = "data-[state=on]:pressed-cue";

/**
 * A count after a segment's or a command's words, smaller and muted as
 * `NavListCount` is. On a pressed key, or a highlighted or disabled row, it
 * takes the words' own colour: muted there it would fall below the contrast
 * the words keep. In a menu's row, where the collapsed run and the ⋯ carry it,
 * it goes to the end, as a shortcut does.
 */
export const COUNT =
  "text-ui-sm font-normal tabular-nums text-muted-foreground in-aria-pressed:text-[inherit] in-data-[state=on]:text-[inherit] in-data-highlighted:text-[inherit] in-disabled:text-[inherit] in-data-[slot=dropdown-menu-item]:ml-auto in-data-[slot=dropdown-menu-radio-item]:ml-auto in-data-[slot=dropdown-menu-checkbox-item]:ml-auto";

export type ToolbarSize = "xs" | "sm" | "default";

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
