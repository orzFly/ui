// The parts the components draw and the values each of their dimensions takes: the one place
// their names come from. The readable class names, Button's prop types, the short names of a
// hashed build and dist/contract.json are all worked out from it.

export const CONTRACT = {
  button: {
    variant: {
      values: [
        "default",
        "outline",
        "secondary",
        "ghost",
        "destructive",
        "link",
      ],
      default: "default",
    },
    size: {
      values: [
        "default",
        "xs",
        "sm",
        "lg",
        "icon",
        "icon-xs",
        "icon-sm",
        "icon-lg",
      ],
      default: "default",
    },
    intent: { values: ["success", "warning", "danger"] },
  },
  "button-group": {},
  "field-button": {},
  avatar: {
    size: { values: ["default", "sm", "lg"], default: "default" },
    shape: { values: ["circle", "square"], default: "circle" },
  },
  "avatar-image": {},
  "avatar-fallback": {},
  "avatar-fallback-glyph": {},
  "avatar-badge": {},
  "avatar-group": {},
  "avatar-group-count": {},
  badge: {
    variant: {
      values: [
        "default",
        "secondary",
        "destructive",
        "success",
        "warning",
        "outline",
        "marker",
        "dot",
        "ghost",
        "link",
      ],
      default: "default",
    },
    intent: { values: ["success", "warning", "danger"] },
  },
  "group-heading": {},
  "group-description": {},
  "inline-code": {},
  kbd: {},
  label: {},
  "text-link": {},
  "timestamp-range": {},
  separator: {
    orientation: {
      values: ["horizontal", "vertical"],
      default: "horizontal",
    },
  },
  "separator-line": {},
  skeleton: {},
  "delayed-skeleton": {},
  "link-chip": {},
  "link-chip-icon": {},
  "link-chip-label": {},
  "description-list": {
    variant: { values: ["facts", "keys", "figures"], default: "facts" },
  },
  "description-item": {},
  "description-list-term": {},
  "description-list-value": {},
  meter: { intent: { values: ["warning", "danger"] } },
  "meter-fill": {},
  "meter-cells": {},
  "empty-state": {
    tone: { values: ["default", "destructive"], default: "default" },
    orientation: { values: ["vertical", "horizontal"], default: "vertical" },
  },
  "empty-state-icon": {},
  "empty-state-body": {},
  "empty-state-title": {},
  "empty-state-description": {},
  "empty-state-action": {},
  "load-failure": { size: { values: ["sm", "xs"], default: "sm" } },
  "refresh-failure": { size: { values: ["sm", "xs"], default: "sm" } },
  "load-failure-state": {},
  "load-more": {},
  "load-more-failure": {},
  "load-more-footer-failure": {},
  input: {},
  textarea: {},
  "highlighted-input": {},
  "highlighted-input-mirror": {},
  "highlighted-input-clip": {},
  "highlighted-input-text": {},
  "highlighted-input-field": {},
  "number-input": {},
  "number-input-field": {},
  "number-input-steps": {},
  "number-input-step": {},
  "number-input-chevron": {},
  "number-input-sign": {},
  "password-input": {},
  "password-input-field": {},
  "password-input-toggle": {},
  "search-input": {},
  "search-input-icon": {},
  "search-input-field": {},
  "search-input-clear": {},
  checkbox: {},
  "checkbox-indicator": {},
  "checkbox-check-icon": {},
  "checkbox-indeterminate-icon": {},
  "checkbox-mark": {},
  "select-slot": {},
  "select-slot-icon": {},
  "select-slot-box": {},
  "radio-group": {},
  "radio-group-item": {},
  "radio-group-indicator": {},
  switch: {},
  "switch-thumb": {},
  slider: {
    orientation: {
      values: ["horizontal", "vertical"],
      default: "horizontal",
    },
  },
  "slider-track": {},
  "slider-range": {},
  "slider-thumb": {},
  toggle: {},
  field: { variant: { values: ["form", "setting"], default: "form" } },
  "field-head": {},
  "field-body": {},
  "field-description": {},
  "field-error": {},
  "file-drop": { variant: { values: ["field", "pane"], default: "field" } },
  "file-drop-highlight": {
    variant: { values: ["field", "pane"], default: "field" },
  },
  "dropdown-menu-content": {},
  "dropdown-menu-sub-content": {},
  "dropdown-menu-sheet-list": {},
  "dropdown-menu-item": {
    variant: { values: ["default", "destructive"], default: "default" },
    intent: { values: ["success", "warning", "danger"] },
  },
  "dropdown-menu-checkbox-item": {
    intent: { values: ["success", "warning", "danger"] },
  },
  "dropdown-menu-radio-item": {
    intent: { values: ["success", "warning", "danger"] },
  },
  "dropdown-menu-mark-place": {},
  "dropdown-menu-mark-room": {},
  "dropdown-menu-label": {},
  "dropdown-menu-separator": {},
  "dropdown-menu-shortcut": {},
  "dropdown-menu-sub-trigger": {},
  "dropdown-menu-sub-trigger-icon": {},
  "dropdown-menu-filter-box": {},
  "dropdown-menu-filter-icon": {},
  "dropdown-menu-filter-input": {},
  "dropdown-menu-filter-list": {},
  "dropdown-menu-filter-empty": {},
  "dropdown-menu-filter-status": {},
  "select-trigger": { size: { values: ["default", "sm"], default: "default" } },
  "select-button": { size: { values: ["default", "sm"], default: "default" } },
  "select-icon": {},
  "select-content": {
    position: { values: ["item-aligned", "popper"], default: "item-aligned" },
  },
  "select-viewport": {
    position: { values: ["item-aligned", "popper"], default: "item-aligned" },
  },
  "select-group": {},
  "select-label": {},
  "select-item": {},
  "select-item-indicator": {},
  "select-separator": {},
  "select-scroll-up-button": {},
  "select-scroll-down-button": {},
  "menu-sheet-title-bar": {},
  "menu-sheet-title": {},
  "menu-sheet-back-icon": {},
  "popover-content": {},
  "tooltip-content": {},
  "tooltip-arrow": {},
  "hover-card-content": {},
  "info-popover-trigger": {},
  "info-popover-content": {},
  "dialog-overlay": {},
  "dialog-content": {},
  "dialog-close": {},
  "dialog-header": {},
  "dialog-body": {},
  "dialog-footer": {},
  "dialog-title": {},
  "dialog-description": {},
  "sheet-overlay": { overlay: { values: ["dim", "clear"], default: "dim" } },
  "sheet-content": {
    side: { values: ["top", "right", "bottom", "left"], default: "right" },
  },
  "sheet-close": {},
  "sheet-header": {},
  "sheet-body": {},
  "sheet-footer": {},
  "sheet-title": {},
  "sheet-description": {},
  "modal-page-behind": {},
  "modal-page-scrim": {},
  "modal-page-frame": {},
  "modal-page": {},
  "modal-page-content": {},
  "modal-page-close": {},
  "sonner-toast": {},
  "sonner-toast-action": {},
  "sonner-icon": {},
  "sonner-loading-icon": {},
  card: {
    size: { values: ["default", "sm"], default: "default" },
    intent: { values: ["success", "warning", "danger"] },
  },
  "card-header": {},
  "card-title": {},
  "card-action": {},
  "card-content": {},
  "card-footer": {},
  "module-grid": {},
  "module-marker": {},
  frame: { intent: { values: ["success", "warning", "danger"] } },
  "link-card": {
    variant: { values: ["card", "tile", "row"], default: "card" },
    size: { values: ["default", "sm"], default: "default" },
  },
  "link-card-title": {},
  "link-card-description": {},
  "link-card-label": {},
  "preview-card": {},
  "preview-card-picture": {},
  "preview-card-title": {},
  "preview-card-link": {},
  "preview-card-label": {},
  "preview-card-description": {},
  pane: {
    variant: { values: ["sidebar", "toolbar", "statusbar"] },
    edge: { values: ["top", "bottom", "start", "end", "none"] },
    "edge-sm": { values: ["top", "bottom", "start", "end", "none"] },
    "edge-md": { values: ["top", "bottom", "start", "end", "none"] },
    "edge-lg": { values: ["top", "bottom", "start", "end", "none"] },
    "edge-xl": { values: ["top", "bottom", "start", "end", "none"] },
  },
  "pane-group": {},
  window: {
    docked: { values: ["top", "bottom", "start", "end", "fill", "none"] },
    "docked-sm": { values: ["top", "bottom", "start", "end", "fill", "none"] },
    "docked-md": { values: ["top", "bottom", "start", "end", "fill", "none"] },
    "docked-lg": { values: ["top", "bottom", "start", "end", "fill", "none"] },
    "docked-xl": { values: ["top", "bottom", "start", "end", "fill", "none"] },
  },
  "window-title-bar": {},
  masthead: {},
  banner: {},
  list: {
    variant: { values: ["listbox", "menu", "collection"] },
    orientation: { values: ["vertical", "horizontal"], default: "vertical" },
  },
  "list-item": {
    variant: { values: ["listbox", "menu", "collection"], default: "listbox" },
    orientation: { values: ["vertical", "horizontal"], default: "vertical" },
  },
  "list-label": {},
  "reorder-group": {},
  "reorder-item": {},
  "reorder-handle": {},
  "reorder-buttons": {},
  "reorder-status": {},
  "selection-action": {},
  "sticky-title": {},
  "sticky-title-bar": {},
  "sticky-title-text": {},
  "sticky-title-section": {},
  "sticky-title-section-icon": {},
  "sticky-title-section-text": {},
  "sticky-title-actions": {},
  "save-bar": {},
  "save-bar-status": {},
  // Containers whose own look joins later, named now for the looks of the parts set in them.
  "query-value-leading": {},
  "filter-menu-row": {},
} as const;

/**
 * Every look: a component module's, named after the module, or a directory of shared pieces that
 * has no module of its own (`menu-sheet`). Each is two files, `css/<look>.css` and
 * `css/<look>.base.css`, and `orz({ unstyled })` turns a look off by this name.
 */
export const LOOKS = [
  "avatar",
  "badge",
  "banner",
  "button",
  "card",
  "checkbox",
  "description-list",
  "dialog",
  "dropdown-menu",
  "empty-state",
  "field",
  "file-drop",
  "filter-menu",
  "frame",
  "group-heading",
  "highlighted-input",
  "hover-card",
  "info-popover",
  "inline-code",
  "input",
  "kbd",
  "label",
  "link-card",
  "link-chip",
  "list",
  "load-failure",
  "load-more",
  "masthead",
  "menu-sheet",
  "meter",
  "modal-page",
  "number-input",
  "pane",
  "password-input",
  "popover",
  "preview-card",
  "query-box",
  "radio-group",
  "reorder",
  "save-bar",
  "search-input",
  "select",
  "selection-action",
  "separator",
  "sheet",
  "skeleton",
  "slider",
  "sonner",
  "sticky-title",
  "switch",
  "text-link",
  "textarea",
  "timestamp",
  "toggle",
  "tooltip",
  "window",
] as const;
export type LookName = (typeof LOOKS)[number];

/**
 * The look that draws a part, where it is not the part's own name: one look per component
 * module, named after the module (`dialog-content` is the `dialog` look's). How a button sits in
 * a group is the button's look, so Button's CSS draws the group's root as well.
 */
export const LOOK_OF: { readonly [P in PartName]?: LookName } = {
  "button-group": "button",
  "avatar-image": "avatar",
  "avatar-fallback": "avatar",
  "avatar-fallback-glyph": "avatar",
  "avatar-badge": "avatar",
  "avatar-group": "avatar",
  "avatar-group-count": "avatar",
  "query-value-leading": "query-box",
  "select-trigger": "select",
  "select-button": "select",
  "group-description": "group-heading",
  "timestamp-range": "timestamp",
  "tooltip-content": "tooltip",
  "separator-line": "separator",
  "delayed-skeleton": "skeleton",
  "link-chip-icon": "link-chip",
  "link-chip-label": "link-chip",
  "description-item": "description-list",
  "description-list-term": "description-list",
  "description-list-value": "description-list",
  "meter-fill": "meter",
  "meter-cells": "meter",
  "empty-state-icon": "empty-state",
  "empty-state-body": "empty-state",
  "empty-state-title": "empty-state",
  "empty-state-description": "empty-state",
  "empty-state-action": "empty-state",
  "refresh-failure": "load-failure",
  "load-failure-state": "load-failure",
  "load-more-failure": "load-more",
  "load-more-footer-failure": "load-more",
  "field-button": "button",
  "highlighted-input-mirror": "highlighted-input",
  "highlighted-input-clip": "highlighted-input",
  "highlighted-input-text": "highlighted-input",
  "highlighted-input-field": "highlighted-input",
  "number-input-field": "number-input",
  "number-input-steps": "number-input",
  "number-input-step": "number-input",
  "number-input-chevron": "number-input",
  "number-input-sign": "number-input",
  "password-input-field": "password-input",
  "password-input-toggle": "password-input",
  "search-input-icon": "search-input",
  "search-input-field": "search-input",
  "search-input-clear": "search-input",
  "checkbox-indicator": "checkbox",
  "checkbox-check-icon": "checkbox",
  "checkbox-indeterminate-icon": "checkbox",
  "checkbox-mark": "checkbox",
  "select-slot": "checkbox",
  "select-slot-icon": "checkbox",
  "select-slot-box": "checkbox",
  "radio-group-item": "radio-group",
  "radio-group-indicator": "radio-group",
  "switch-thumb": "switch",
  "dropdown-menu-checkbox-item": "dropdown-menu",
  "filter-menu-row": "filter-menu",
  "slider-track": "slider",
  "slider-range": "slider",
  "slider-thumb": "slider",
  "field-head": "field",
  "field-body": "field",
  "field-description": "field",
  "field-error": "field",
  "file-drop-highlight": "file-drop",
  "dropdown-menu-content": "dropdown-menu",
  "dropdown-menu-sub-content": "dropdown-menu",
  "dropdown-menu-sheet-list": "dropdown-menu",
  "dropdown-menu-item": "dropdown-menu",
  "dropdown-menu-radio-item": "dropdown-menu",
  "dropdown-menu-mark-place": "dropdown-menu",
  "dropdown-menu-mark-room": "dropdown-menu",
  "dropdown-menu-label": "dropdown-menu",
  "dropdown-menu-separator": "dropdown-menu",
  "dropdown-menu-shortcut": "dropdown-menu",
  "dropdown-menu-sub-trigger": "dropdown-menu",
  "dropdown-menu-sub-trigger-icon": "dropdown-menu",
  "dropdown-menu-filter-box": "dropdown-menu",
  "dropdown-menu-filter-icon": "dropdown-menu",
  "dropdown-menu-filter-input": "dropdown-menu",
  "dropdown-menu-filter-list": "dropdown-menu",
  "dropdown-menu-filter-empty": "dropdown-menu",
  "dropdown-menu-filter-status": "dropdown-menu",
  "select-icon": "select",
  "select-content": "select",
  "select-viewport": "select",
  "select-group": "select",
  "select-label": "select",
  "select-item": "select",
  "select-item-indicator": "select",
  "select-separator": "select",
  "select-scroll-up-button": "select",
  "select-scroll-down-button": "select",
  "menu-sheet-title-bar": "menu-sheet",
  "menu-sheet-title": "menu-sheet",
  "menu-sheet-back-icon": "menu-sheet",
  "popover-content": "popover",
  "tooltip-arrow": "tooltip",
  "hover-card-content": "hover-card",
  "info-popover-trigger": "info-popover",
  "info-popover-content": "info-popover",
  "dialog-overlay": "dialog",
  "dialog-content": "dialog",
  "dialog-close": "dialog",
  "dialog-header": "dialog",
  "dialog-body": "dialog",
  "dialog-footer": "dialog",
  "dialog-title": "dialog",
  "dialog-description": "dialog",
  "sheet-overlay": "sheet",
  "sheet-content": "sheet",
  "sheet-close": "sheet",
  "sheet-header": "sheet",
  "sheet-body": "sheet",
  "sheet-footer": "sheet",
  "sheet-title": "sheet",
  "sheet-description": "sheet",
  "modal-page-behind": "modal-page",
  "modal-page-scrim": "modal-page",
  "modal-page-frame": "modal-page",
  "modal-page-content": "modal-page",
  "modal-page-close": "modal-page",
  "sonner-toast": "sonner",
  "sonner-toast-action": "sonner",
  "sonner-icon": "sonner",
  "sonner-loading-icon": "sonner",
  "card-header": "card",
  "card-title": "card",
  "card-action": "card",
  "card-content": "card",
  "card-footer": "card",
  "module-grid": "card",
  "module-marker": "card",
  "link-card-title": "link-card",
  "link-card-description": "link-card",
  "link-card-label": "link-card",
  "preview-card-picture": "preview-card",
  "preview-card-title": "preview-card",
  "preview-card-link": "preview-card",
  "preview-card-label": "preview-card",
  "preview-card-description": "preview-card",
  "pane-group": "pane",
  "window-title-bar": "window",
  "list-item": "list",
  "list-label": "list",
  "reorder-group": "reorder",
  "reorder-item": "reorder",
  "reorder-handle": "reorder",
  "reorder-buttons": "reorder",
  "reorder-status": "reorder",
  "sticky-title-bar": "sticky-title",
  "sticky-title-text": "sticky-title",
  "sticky-title-section": "sticky-title",
  "sticky-title-section-icon": "sticky-title",
  "sticky-title-section-text": "sticky-title",
  "sticky-title-actions": "sticky-title",
  "save-bar-status": "save-bar",
};

/** Names under these prefixes belong to a sibling package's plain CSS: never renamed, never rejected. */
export const RESERVED_PREFIXES = ["orz-hex-"] as const;

type Contract = typeof CONTRACT;
export type PartName = keyof Contract;
type DimensionOf<P extends PartName> = keyof Contract[P] & string;
type ValueOf<
  P extends PartName,
  D extends DimensionOf<P>,
> = Contract[P][D] extends { values: readonly (infer V extends string)[] }
  ? V
  : never;
type Defaulted<
  P extends PartName,
  D extends DimensionOf<P>,
> = Contract[P][D] extends {
  default: string;
}
  ? D
  : never;

/** Every class the contract names, readable: `orz-button`, `orz-button--size-icon-xs`, … */
export type OrzClass = {
  [P in PartName]:
    | `orz-${P}`
    | {
        [D in DimensionOf<P>]: `orz-${P}--${D}-${ValueOf<P, D>}`;
      }[DimensionOf<P>];
}[PartName];

/** What a part's element carries: a dimension with a default is always there, one without may be absent. */
export type PartState<P extends PartName> = {
  [D in DimensionOf<P> as Defaulted<P, D>]: ValueOf<P, D>;
} & {
  [D in DimensionOf<P> as Exclude<D, Defaulted<P, D>>]?: ValueOf<P, D>;
};

/** What a caller passes: every dimension optional. */
export type PartInput<P extends PartName> = {
  [D in DimensionOf<P>]?: ValueOf<P, D> | null;
};

interface Dimension {
  readonly values: readonly string[];
  readonly default?: string;
}

/** A part's dimensions, in contract order. */
export function dimensionsOf(
  part: PartName,
): [name: string, dimension: Dimension][] {
  return Object.entries(CONTRACT[part] as Record<string, Dimension>);
}

/** A part's class. */
export const partName = (part: PartName) => `orz-${part}` as OrzClass;

/** The class a part's element carries for one value of one of its dimensions. */
export const modifierName = (
  part: PartName,
  dimension: string,
  value: string,
) => `orz-${part}--${dimension}-${value}` as OrzClass;

/** The look that draws `part`. */
export function lookOf(part: PartName): LookName {
  return LOOK_OF[part] ?? (part as LookName);
}

/** The parts each look draws, in contract order. */
export function partsOf(look: LookName): PartName[] {
  return (Object.keys(CONTRACT) as PartName[]).filter(
    (part) => lookOf(part) === look,
  );
}

/** Every class the contract names, readable, in contract order. */
export const NAMES: readonly OrzClass[] = (
  Object.keys(CONTRACT) as PartName[]
).flatMap((part) => [
  partName(part),
  ...dimensionsOf(part).flatMap(([dimension, { values }]) =>
    values.map((value) => modifierName(part, dimension, value)),
  ),
]);
