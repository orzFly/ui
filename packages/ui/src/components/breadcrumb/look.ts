import { FLAT, type ToolbarSize, textType } from "../toolbar/look.ts";

export type BreadcrumbSize = ToolbarSize;

/**
 * Under raymond a level's halves are flat, as a toolbar's commands are, and
 * pointing at either raises both, as a `SplitButton` in a toolbar does; the
 * half held or open sinks alone. The default style leaves each half its own
 * ghost hover.
 */
// The level's hover is read as `[:where([data-slot=breadcrumb-item]):hover_&]:`, never
// `group-hover/crumb:`: Tailwind writes that `.part:is(… *)`, from which Chromium cannot tell
// which elements the hover styles, and each level the pointer crossed restyled whole. An
// arbitrary variant sorts after FLAT's `aria-pressed:` where `group-hover` sorted before it, so a
// pressed or current-page half keeps its sunk look under the pointer by a rule of its own.
const RAISED_TOGETHER = `${FLAT} raymond:[@media(hover:hover)]:[:where([data-slot=breadcrumb-item]):hover_&]:shadow-[inset_1px_1px_var(--3d-highlight),inset_-1px_-1px_var(--3d-shadow)] raymond:[@media(hover:hover)]:[:where([data-slot=breadcrumb-item]):hover_&]:active:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:[@media(hover:hover)]:[:where([data-slot=breadcrumb-item]):hover_&]:aria-expanded:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:[@media(hover:hover)]:[:where([data-slot=breadcrumb-item]):hover_&]:aria-pressed:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)] raymond:[@media(hover:hover)]:[:where([data-slot=breadcrumb-item]):hover_&]:aria-[current=page]:shadow-[inset_1px_1px_var(--3d-shadow),inset_-1px_-1px_var(--3d-highlight)]`;

/** A level's link: a ghost button at the breadcrumb's size, tightened to its words. */
export const LINK = `px-1.5 ${RAISED_TOGETHER}`;

/** A level's words that are no link: the current page, or a level without a page. */
export const NAME = (size: BreadcrumbSize) =>
  `inline-flex shrink-0 items-center px-1.5 whitespace-nowrap ${textType(size)}`;

/** The page the reader is on. */
export const PAGE = "font-semibold text-foreground";

/** A level with no page of its own: a folder, a heading. */
export const TEXT = "font-medium text-muted-foreground";

/**
 * The separator turns from › to ⌄ under the pointer anywhere on its level,
 * on the keyboard's focus and while its menu is open. A pointer that cannot
 * hover never turns it: the hover is held to `(hover: hover)`, as Tailwind
 * holds its own. Under raymond it turns at once, as its controls move.
 */
const TURN =
  "[&>svg]:transition-transform [&>svg]:duration-100 motion-reduce:[&>svg]:transition-none raymond:[&>svg]:transition-none";

// The turn is the icon's own class, reading its button and its level from above: written on the
// button as `focus-visible:[&>svg]:`, a rule whose subject is only `svg` restyled every svg under
// any element whose focus or `aria-expanded` changed.
/** The separator button's ›, which `TURN` eases. */
export const TURN_ICON =
  "[@media(hover:hover)]:[:where([data-slot=breadcrumb-item]):hover_svg&]:rotate-90 [:focus-visible>svg&]:rotate-90 [[aria-expanded=true]>svg&]:rotate-90";

/**
 * How narrow a separator is drawn, and on touch the room beside a separator
 * button that keeps its hit area, the touch spacing across, off its
 * neighbours'.
 */
const NARROW = {
  xs: "w-4",
  sm: "w-5",
  default: "w-5",
} as const;
const HIT_ROOM = {
  xs: "touch:[--hit-room:calc((var(--spacing-touch)-1rem)/2)]",
  sm: "touch:[--hit-room:calc((var(--spacing-touch)-1.25rem)/2)]",
  default: "touch:[--hit-room:calc((var(--spacing-touch)-1.25rem)/2)]",
} as const;

/** A separator that opens its level's menu: a narrow ghost icon button. */
export const MENU_TRIGGER = (size: BreadcrumbSize) =>
  `${NARROW[size]} ${HIT_ROOM[size]} text-muted-foreground ${TURN} ${RAISED_TOGETHER}`;

/** The icon a separator draws at each size, as a button of that size draws its own. */
const ICON = {
  xs: "[&>svg]:size-3",
  sm: "[&>svg]:size-3.5",
  default: "[&>svg]:size-4",
} as const;

/** A separator with no menu: the same ›, as wide as a separator button. */
export const SEPARATOR = (size: BreadcrumbSize) =>
  `inline-flex shrink-0 items-center justify-center ${NARROW[size]} text-muted-foreground ${ICON[size]}`;

/** The … the folded levels go into: a ghost icon button, flat under raymond. */
export const OVERFLOW_TRIGGER = FLAT;
