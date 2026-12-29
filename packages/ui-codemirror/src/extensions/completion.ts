import {
  acceptCompletion,
  autocompletion,
  type Completion,
  type CompletionSource,
  closeCompletion,
  completionStatus,
} from "@codemirror/autocomplete";
import { type Extension, Prec } from "@codemirror/state";
import {
  EditorView,
  getTooltip,
  keymap,
  showTooltip,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { sel } from "@orz/ui/names";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { commandLineRows } from "../lib/command-lines.ts";
import { spaceAfterAccept } from "./completion-space.ts";
import { snippetFieldKeys, tagCompletionSource } from "./tag-completion.ts";
import {
  FULL_HEIGHT,
  SPACE_HEIGHT,
  SPACE_WIDTH,
  visibleSpace,
} from "./tooltip-space.ts";

/**
 * How a surface draws its rows beyond label, detail and type icon: a class
 * per row (one of `completionRowClass`) and extra parts, such as an avatar
 * from `reactOption`. CodeMirror owns the `Completion` shape, so a source
 * that knows whose row it made records that in a `WeakMap` keyed by the
 * completion, which both callbacks read.
 */
export type CompletionRows = Pick<
  NonNullable<Parameters<typeof autocompletion>[0]>,
  "optionClass" | "addToOptions"
>;

/**
 * No list comes up in an editor the reader has left. CodeMirror takes away one
 * that is up as the focus goes, but not one still on its way: a source yet to
 * answer, or yet to be asked, as it is 100 ms after the last key. The list
 * then opened behind the reader's back, and the first Enter once they were
 * back took a row nobody had picked. Calling it off once, as the focus goes, is
 * not enough: a composition that the press elsewhere ended asks again after it.
 */
const calledOffOnLeaving = ViewPlugin.fromClass(
  class {
    left = false;
    readonly #view: EditorView;
    #timer: ReturnType<typeof setTimeout> | undefined;

    constructor(view: EditorView) {
      this.#view = view;
    }

    update(update: ViewUpdate) {
      if (this.left && completionStatus(update.state) !== null) this.callOff();
    }

    // As long as CodeMirror gives a list that is up, so a focus that only
    // passes through somewhere else on its way back takes nothing away. And a
    // view takes no transaction while it is being updated.
    callOff() {
      this.#timer ??= setTimeout(() => {
        this.#timer = undefined;
        if (this.left) closeCompletion(this.#view);
      }, 10);
    }

    destroy() {
      clearTimeout(this.#timer);
    }
  },
  {
    eventObservers: {
      focus() {
        this.left = false;
      },
      blur(event) {
        // Into the list itself, a link in what a row says of itself: the list
        // is still in use, and CodeMirror sees to it from there.
        const to = event.relatedTarget as Element | null;
        this.left = !to?.closest?.(".cm-tooltip-autocomplete");
        if (this.left) this.callOff();
      },
    },
  },
);

/**
 * One `autocompletion()` for a surface. Several sources have to share one
 * instance: a second call would install a second panel that competes with
 * the first for the same keys.
 *
 * Tab lives here rather than in the editor's own keymap so that only a
 * surface with a panel claims the key. `acceptCompletion` returns false with
 * no panel open and no row selected, which leaves the event unhandled and
 * the browser free to move focus as it always has. Shift-Tab is left
 * unbound for the same reason, and Enter is left to `completionKeymap`,
 * where every caller row is accepted by the same rule.
 *
 * Tag templates need no inputs, so every caller gets the source here.
 * The snippet facet lives beside the Tab binding whose priority it arbitrates.
 */
export function completionWith(
  sources: CompletionSource[],
  rows: CompletionRows = {},
): Extension {
  return [
    unseenListKeys,
    Prec.high(keymap.of([{ key: "Tab", run: acceptCompletion }])),
    snippetFieldKeys,
    // With filter:false CodeMirror ignores boost and preserves source order.
    // Put tags first so <det selects the template while retaining caller rows.
    autocompletion({
      override: [tagCompletionSource, ...sources],
      ...rows,
      optionClass: (option) =>
        [
          rows.optionClass?.(option) ?? "",
          commandLineRows.has(option) ? "cm-completion-line" : "",
        ]
          .filter(Boolean)
          .join(" "),
      addToOptions: [
        // First in the row's DOM, so a screen reader reads the line as it
        // will be written.
        { position: Number.MIN_SAFE_INTEGER, render: commandPart },
        ...(rows.addToOptions ?? []),
      ],
    }),
    calledOffOnLeaving,
    spaceAfterAccept,
    completionTheme,
  ];
}

/** Whether the row a key would take shows, by half of it at least; true with no list open. */
function isPickedSeen(view: EditorView): boolean {
  const list = view.state
    .facet(showTooltip)
    .map((tooltip) => tooltip && getTooltip(view, tooltip)?.dom)
    .find((dom) => dom?.classList.contains("cm-tooltip-autocomplete"));
  const { top, height } =
    list?.querySelector("[aria-selected]")?.getBoundingClientRect() ?? {};
  // Of no height where nothing is laid out, as in a test's DOM.
  if (top === undefined || !height) return true;
  const space = visibleSpace(view);
  const seen = Math.min(space.bottom, top + height) - Math.max(space.top, top);
  return seen >= height / 2;
}

/**
 * Closes a list that cannot be seen as a key comes that would act on it, and leaves the key to the
 * editor. CodeMirror puts a list that has no room beside its line off the window and keeps it open:
 * Enter, pressed for a new line, wrote its picked row into the text (UI-750).
 */
const unseenListKeys = Prec.highest(
  keymap.of(
    ["Enter", "Tab", "ArrowDown", "ArrowUp", "PageDown", "PageUp"].map(
      (key) => ({
        key,
        run: (view: EditorView) => {
          if (!isPickedSeen(view)) closeCompletion(view);
          return false;
        },
      }),
    ),
  ),
);

/** A whole command line's command (`/label`), ahead of its value. */
function commandPart(option: Completion): Node | null {
  const command = commandLineRows.get(option);
  if (command === undefined) return null;
  const part = document.createElement("span");
  part.className = "cm-completionCommand";
  part.textContent = command;
  return part;
}

const LIST_HEIGHT = `min(${FULL_HEIGHT}, var(${SPACE_HEIGHT}, ${FULL_HEIGHT}))`;

/** Every `reactOption` host, which `completionTheme` sizes to its part. */
const PART = "cm-completionPart";

// `@orz/ui`'s parts a row draws, as the app's build spells their classes.
const AVATAR = sel("orz-avatar");
const AVATAR_BADGE = sel("orz-avatar-badge");
const BADGE = sel("orz-badge");

/** What draws the parts of the rows made since, and takes down those of the rows gone. */
const undrawn: (() => void)[] = [];

/**
 * Draws a list's parts together, at the end of the task that makes its rows.
 *
 * CodeMirror reads how wide the list is, and shows it, in the next frame. Left
 * to React, each part is a task of its own, some frames later on a busy
 * machine: at every key the list came up without them and widened a row at a
 * time, over the window's edge until CodeMirror read it again (UI-772).
 *
 * Not on the spot: the rows are made in the midst of an update of the view,
 * and what React does at once includes the app's own effects that wait their
 * turn, where a dispatch to the view would throw.
 */
function drawTogether(draw: () => void) {
  if (undrawn.push(draw) > 1) return;
  queueMicrotask(() => {
    const parts = undrawn.splice(0);
    flushSync(() => {
      for (const part of parts) part();
    });
  });
}

/**
 * An `addToOptions` entry drawn by React, for a part of a row that a
 * hand-built DOM copy would drift from (an avatar, a status pill). `draw`
 * returns null for a row without one. `position` places the part among
 * CodeMirror's own: the icon is 20, the label 50, the detail 80.
 *
 * Each part is a React root of its own and sees no context from the
 * editor's tree, so `draw` wraps it in whatever providers it needs. Parts are
 * drawn by the time the list shows, which opens as wide as they make it: one
 * whose size comes later (a component loaded for it, an image given no width)
 * widens a list already up.
 *
 * CodeMirror gives no hook for a row leaving the DOM, so each root is
 * unmounted on a later render once its host is gone; the newest batch is
 * spared until it has had a chance to be attached.
 */
export function reactOption(
  position: number,
  className: string,
  draw: (completion: Completion) => ReactNode | null,
): { position: number; render: (completion: Completion) => Node | null } {
  const mounted: { host: HTMLElement; root: Root; settled: boolean }[] = [];
  return {
    position,
    render(completion) {
      for (let i = mounted.length - 1; i >= 0; i--) {
        const entry = mounted[i];
        if (entry === undefined || !entry.settled || entry.host.isConnected) {
          continue;
        }
        drawTogether(() => entry.root.unmount());
        mounted.splice(i, 1);
      }
      const node = draw(completion);
      if (node === null) return null;
      const host = document.createElement("span");
      host.className = `${PART} ${className}`;
      const root = createRoot(host);
      drawTogether(() => root.render(node));
      const entry = { host, root, settled: false };
      mounted.push(entry);
      queueMicrotask(() => {
        entry.settled = true;
      });
      return host;
    },
  };
}

/**
 * Row classes `completionTheme` draws, for `CompletionRows.optionClass` to
 * return. Whichever a row takes, its text starts where every other row's
 * does. On a whole command line a slash panel offers (`/label urgent`), the
 * drawn part stands after the command at its own width, not in the icon's
 * column; a `face` still takes the value's place.
 */
export const completionRowClass = {
  /**
   * A drawn part (an avatar) takes the type icon's place, centred on its
   * column; the label stays, set in the UI font rather than as code, and
   * the row centres its parts and grows to hold one taller than its line.
   * An `Avatar` there is sized to the row's line however deep the app
   * wrapped it, so the row keeps its height; one wearing an `AvatarBadge`
   * (an agent's) stands a step larger, its badge holding its icon in the
   * avatar's corner. Only the first part before the label is placed so.
   */
  drawn: "cm-completion-drawn",
  /**
   * A drawn icon (a status) takes the type icon's place, centred in its
   * column and on the row's line; an `svg` there is sized to the column.
   * The rest is a plain row's: the label stays code, and the row keeps its
   * height and its baseline, which a part after the detail (a status pill)
   * stands on with the detail. Only the first part before the label is
   * placed so.
   */
  icon: "cm-completion-icon",
  /**
   * The drawn part (a pill, a chip) shows the label itself, so the label
   * text is not printed; the type icon stays ahead of it, as in any row.
   * The row centres its parts and grows to hold one, as a drawn row does.
   * One too long for the row is cut at its end, as a label is; a `Badge`
   * there is set as one line of text, which an ellipsis can cut.
   */
  face: "cm-completion-face",
} as const;

/**
 * Panel styling. CodeMirror draws its icons through CSS `content`, and every
 * colour has to come from a theme variable so both palettes — and `.dark` —
 * follow without a rebuild.
 *
 * The list and its rows are drawn as a menu's are (`DropdownMenu`, a
 * `QueryBox`'s suggestions): the list inset from its frame, rows at the row
 * token's height and the item radius, and the picked row in the highlight fill
 * with the ring of a row the keys are on, which here they always are: Enter
 * takes it from the text, and a fill alone is barely off the popover. What only a coarse pointer changes comes from the editor's shell
 * (`code-editor.base.css`), as no `touch` variant reaches a theme.
 *
 * The package's own rows, a command and a tag, draw no type icon: a label
 * is what gets typed, from the character that opened the panel (`/assign`,
 * `<details>`), so a screen reader reads it and the typed text matches it,
 * and an icon of that character would show it twice. Their icon column
 * stays, empty, so their text starts where a drawn row's does. A caller adds
 * icons for its own `type`s with an `EditorView.theme` of its own, passed
 * next to `completionWith(...)`.
 */
export const completionTheme = EditorView.theme({
  ".cm-tooltip.cm-tooltip-autocomplete": {
    border: "none",
    borderRadius: "var(--orz-radius-overlay)",
    backgroundColor: "var(--orz-popover)",
    color: "var(--orz-popover-foreground)",
    "--orz-muted-foreground": "var(--orz-muted-foreground-raised)",
    boxShadow: "var(--orz-shadow-overlay)",
    overflow: "hidden",
    fontFamily: "var(--orz-font-ui)",
  },
  // The list and its rows are named in full: the base theme sets the list's
  // `10em`, its monospace and its rows' 1px padding and 1.2 line height
  // through `.cm-tooltip.cm-tooltip-autocomplete > ul`, which outranks a
  // shorter selector.
  ".cm-tooltip.cm-tooltip-autocomplete > ul": {
    // The base theme's cap, and no more than the space the list is seen in.
    maxWidth: `min(700px, 95vw, var(${SPACE_WIDTH}, 95vw))`,
    maxHeight: LIST_HEIGHT,
    padding: "var(--orz-spacing-lip)",
    // A picked row brought into view keeps the room at the list's end.
    scrollPaddingBlock: "var(--orz-spacing-lip)",
    fontFamily: "inherit",
    fontSize: "var(--orz-text-ui)",
  },
  // Code and words share a baseline, which centring them would not keep
  // across two faces, so the padding is what centres the line: half of what
  // the row's height leaves of it. A coarse pointer's row height comes in
  // through --orz-completion-row, which the editor the list opens in sets. The
  // gap is a QueryBox suggestion's, which leaves an avatar wider than the
  // icon column room before the name. No margin: the list opens inside the
  // editor, and in a markdown document an item stands off the one before it.
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": {
    display: "flex",
    margin: "0",
    alignItems: "baseline",
    gap: "0.5625rem",
    minHeight: "var(--orz-completion-row, var(--orz-spacing-row))",
    padding:
      "max(0px, (var(--orz-completion-row, var(--orz-spacing-row)) - var(--orz-text-ui--line-height)) / 2) 0.5625rem",
    borderRadius: "var(--orz-radius-item)",
    lineHeight: "var(--orz-text-ui--line-height)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--orz-color-highlight)",
    color: "var(--orz-foreground)",
    outline: "var(--orz-focus-width) var(--orz-focus-style) var(--orz-ring)",
    outlineOffset: "calc(-1 * var(--orz-focus-width))",
  },
  "@media (forced-colors: active)": {
    ".cm-tooltip.cm-tooltip-autocomplete": { border: "1px solid" },
    // Short of the space by that edge.
    ".cm-tooltip.cm-tooltip-autocomplete > ul": {
      maxHeight: `calc(${LIST_HEIGHT} - 2px)`,
    },
  },
  // Pointing at a row shows it can be clicked; Enter still takes the picked
  // one, which alone has the ring.
  "@media (hover: hover)": {
    ".cm-tooltip.cm-tooltip-autocomplete > ul > li:not([aria-selected]):hover":
      {
        backgroundColor:
          "color-mix(in oklab, var(--orz-color-highlight) 60%, transparent)",
      },
  },
  // Code a size down, as a QueryBox's suggestions set it: monospace at the
  // UI size stands larger than the words beside it. On its own shorter line,
  // so its face's taller ascent and descent stay inside the words' line
  // rather than stretching the row. A value longer than the row is cut at
  // its end, as a QueryBox's is; clipped on x alone, so the descent below
  // that shorter line is drawn rather than cut. The clip stands out past the
  // text by a padding the margin takes back, so a glyph wider than its
  // advance (the end row's `↵`, from a fallback face) is drawn whole.
  ".cm-completionLabel": {
    flex: "0 1 auto",
    minWidth: "0",
    overflowX: "clip",
    textOverflow: "ellipsis",
    paddingInline: "0.25em",
    marginInline: "-0.25em",
    fontFamily: "var(--orz-font-mono)",
    fontSize: "var(--orz-text-ui-sm)",
    lineHeight: "var(--orz-text-ui-sm--line-height)",
  },
  // Only the room the value leaves: a value too long for the row takes the
  // detail's room before it is cut itself.
  ".cm-completionDetail": {
    flex: "1 1 0",
    fontStyle: "normal",
    color: "var(--orz-muted-foreground)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "600" },
  // A drawn part has no baseline of its own to share, so it is centred, and
  // the row grows past its height by what the part needs. Named in full to
  // outrank the plain row.
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li.cm-completion-drawn, .cm-tooltip.cm-tooltip-autocomplete > ul > li.cm-completion-face":
    { alignItems: "center", paddingBlock: "0.25rem" },
  // A flex box, so an inline part (a Badge) stands at its own height rather
  // than on a line of the row's, whose descent would add a pixel below it.
  [`.${PART}`]: { display: "flex", alignItems: "center" },
  // The part in the icon's place takes the icon's column, and anything
  // wider (an avatar) is centred on it, reaching past it evenly into the
  // padding and the gap rather than pushing this one row's text along. It is
  // the row's first span: the icon is a div, and the label a later span.
  [`.cm-completion-drawn > .${PART}:first-of-type, .cm-completion-icon > .${PART}:first-of-type`]:
    {
      flex: "none",
      width: "0.875rem",
      justifyContent: "center",
    },
  // An icon row keeps the plain row's baseline, so its part stands on it
  // rather than being centred in the row: an empty character holds the
  // row's line, in its face, and the icon is centred on that line.
  [`.cm-completion-icon > .${PART}:first-of-type::before`]: {
    content: "'\\200b'",
  },
  // An icon is as wide as the column, whatever size the app drew. A line
  // shorter than that is not stretched by it: the icon reaches past the line
  // evenly, into the row's padding.
  // The first span again, said without `:first-of-type`: with an `svg` after
  // that, Chromium restyles every icon of the page whenever the first or the
  // last element of the page changes (UI-614).
  [`.cm-completion-icon > .${PART}:not(:where(span) ~ .${PART}) > svg`]: {
    flex: "none",
    width: "0.875rem",
    height: "0.875rem",
    marginBlock: "min(0px, (1lh - 0.875rem) / 2)",
  },
  // An avatar in the icon's place is sized to the line of the row's words,
  // whatever size the app drew and however deep it wrapped it, as a QueryBox
  // value row's is: a person's row stands as tall as the rows around it, and
  // a person is as big here as in a search box.
  [`.cm-completion-drawn .${PART} ${AVATAR}`]: {
    width: "1.125rem",
    height: "1.125rem",
  },
  // One wearing an `AvatarBadge` (an agent's) stands a step larger, and its
  // badge at the size that holds an icon rather than the dot the avatar's
  // own `size` may make it. The badge stays in the avatar's corner, short of
  // the label.
  [`.cm-completion-drawn .${PART} ${AVATAR}:has(> ${AVATAR_BADGE})`]: {
    width: "1.25rem",
    height: "1.25rem",
  },
  [`.cm-completion-drawn .${PART} ${AVATAR} > ${AVATAR_BADGE}`]: {
    width: "0.625rem",
    height: "0.625rem",
  },
  [`.cm-completion-drawn .${PART} ${AVATAR} > ${AVATAR_BADGE} > svg`]: {
    display: "block",
    width: "0.5rem",
    height: "0.5rem",
  },
  ".cm-completion-drawn .cm-completionIcon, .cm-completion-icon .cm-completionIcon, .cm-completion-face .cm-completionLabel":
    { display: "none" },
  // A face's part stands where the label would, and the icon ahead of it, as
  // a QueryBox value row draws its type's icon before a chip. CodeMirror puts
  // a caller's parts before its own icon at one position.
  ".cm-completion-face .cm-completionIcon": { order: "-1" },
  // A face too long for the row is cut at its end, as a label is: the part
  // takes the room left, and a `Badge` in it is set as one line of text
  // rather than a flex box, whose text no ellipsis can reach. Its line fills
  // the chip inside its edge, so its words stand where the flex box
  // centred them.
  [`.cm-completion-face > .${PART}`]: { minWidth: "0" },
  [`.cm-completion-face > .${PART} ${BADGE}`]: {
    display: "block",
    minWidth: "0",
    flexShrink: "1",
    paddingBlock: "0",
    lineHeight: "calc(var(--orz-spacing-chip) - 2px)",
    textOverflow: "ellipsis",
  },
  ".cm-completion-drawn .cm-completionLabel": {
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
  },
  // One column every row shares, as wide as a QueryBox suggestion's icon.
  ".cm-completionIcon": {
    flex: "none",
    width: "0.875rem",
    paddingInline: "0",
    opacity: "1",
  },
  // The column holds the row's line, in the row's face, whether or not its
  // type draws an icon: a row with neither an icon nor a detail would stand
  // on its label's shorter line, its code a pixel off every other row's.
  // CodeMirror and callers draw an icon in ::after.
  ".cm-completionIcon::before": { content: "'\\200b'" },
  // A whole line's command, set as the label's code is.
  ".cm-completionCommand": {
    flex: "none",
    fontFamily: "var(--orz-font-mono)",
    fontSize: "var(--orz-text-ui-sm)",
    lineHeight: "var(--orz-text-ui-sm--line-height)",
  },
  // A whole line reads as it will be written: the icon column, the command,
  // then the value as the row draws it, and the detail.
  ".cm-completion-line .cm-completionIcon": { order: "-2" },
  ".cm-completion-line .cm-completionCommand": { order: "-1" },
  // The column holds the line's start in every row, drawn or not.
  ".cm-completion-line.cm-completion-drawn .cm-completionIcon, .cm-completion-line.cm-completion-icon .cm-completionIcon":
    { display: "block" },
  // A drawn part stands after the command at its own width, not in the icon column.
  [`.cm-completion-line.cm-completion-drawn > .${PART}, .cm-completion-line.cm-completion-icon > .${PART}`]:
    { width: "auto", justifyContent: "flex-start" },
});
