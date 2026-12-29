import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Every package draws shape, type and depth from the style tokens in
// theme.css, so a change there redraws every part alike. This holds the
// sources to that: a literal radius, control height, shadow, text size or
// font family is a part the tokens cannot reach. Under touch a part keeps its
// own size, and only the touch tokens size what a finger needs: a number
// there draws it larger.

// Not `new URL(…, import.meta.url)`: under happy-dom `URL` is the window's
// class, which node:fs refuses as a file URL.
const PACKAGES = join(import.meta.dirname, "../..");

/**
 * The literals that stay, each with why. `file` is relative to `packages/`;
 * `utility` is the class without its variants, or the CSS declaration.
 */
const ALLOWED: readonly { file: string; utility: string; reason: string }[] = [
  {
    file: "ui/src/css/link-chip.css",
    utility:
      "box-shadow: 0 0 0 var(--orz-link-chip-reach) var(--orz-link-chip-past), 0 0 0 calc(var(--orz-link-chip-reach) + 4px) var(--orz-link-chip-halo)",
    reason:
      "a plain chip's ground past its box, and the halo round it: flat, and thinner than any layer's shadow",
  },
  {
    file: "ui/src/css/link-chip.css",
    utility:
      "box-shadow: 0 0 0 var(--orz-link-chip-reach) var(--orz-color-tone-1)",
    reason: "the same ground, deeper under an action that is held",
  },
  {
    file: "ui/src/css/link-chip.css",
    utility:
      "box-shadow: inset 0 0 0 2em var(--orz-link-chip-fill), inset 0 0 0 2em var(--orz-link-chip-dip)",
    reason:
      "a fill, laid as a shadow so it fades: the ground's own tint over an action that hides the chip's words",
  },
  {
    file: "ui/src/css/link-chip.base.css",
    utility: "width: 24px",
    reason:
      "an action in a line of text, whose touch height would lie over the links on the lines round it",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "width: 1.5rem",
    reason: "an avatar's sizes are its picture's, not a control's",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "height: 1.5rem",
    reason: "an avatar's sizes are its picture's, not a control's",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "width: 2rem",
    reason: "an avatar's sizes are its picture's, not a control's",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "height: 2rem",
    reason: "an avatar's sizes are its picture's, not a control's",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "height: 1.6875rem",
    reason: "a hexagon's is 9/8 of its width, an avatar's size",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "height: 2.25rem",
    reason: "a hexagon's is 9/8 of its width, an avatar's size",
  },
  {
    file: "ui/src/css/badge.css",
    utility: "rounded-[2px]",
    reason: "a tag's 7px dot is too small for any corner a token names",
  },
  {
    file: "ui/src/css/file-tree.css",
    utility: "rounded-[2px]",
    reason: "a folder's 6px mark is too small for any corner a token names",
  },
  {
    file: "ui/src/css/link-card.css",
    utility:
      "box-shadow: var(--orz-link-card-rim), var(--orz-link-card-shadow)",
    reason:
      "the open card's rim laid over whichever of the theme's shadows the card has",
  },
  {
    file: "ui/src/css/link-card.css",
    utility: "rounded-t-[2px]",
    reason: "a hair's corner, where two rows of a run meet",
  },
  {
    file: "ui/src/css/link-card.css",
    utility: "rounded-b-[2px]",
    reason: "a hair's corner, where two rows of a run meet",
  },
  {
    file: "ui/src/css/checkbox.css",
    utility: "border-radius: 1.5px",
    reason: "the hole's corners, all but sharp, as the point it matches is",
  },
  {
    file: "ui/src/css/checkbox.css",
    utility:
      "box-shadow: inset 0 0 0 var(--orz-checkbox-rim, 1px) var(--orz-checkbox-line), inset 2.5px 2.5px 2.5px -1px var(--orz-checkbox-shade)",
    reason:
      "the line round the open row's hole and the shade in it, which turn with the box: down is a corner",
  },
  {
    file: "ui/src/css/list.css",
    utility:
      "border-radius: var(--orz-list-head) var(--orz-list-head) var(--orz-list-foot) var(--orz-list-foot) / min(var(--orz-list-head), var(--orz-list-straight)) min(var(--orz-list-head), var(--orz-list-straight)) min(var(--orz-list-foot), var(--orz-list-straight)) min(var(--orz-list-foot), var(--orz-list-straight))",
    reason:
      "the row's own corners, as low as the point and the notch leave them room for",
  },
  {
    file: "ui/src/css/list.css",
    utility:
      "border-radius: var(--orz-list-head) var(--orz-list-head) var(--orz-list-foot) var(--orz-list-foot)",
    reason:
      "the corners a row's place in its run gives it, each a token's or a hair's",
  },
  {
    file: "ui/src/css/list.css",
    utility:
      "border-radius: var(--orz-list-head) var(--orz-list-foot) var(--orz-list-foot) var(--orz-list-head)",
    reason: "the same across the page",
  },
  {
    file: "ui/src/css/list.css",
    utility:
      "border-radius: var(--orz-list-foot) var(--orz-list-head) var(--orz-list-head) var(--orz-list-foot)",
    reason: "the same across the page, right to left",
  },
  {
    file: "ui/src/css/list.css",
    utility: "box-shadow: var(--orz-list-picked-edge)",
    reason: "an edge a pixel wide, in no light, that takes no room",
  },
  {
    file: "ui/src/css/list.css",
    utility: "box-shadow: var(--orz-list-open-light)",
    reason: "one of the theme's, by whether the row stands in a groove",
  },
  {
    file: "ui/src/css/list.css",
    utility:
      "box-shadow: 0 calc(-1 * var(--orz-list-space)) 0 var(--orz-color-chosen)",
    reason: "fills the room between two picked rows, in no light",
  },
  {
    file: "ui/src/css/list.css",
    utility:
      "box-shadow: calc(-1 * var(--orz-list-space)) 0 0 var(--orz-color-chosen)",
    reason: "the same across the page",
  },
  {
    file: "ui/src/css/page-scrollbar.base.css",
    utility: "min-height: 24px",
    reason:
      "the least a scroll bar's thumb shrinks to, as useOverlayScrollbars' does",
  },
  {
    file: "ui/src/css/page-scrollbar.css",
    utility: "border-radius: 6px",
    reason:
      "a scroll bar's thumb, round at its ends as useOverlayScrollbars' is",
  },
  {
    file: "ui/src/css/preview-card.css",
    utility: "box-shadow: var(--orz-preview-card-light)",
    reason: "one of the theme's, by whether the pointer is on the card",
  },
  {
    file: "ui/src/css/reorder.css",
    utility: "rounded-[2px]",
    reason: "a hair's corner, where two rows of a run meet",
  },
  {
    file: "ui/src/css/selection-action.css",
    utility: "rounded-(--orz-selection-action-corner)",
    reason:
      "a control's corner and the lip round it, which the point keeps off",
  },
  {
    file: "ui/src/css/selection-action.css",
    utility: "box-shadow: var(--orz-selection-action-edge)",
    reason:
      "an overlay's own layers on the point, their way down written for a square that is turned",
  },
  {
    file: "ui/src/css/table.css",
    utility: "rounded-(--orz-table-corner)",
    reason:
      "the surface's corner and the lip round it, or none where the groove fills a pane",
  },
  {
    file: "ui/src/css/table.css",
    utility: "box-shadow: 0 0 0 1px var(--orz-color-card-edge)",
    reason: "an edge a pixel wide, in no light, that takes no room",
  },
  {
    file: "ui/src/css/table.css",
    utility:
      "border-radius: var(--orz-radius-row-top) var(--orz-radius-row-top) var(--orz-radius-row-end) var(--orz-radius-row-end) / min(var(--orz-radius-row-top), var(--orz-table-straight)) min(var(--orz-radius-row-top), var(--orz-table-straight)) min(var(--orz-radius-row-end), var(--orz-table-straight)) min(var(--orz-radius-row-end), var(--orz-table-straight))",
    reason:
      "the row's own corners, as low as the point and the notch leave them room for",
  },
  {
    file: "ui/src/css/table.css",
    utility:
      "box-shadow: var(--orz-table-lap-start, 0 0 #0000), var(--orz-table-lap-end, 0 0 #0000)",
    reason:
      "a head's own floor past its ends, over the point of a row under it, in no light",
  },
  {
    file: "ui/src/css/tree.css",
    utility:
      "border-radius: var(--orz-tree-top) var(--orz-tree-top) var(--orz-tree-foot) var(--orz-tree-foot)",
    reason: "the corners a row's place in a patch gives it, a token's or none",
  },
  {
    file: "ui/src/css/tree.css",
    utility: "rounded-[2px]",
    reason: "the stake a drop lays down is 8px tall",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "width: 2.5rem",
    reason: "an avatar's sizes are its picture's, not a control's",
  },
  {
    file: "ui/src/css/avatar.base.css",
    utility: "height: 2.5rem",
    reason: "an avatar's sizes are its picture's, not a control's",
  },
  {
    file: "ui/src/css/sonner.css",
    utility: "shadow-(--orz-sonner-chip-rise)",
    reason:
      "the rim of a toast's button, in the toast's own ink: a block's shadow is made for a light face",
  },
  {
    file: "ui/src/css/sonner.css",
    utility: "box-shadow: none !important",
    reason: "takes off the black ring sonner draws round a button in focus",
  },
  {
    file: "ui/src/css/switch.base.css",
    utility: "width: 2.25rem",
    reason:
      "a switch's track is as long as two knobs, not a control's height; its height is under any control's",
  },
  {
    file: "ui/src/css/color-picker.base.css",
    utility: "width: 2.25rem",
    reason:
      "the before/after preview, two halves side by side, not a control's height; its height is the value field's",
  },
  {
    file: "ui/src/css/color-picker.base.css",
    utility: "height: calc(100% - 6px)",
    reason:
      "the trigger's swatch, its button's height less the room round it, not a size of its own; the button takes the touch height",
  },
  {
    file: "ui/src/css/number-input.base.css",
    utility:
      "min-width: calc(var(--orz-value-room, 0px) + 2 * var(--orz-value-pad, 0.625rem))",
    reason:
      "room to read the value in, measured in its own text; it stands under touch only because the step buttons take a touch target each there",
  },
  {
    file: "ui/src/css/number-input.base.css",
    utility: "width: 1.5rem",
    reason:
      "the step buttons' column beside the field under a mouse, not a control's height; on touch each is the touch spacing wide",
  },
  {
    file: "ui/src/css/reorder.base.css",
    utility: "width: 1.5rem",
    reason:
      "a row's grip, a column beside its words under a mouse, not a control's height; on touch it is the touch spacing wide",
  },
  {
    file: "ui/src/css/filter-menu.base.css",
    utility: "width: 1.625rem",
    reason:
      "a split row's chevron key, as wide as its icon and the room beside it, not a control's height; its height is the row's, and on touch it is the touch spacing wide",
  },
  {
    file: "ui/src/css/selection-bar.base.css",
    utility: "width: 2rem",
    reason:
      "the select-all box's cell, as tall as the bar's row, so the box and a title after it stand in one place; the box inside is the control",
  },
  {
    file: "ui/src/css/selection-bar.base.css",
    utility: "height: 2rem",
    reason:
      "the select-all box's cell, as tall as the bar's row, so the box and a title after it stand in one place; the box inside is the control",
  },
  {
    file: "ui/src/css/color-picker.css",
    utility: "box-shadow: var(--orz-color-picker-shade)",
    reason:
      "a groove's shade, deeper than one's own, as it lies over a colour rather than on a groove's floor",
  },
  {
    file: "ui/src/css/color-picker.css",
    utility:
      "box-shadow: 0 0 0 1px color-mix(in oklab, var(--orz-color-picker-dark) 46%, transparent), 0 1px 3px color-mix(in oklab, var(--orz-color-picker-dark) 46%, transparent), inset 0 0 0 1px color-mix(in oklab, var(--orz-color-picker-dark) 30%, transparent)",
    reason:
      "the thumb's dark rings keep it visible on any colour; they are its drawing, not depth",
  },
  {
    file: "ui/tailwind.css",
    utility:
      "box-shadow: 0 0 0 2px color-mix(in oklab, var(--orz-primary) 40%, transparent)",
    reason: "revealBlock's flash is a ring around the block, not depth",
  },
  {
    file: "ui/tailwind.css",
    utility: "box-shadow: 0 0 0 2px transparent",
    reason: "revealBlock's flash is a ring around the block, not depth",
  },
  {
    file: "ui-hex/src/css/hex.css",
    utility: "box-shadow: var(--orz-cell-caret, none)",
    reason: "the caret is an edge of the cell, drawn as an inset shadow",
  },
  {
    file: "ui-hex/src/css/hex.css",
    utility: "box-shadow: inset 0 -2px 0 var(--orz-cell-edge)",
    reason: "the caret is an edge of the cell, drawn as an inset shadow",
  },
  {
    file: "ui/src/css/banner.css",
    utility: "box-shadow: 0 2px 4px -1px var(--orz-color-tone-2)",
    reason:
      "the soft edge a bar of the shell drops on the page that scrolls under it, which no layer's shadow is: it neither floats nor stands in a groove",
  },
  {
    file: "ui/src/css/frame.css",
    utility: "box-shadow: 0 1px 0 var(--orz-color-lip)",
    reason:
      "the lit lower lip of the groove a frame is; its shade is under the border, in the background, as an inset shadow stops at the border",
  },
  {
    file: "ui/src/css/frame.css",
    utility: "box-shadow: var(--orz-frame-glint), 0 1px 0 var(--orz-color-lip)",
    reason:
      "the same, with the light on dark along the upper edge of the block the frame holds, inside the border",
  },
  {
    file: "ui/src/css/board.base.css",
    utility: "width: 2.5rem",
    reason:
      "a folded column's strip, 40px at every width, its button's hit area stretched over it: a lane, not a control",
  },
  {
    file: "ui-content/src/css/content-text-gate.base.css",
    utility: "width: 2rem",
    reason:
      "the icon over a preview held back in the viewer is a picture, not a control",
  },
  {
    file: "ui-content/src/css/content-text-gate.base.css",
    utility: "height: 2rem",
    reason:
      "the icon over a preview held back in the viewer is a picture, not a control",
  },
  {
    file: "ui-code/src/css/code-block.base.css",
    utility: "height: 2rem",
    reason:
      "the row a diff leaves lines out by, as tall as pierre draws it: a line of text, not a control",
  },
  {
    file: "ui-content/src/css/attachment-viewer.base.css",
    utility: "width: 2rem",
    reason:
      "the icon over a file with no preview in the viewer is a picture, not a control",
  },
  {
    file: "ui-content/src/css/attachment-viewer.base.css",
    utility: "height: 2rem",
    reason:
      "the icon over a file with no preview in the viewer is a picture, not a control",
  },
  {
    file: "ui-content/src/css/media-player.base.css",
    utility: "width: 1.5rem",
    reason:
      "the play mark on the disc over a video is a picture, not a control",
  },
  {
    file: "ui-content/src/css/media-player.base.css",
    utility: "height: 1.5rem",
    reason:
      "the play mark on the disc over a video is a picture, not a control",
  },
  {
    file: "ui-content/src/css/media-compare.css",
    utility: "shadow-[0_0_0_1px_rgb(0_0_0/0.65)]",
    reason:
      "the crosshair's dark ring keeps it visible on any picture; it is its drawing, not depth",
  },
  {
    file: "ui-content/src/css/media-compare.base.css",
    utility: "width: 1.75rem",
    reason:
      "swipe's grip on the page shows where the split is; the whole stage is the slider",
  },
  {
    file: "ui-content/src/css/media-compare.base.css",
    utility: "height: 1.75rem",
    reason:
      "swipe's grip on the page shows where the split is; the whole stage is the slider",
  },
  {
    file: "ui-content/src/css/media-compare.base.css",
    utility: "width: 2rem",
    reason:
      "swipe's grip in the viewer is a handle on the split, its target 52px round it under any pointer",
  },
  {
    file: "ui-content/src/css/media-compare.base.css",
    utility: "height: 2rem",
    reason:
      "swipe's grip in the viewer is a handle on the split, its target 52px round it under any pointer",
  },
  // An `xs` field draws what it holds smaller to fit an `xs` control's height;
  // on touch the field is a field's own height, and these go back to the sizes
  // they take in any other field there, not larger.
  {
    file: "ui/src/css/toolbar.base.css",
    utility: "width: 1rem",
    reason: "an xs search field's glass, back to a field's own on touch",
  },
  {
    file: "ui/src/css/toolbar.base.css",
    utility: "height: 1rem",
    reason: "an xs search field's glass, back to a field's own on touch",
  },
  // On touch every button is a field's height; these keep their own size.
  {
    file: "ui/src/css/button.base.css",
    utility: "width: var(--orz-spacing-control-xs, 1.375rem)",
    reason:
      "a button inside a field's well (BUTTON_IN_FIELD), which a field's height holds only at an xs one's",
  },
  {
    file: "ui/src/css/button.base.css",
    utility: "height: var(--orz-spacing-control-xs, 1.375rem)",
    reason:
      "a button inside a field's well (BUTTON_IN_FIELD), which a field's height holds only at an xs one's",
  },
  {
    file: "ui/src/css/toolbar.css",
    utility: "touch:size-control-xs",
    reason:
      "an xs search field's clear button, given BUTTON_IN_FIELD's touch size again over its own smaller one",
  },
  // A row cut off before it is measured: at a field's height on touch, or at the cap a bar
  // that holds something taller sets itself.
  {
    file: "ui/src/css/toolbar.base.css",
    utility:
      "max-height: var(--orz-toolbar-row-cap, var(--orz-spacing-field-touch, max(var(--orz-spacing-control, 1.875rem), 2rem)))",
    reason:
      "a toolbar's row before it is measured, cut off at a field's height on touch unless the bar sets its own cap",
  },
  {
    file: "ui-ansi/src/css/ansi-view.base.css",
    utility: "height: var(--orz-spacing-control-xs, 1.375rem)",
    reason:
      "a log's level chip, which keeps its size as a Toggle does, and an xs log search's buttons, a field's own on touch again over their own smaller size",
  },
  {
    file: "ui-ansi/src/css/ansi-view.base.css",
    utility: "width: var(--orz-spacing-control-xs, 1.375rem)",
    reason: "the same search's buttons, square",
  },
  {
    file: "ui-ansi/src/css/ansi-view.css",
    utility:
      "box-shadow: inset 0 0 0 1px var(--orz-log-level, var(--orz-muted-foreground))",
    reason: "the dot of a level that is hidden, drawn as a ring, not depth",
  },
  {
    file: "ui-hex/src/css/hex.css",
    utility: "box-shadow: 0 1px 0 var(--orz-color-lip)",
    reason:
      "the lit lower lip of the groove a dump stands in, as a frame's (frame.css)",
  },
  {
    file: "ui-markdown/src/css/markdown.css",
    utility: "box-shadow: var(--orz-markdown-block-shadow)",
    reason:
      "the lit lower lip of the groove round a fence no renderer draws, as a frame's; on dark the block's lit edge too",
  },
  {
    file: "ui-markdown/src/css/markdown.css",
    utility: "box-shadow: var(--orz-markdown-row-shadow)",
    reason:
      "on dark, the light on the upper edge of each row of a document's table, a block in its groove",
  },
  {
    file: "ui-asciinema/src/css/asciinema-player.base.css",
    utility: "width: 1.5rem",
    reason:
      "the play mark over a recording that has not started is a picture, not a control",
  },
  {
    file: "ui-asciinema/src/css/asciinema-player.base.css",
    utility: "height: 1.5rem",
    reason:
      "the play mark over a recording that has not started is a picture, not a control",
  },
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
      out.push(path);
    }
  }
  return out;
}

const packages = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => join(PACKAGES, entry.name));

const sources = packages.flatMap((dir) => {
  try {
    return walk(join(dir, "src"));
  } catch {
    return [];
  }
});

const stylesheets = packages
  .flatMap((dir) => [join(dir, "tailwind.css"), join(dir, "styles.css")])
  .filter((path) => {
    try {
      readFileSync(path);
      return true;
    } catch {
      return false;
    }
  });

// A part whose look is its own CSS (`src/css/button.css`) writes its classes in `@apply` and its
// box in plain declarations, which hold to the tokens as a source's classes do.
const partSheets = packages.flatMap((dir) => {
  try {
    return readdirSync(join(dir, "src/css"))
      .filter((name) => name.endsWith(".css"))
      .map((name) => join(dir, "src/css", name));
  } catch {
    return [];
  }
});

/** A string literal's text, with where it starts. */
interface Literal {
  text: string;
  at: number;
}

/**
 * The string literals of a source, comments skipped: a template literal's
 * text runs, not its `${…}` expressions, whose own literals count too.
 */
function literals(source: string): Literal[] {
  const out: Literal[] = [];
  const braces: number[] = [];
  let i = 0;
  const readString = (quote: string) => {
    const start = ++i;
    let text = "";
    while (i < source.length && source[i] !== quote) {
      if (source[i] === "\\") i++;
      else if (quote === "`" && source[i] === "$" && source[i + 1] === "{") {
        out.push({ text, at: start });
        text = "";
        i += 2;
        braces.push(0);
        return false;
      }
      text += source[i];
      i++;
    }
    out.push({ text, at: start });
    i++;
    return true;
  };
  while (i < source.length) {
    const char = source[i];
    const next = source[i + 1];
    if (char === "/" && next === "/") {
      i = source.indexOf("\n", i);
      if (i < 0) break;
    } else if (char === "/" && next === "*") {
      // A tag cut out of a source may end inside a comment; read to the end.
      const close = source.indexOf("*/", i);
      if (close < 0) break;
      i = close + 2;
    } else if (char === '"' || char === "'" || char === "`") {
      readString(char);
    } else if (char === "{" && braces.length > 0) {
      braces[braces.length - 1]++;
      i++;
    } else if (char === "}" && braces.length > 0) {
      if (braces[braces.length - 1] === 0) {
        // Back in the template literal the expression interrupted.
        braces.pop();
        readString("`");
      } else {
        braces[braces.length - 1]--;
        i++;
      }
    } else i++;
  }
  return out;
}

/** `touch:data-[size=sm]:h-7` as its variants and its utility, split outside brackets. */
function split(token: string): { variants: string[]; utility: string } {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < token.length; i++) {
    const char = token[i];
    if (char === "[" || char === "(") depth++;
    else if (char === "]" || char === ")") depth--;
    else if (char === ":" && depth === 0) {
      parts.push(token.slice(start, i));
      start = i + 1;
    }
  }
  const utility = token.slice(start).replace(/!$/, "");
  return { variants: parts, utility };
}

const RADIUS_TOKENS = [
  "control",
  "item",
  "frame",
  "surface",
  "overlay",
  "chip",
  "viewport",
];
const SHADOW_TOKENS = [
  "raised",
  "raised-hover",
  "raised-held",
  "raised-solid",
  "groove",
  "lid",
  "sunken",
  "pressed",
  "pressed-solid",
  "lift",
  "seam",
  "overlay",
  "viewport",
];
const RADIUS_VAR = new RegExp(
  `var\\(--orz-radius-(?:${RADIUS_TOKENS.join("|")})\\)`,
);
const SIDE = "(?:-(?:t|r|b|l|s|e|x|y|tl|tr|br|bl|ss|se|es|ee))?";

/** Why a utility names a literal instead of a style token, or null when it does not. */
function classProblem(utility: string): string | null {
  const radius = new RegExp(`^rounded${SIDE}(?:-(.+))?$`).exec(utility);
  if (radius) {
    const value = radius[1];
    if (value === undefined) return "a literal radius";
    if (["none", "full", "[inherit]", ...RADIUS_TOKENS].includes(value)) {
      return null;
    }
    if (value.startsWith("[") && RADIUS_VAR.test(value)) return null;
    if (value.startsWith("(--orz-radius-")) return null;
    return "a literal radius";
  }
  const shadow = /^shadow(?:-(.+))?$/.exec(utility);
  if (shadow) {
    const value = shadow[1] ?? "";
    if (value === "none" || SHADOW_TOKENS.includes(value)) return null;
    const token = /^\(--orz-shadow-(.+)\)$/.exec(value)?.[1];
    if (token !== undefined && SHADOW_TOKENS.includes(token)) return null;
    return "a shadow that is not a style token";
  }
  if (/^text-\[[\d.]+(?:px|rem)\]$/.test(utility)) return "a literal text size";
  // Tailwind's own steps; text-base stays, as a touch input's 16px.
  if (/^text-(?:xs|sm)$/.test(utility))
    return "a text step that is not a token";
  // A `weight:` or `number:` hint makes `font-[…]` a weight, which the rule is not about.
  if (
    utility === "font-sans" ||
    (utility.startsWith("font-[") &&
      !/^font-\[(?:weight|number):/.test(utility))
  ) {
    return "a font family that is not --orz-font-ui";
  }
  return null;
}

const CONTROL_HEIGHT = /^(?:min-h|h|size)-(?:6|7|8|9|10)$/;

const TOUCH_SIZE = /^(?:min-|max-)?(?:h|w|size)-(.+)$/;
const TOUCH_KEYWORDS = ["0", "auto", "full", "fit", "min", "max", "none"];
const TOUCH_TOKENS = /^(?:touch|field-touch|hit(?:-xs|-sm|-lg|-field)?)$/;
const TOUCH_VAR = /^[[(].*var\(--orz-spacing-(?:touch|field-touch|hit)/;

/** Why a size under `touch:` is not one of the touch tokens, or null when it is. */
function touchSizeProblem(utility: string): string | null {
  const size = TOUCH_SIZE.exec(utility);
  if (!size) return null;
  const value = size[1] ?? "";
  if (TOUCH_KEYWORDS.includes(value) || TOUCH_TOKENS.test(value)) return null;
  if (TOUCH_VAR.test(value)) return null;
  return "a touch size that is not a touch token";
}

/** The text of every JSX opening tag that carries a data-slot, with the consts it names. */
function slotted(source: string): string[] {
  const out: string[] = [];
  const consts = new Map<string, string>();
  for (const match of source.matchAll(/^(?:export )?const (\w+) =/gm)) {
    const start = match.index ?? 0;
    const end = source.slice(start + 1).search(/\n[^\s)}\]]/);
    consts.set(
      match[1] ?? "",
      source.slice(start, end < 0 ? undefined : start + 1 + end),
    );
  }
  // The attribute, not a class that reads a slot (`[:where([data-slot=x])…_&]:`).
  for (const match of source.matchAll(/(?<=\s)data-slot=/g)) {
    const at = match.index ?? 0;
    const open = source.lastIndexOf("<", at);
    let depth = 0;
    let end = at;
    for (; end < source.length; end++) {
      const char = source[end];
      if (char === "{") depth++;
      else if (char === "}") depth--;
      else if (char === ">" && depth === 0 && source[end - 1] !== "=") break;
    }
    const tag = source.slice(open, end);
    out.push(tag);
    for (const [name, text] of consts) {
      if (new RegExp(`\\b${name}\\b`).test(tag)) out.push(text);
    }
  }
  return out;
}

interface Finding {
  file: string;
  utility: string;
  problem: string;
}

function scanSource(path: string): Finding[] {
  const file = relative(PACKAGES, path);
  const source = readFileSync(path, "utf8");
  const found: Finding[] = [];
  for (const { text } of literals(source)) {
    for (const token of text.split(/\s+/).filter(Boolean)) {
      const { variants, utility } = split(token);
      if (variants.includes("touch")) {
        const problem = touchSizeProblem(utility);
        if (problem) found.push({ file, utility: token, problem });
      }
      const problem = classProblem(utility);
      if (problem) found.push({ file, utility, problem });
    }
  }
  for (const tag of slotted(source)) {
    for (const { text } of literals(tag)) {
      for (const token of text.split(/\s+/).filter(Boolean)) {
        const { utility } = split(token);
        if (CONTROL_HEIGHT.test(utility)) {
          found.push({ file, utility, problem: "a literal control height" });
        }
      }
    }
  }
  // Inline styles and CodeMirror themes.
  for (const match of source.matchAll(
    /(fontFamily|fontSize|borderRadius|boxShadow):\s*(["'`])([^"'`]*)\2/g,
  )) {
    const [, property = "", , value = ""] = match;
    const kebab = property.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    const problem = declarationProblem(kebab, value);
    if (problem)
      found.push({ file, utility: `${property}: ${value}`, problem });
  }
  return found;
}

/** Why a declaration's value is a literal a style token should hold, or null when it is not. */
function declarationProblem(property: string, value: string): string | null {
  switch (property) {
    case "border-radius":
      return /^(?:0|inherit)$/.test(value) || RADIUS_VAR.test(value)
        ? null
        : "a literal radius";
    case "font-family":
      return value.startsWith("var(") || value === "inherit"
        ? null
        : "a font family that is not a token";
    case "font-size":
      return /^[\d.]+(?:px|rem)$/.test(value) ? "a literal text size" : null;
    case "box-shadow":
      return value === "none" || /var\(--orz-shadow-/.test(value)
        ? null
        : "a shadow that is not a style token";
    default:
      return null;
  }
}

function scanStylesheet(path: string): Finding[] {
  const file = relative(PACKAGES, path);
  const css = readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Finding[] = [];
  for (const match of css.matchAll(/([\w-]+):\s*([^;{}]+);/g)) {
    const [, property = "", value = ""] = match;
    const flat = value.replace(/\s+/g, " ").trim();
    const problem = declarationProblem(property, flat);
    if (problem) found.push({ file, utility: `${property}: ${flat}`, problem });
  }
  return found;
}

/** `value` with each `var()`'s fallback left out, which only a page without theme.css reads. */
function withoutFallbacks(value: string): string {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    if (!value.startsWith("var(", i)) {
      out += value[i];
      continue;
    }
    let depth = 0;
    let comma = -1;
    let end = i + 4;
    for (; end < value.length; end++) {
      const char = value[end];
      if (char === "(") depth++;
      else if (char === ")") {
        if (depth === 0) break;
        depth--;
      } else if (char === "," && depth === 0 && comma < 0) comma = end;
    }
    out += `var(${value.slice(i + 4, comma < 0 ? end : comma).trim()})`;
    i = end;
  }
  return out;
}

const SIZE_KEYWORD =
  /^(?:0|auto|100%|none|fit-content|min-content|max-content)$/;

/**
 * Why a part's own size declaration names a literal, or null when it does not: under touch, as
 * a `touch:` class's size, it reads a touch token; elsewhere its height is no literal of a
 * control's, as `CONTROL_HEIGHT` finds one in a part's class.
 */
function sizeDeclarationProblem(
  property: string,
  value: string,
  touch: boolean,
): string | null {
  const read = withoutFallbacks(value);
  if (SIZE_KEYWORD.test(read)) return null;
  if (touch) {
    if (!/^(?:min-|max-)?(?:height|width)$/.test(property)) return null;
    return /var\(--orz-spacing-(?:touch|field-touch|hit)/.test(read)
      ? null
      : "a touch size that is not a touch token";
  }
  if (!/^(?:min-height|height|width)$/.test(property)) return null;
  const control = [...read.matchAll(/(\d*\.?\d+)(px|rem)\b/g)].some(
    ([, n, unit]) => {
      const px = Number(n) * (unit === "rem" ? 16 : 1);
      return px >= 24 && px <= 40;
    },
  );
  return control ? "a literal control height" : null;
}

/**
 * A part's own CSS: each `@apply`'s classes, held as a part's classes in a source are, and each
 * declaration, held as a stylesheet's are and, for a size, as those classes' sizes are; under
 * `@variant touch` both are touch sizes.
 */
function scanPartSheet(
  path: string,
  text = readFileSync(path, "utf8"),
): Finding[] {
  const file = relative(PACKAGES, path);
  const css = text.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: Finding[] = [];
  const touchAt: boolean[] = [];
  const statement = (line: string) => {
    const touch = touchAt.at(-1) ?? false;
    const apply = /^@apply\s+([\s\S]+)$/.exec(line);
    if (apply) {
      for (const token of (apply[1] ?? "").split(/\s+/).filter(Boolean)) {
        const { variants, utility } = split(token);
        if (touch || variants.includes("touch")) {
          const problem = touchSizeProblem(utility);
          if (problem) found.push({ file, utility: token, problem });
        }
        const problem = classProblem(utility);
        if (problem) found.push({ file, utility, problem });
        if (CONTROL_HEIGHT.test(utility)) {
          found.push({ file, utility, problem: "a literal control height" });
        }
      }
      return;
    }
    const colon = line.indexOf(":");
    if (line.startsWith("@") || colon < 0) return;
    const property = line.slice(0, colon).trim();
    const value = line
      .slice(colon + 1)
      .replace(/\s+/g, " ")
      // A long value wraps inside its parentheses.
      .replace(/\( | \)/g, (space) => space.trim())
      .trim();
    const problem =
      declarationProblem(property, value) ??
      sizeDeclarationProblem(property, value, touch);
    if (problem)
      found.push({ file, utility: `${property}: ${value}`, problem });
  };
  let buffer = "";
  for (const char of css) {
    if (char === "{") {
      const head = buffer.trim();
      buffer = "";
      touchAt.push(
        (touchAt.at(-1) ?? false) ||
          /^@variant touch$/.test(head) ||
          head === "@media (pointer: coarse)",
      );
    } else if (char === "}") {
      if (buffer.trim()) statement(buffer.trim());
      buffer = "";
      touchAt.pop();
    } else if (char === ";") {
      statement(buffer.trim());
      buffer = "";
    } else buffer += char;
  }
  return found;
}

const findings = [
  ...sources.flatMap(scanSource),
  ...stylesheets.flatMap(scanStylesheet),
  ...partSheets.flatMap((path) => scanPartSheet(path)),
];

const allowed = (finding: Finding) =>
  ALLOWED.some(
    (entry) => entry.file === finding.file && entry.utility === finding.utility,
  );

describe("style tokens", () => {
  it("scans every package's sources and stylesheets", () => {
    expect(sources.length).toBeGreaterThan(50);
    expect(stylesheets.map((path) => relative(PACKAGES, path))).toContain(
      "ui-hex/styles.css",
    );
    expect(partSheets.map((path) => relative(PACKAGES, path))).toEqual(
      expect.arrayContaining([
        "ui/src/css/button.css",
        "ui/src/css/button.base.css",
      ]),
    );
  });

  it("leaves no literal radius, control height, shadow, text size, font family or touch size", () => {
    expect(
      findings
        .filter((finding) => !allowed(finding))
        .map((f) => `${f.file}: ${f.utility} (${f.problem})`),
    ).toEqual([]);
  });

  it("keeps no exception that nothing uses", () => {
    const unused = ALLOWED.filter(
      (entry) =>
        !findings.some(
          (finding) =>
            finding.file === entry.file && finding.utility === entry.utility,
        ),
    );
    expect(unused).toEqual([]);
  });

  it("knows the literals it looks for", () => {
    expect(classProblem("rounded-md")).not.toBeNull();
    expect(classProblem("rounded")).not.toBeNull();
    expect(classProblem("rounded-t-xl")).not.toBeNull();
    expect(classProblem("rounded-[3px]")).not.toBeNull();
    expect(classProblem("rounded-control")).toBeNull();
    expect(classProblem("rounded-b-surface")).toBeNull();
    expect(
      classProblem("rounded-[min(var(--orz-radius-control),8px)]"),
    ).toBeNull();
    expect(classProblem("rounded-[min(var(--radius-md),8px)]")).not.toBeNull();
    expect(classProblem("shadow-lg")).not.toBeNull();
    expect(classProblem("shadow-overlay")).toBeNull();
    expect(classProblem("shadow-(--orz-shadow-pressed)")).toBeNull();
    expect(classProblem("shadow-(--shadow-lg)")).not.toBeNull();
    expect(classProblem("text-[11px]")).not.toBeNull();
    expect(classProblem("text-[0.85em]")).toBeNull();
    expect(classProblem("text-sm")).not.toBeNull();
    expect(classProblem("text-ui")).toBeNull();
    expect(classProblem("text-base")).toBeNull();
    expect(classProblem("font-sans")).not.toBeNull();
    expect(touchSizeProblem("h-10")).not.toBeNull();
    expect(touchSizeProblem("min-h-11")).not.toBeNull();
    expect(touchSizeProblem("min-w-11")).not.toBeNull();
    expect(touchSizeProblem("size-11")).not.toBeNull();
    expect(touchSizeProblem("h-[44px]")).not.toBeNull();
    expect(touchSizeProblem("min-h-touch")).toBeNull();
    expect(touchSizeProblem("h-field-touch")).toBeNull();
    expect(touchSizeProblem("w-hit-xs")).toBeNull();
    expect(touchSizeProblem("h-auto")).toBeNull();
    expect(touchSizeProblem("min-h-0")).toBeNull();
    expect(touchSizeProblem("w-[calc(var(--orz-spacing-touch)/2)]")).toBeNull();
    expect(touchSizeProblem("my-hit-xs")).toBeNull();
    expect(sizeDeclarationProblem("height", "1.875rem", false)).not.toBeNull();
    expect(
      sizeDeclarationProblem(
        "height",
        "var(--orz-spacing-control, 1.875rem)",
        false,
      ),
    ).toBeNull();
    expect(sizeDeclarationProblem("height", "2.5rem", true)).not.toBeNull();
    expect(
      sizeDeclarationProblem(
        "min-width",
        "var(--orz-spacing-touch, 36px)",
        true,
      ),
    ).toBeNull();
    expect(sizeDeclarationProblem("width", "100%", true)).toBeNull();
    expect(sizeDeclarationProblem("--orz-hit-room", "2rem", true)).toBeNull();
    expect(
      scanPartSheet(
        join(PACKAGES, "ui/src/css/x.css"),
        `.x { @apply h-7 shadow-lg touch:h-10 rounded-control; @variant touch { min-height: 2.5rem; } }`,
      ).map((finding) => finding.utility),
    ).toEqual(["h-7", "shadow-lg", "touch:h-10", "h-10", "min-height: 2.5rem"]);
    // A Button's look is its own CSS, its classes no more in its source.
    for (const path of [
      "ui/src/components/button.tsx",
      "ui/src/css/button.base.css",
      "ui/src/css/button.css",
    ]) {
      const scan = path.endsWith(".css") ? scanPartSheet : scanSource;
      expect(
        scan(join(PACKAGES, path)).filter(
          (finding) => finding.problem === "a literal control height",
        ),
        path,
      ).toEqual([]);
    }
  });
});
