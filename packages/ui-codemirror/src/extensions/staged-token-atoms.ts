import "#base/staged-token.css";
import "#look/staged-token.css";
import { isolateHistory } from "@codemirror/commands";
import {
  type AnnotationType,
  type ChangeSet,
  EditorSelection,
  EditorState,
  type Extension,
  Prec,
  type Range,
  StateEffect,
  StateField,
  Transaction,
  type TransactionSpec,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  type Rect,
  showTooltip,
  type TooltipView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { pictureUrl } from "@orz/ui/lib/picture";
import { setSlot } from "@orz/ui/names";
import {
  CircleAlertIcon,
  FileIcon,
  HourglassIcon,
  ImageIcon,
  LoaderCircleIcon,
  type LucideIcon,
} from "lucide-react";
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { StagedFile } from "../hooks/use-staged-files.ts";
import { stagedEntry, stagedKeys } from "../lib/staged-keys.ts";
import { partClass, sel } from "../names.ts";
import {
  caretToolbar,
  createToolbarDom,
  toolbarButton,
  toolbarTheme,
  wireToolbar,
} from "./editor-toolbar.ts";
import {
  escapeLinkText,
  type StagedTokenRange,
  stagedTokenRanges,
  stagedUnitGap,
} from "./staged-tokens.ts";

/** A unit — a token and its spaces — for `atomicRanges`; never drawn. */
const unit = Decoration.mark({});

/** The staging's files changed without the text: a status, or a `clear`. */
const refreshChips = StateEffect.define<null>();
const pressChip = StateEffect.define<StagedTokenRange>();
const closeToolbar = StateEffect.define<null>();
const expandChip = StateEffect.define<{ from: number; to: number }>();
const collapseChip = StateEffect.define<null>();
const thumbnailBroke = StateEffect.define<string>();

type Segment = { from: number; to: number };

function inSegment(range: StagedTokenRange, segment: Segment | null): boolean {
  return segment !== null && range.from < segment.to && range.to > segment.from;
}

/** Every placeholder of a staged file, parsed again only when that can change. */
const rangesField = StateField.define<StagedTokenRange[]>({
  create: (state) =>
    stagedTokenRanges(state.doc.toString(), state.facet(stagedKeys)),
  update: (value, tr) =>
    tr.docChanged || tr.effects.some((e) => e.is(refreshChips))
      ? stagedTokenRanges(tr.state.doc.toString(), tr.state.facet(stagedKeys))
      : value,
});

/**
 * The placeholder Edit text opened as markdown, which is drawn and edited as
 * text until the selection leaves it.
 */
const expandedField = StateField.define<Segment | null>({
  create: () => null,
  update(value, tr) {
    let next = value;
    if (next !== null && tr.docChanged) {
      // Text typed at either edge falls outside: the placeholder starts at
      // its `!` or `[` and ends at its `)`.
      next = {
        from: tr.changes.mapPos(next.from, 1),
        to: tr.changes.mapPos(next.to, -1),
      };
    }
    for (const effect of tr.effects) {
      if (effect.is(expandChip)) next = effect.value;
      else if (effect.is(collapseChip)) next = null;
    }
    if (next === null || next.from >= next.to) return null;
    const main = tr.state.selection.main;
    return main.from < next.from || main.to > next.to ? null : next;
  },
});

/** The unit the selection covers exactly, as Shift+←/→ over it leaves it. */
function selectedUnit(state: EditorState): StagedTokenRange | null {
  const main = state.selection.main;
  if (main.empty) return null;
  const expanded = state.field(expandedField);
  return (
    state
      .field(rangesField)
      .find(
        (r) =>
          !inSegment(r, expanded) &&
          r.unitFrom <= main.from &&
          main.from <= r.from &&
          main.to === r.unitTo,
      ) ?? null
  );
}

/** The unit whose toolbar is up: its chip was pressed, or selected alone. */
const toolbarField = StateField.define<StagedTokenRange | null>({
  create: () => null,
  update(value, tr) {
    // A press comes with the caret it puts after the chip, which on its own
    // would close the toolbar.
    for (const effect of tr.effects) {
      if (effect.is(pressChip)) return effect.value;
    }
    if (tr.docChanged || tr.effects.some((e) => e.is(closeToolbar))) {
      return null;
    }
    // Only a selection that moved: Escape closes the toolbar over a chip
    // selected alone, and the same selection set again must not reopen it.
    if (
      tr.selection !== undefined &&
      !tr.selection.eq(tr.startState.selection)
    ) {
      return selectedUnit(tr.state);
    }
    if (value !== null && tr.effects.some((e) => e.is(refreshChips))) {
      return (
        tr.state.field(rangesField).find((r) => r.from === value.from) ?? null
      );
    }
    return value;
  },
  provide: (field) =>
    showTooltip.from(field, (unit) =>
      unit === null ? null : caretToolbar(unit.from, createChipToolbar),
    ),
});

/** The keys whose thumbnail the browser could not draw (HEIC, say). */
const brokenField = StateField.define<ReadonlySet<string>>({
  create: () => new Set(),
  update(value, tr) {
    let next = value;
    for (const effect of tr.effects) {
      if (effect.is(thumbnailBroke) && !next.has(effect.value)) {
        next = new Set([...next, effect.value]);
      }
    }
    return next;
  },
});

type ChipStatus = "staged" | "uploading" | "failed";

type ChipSpec = {
  key: string;
  /** Null when the editor was given no `entry`, or it knows no such file. */
  file: File | null;
  /** The `![…]` form. */
  image: boolean;
  /** The link text as it reads. */
  name: string;
  /** A pasted screenshot under the name the editor gave it: no name drawn. */
  nameless: boolean;
  thumbnail: boolean;
  status: ChipStatus;
  error: string;
  /** The space before the unit's token, where the sent text keeps it. */
  leading: boolean;
  /** The space after the unit's token, where the sent text keeps it. */
  trailing: boolean;
  /** Where the token starts in its unit: past the space before it, if any. */
  start: number;
  selected: boolean;
  pressed: boolean;
};

/** Link text as it reads: markdown's escapes undone, whitespace run together. */
function readName(label: string): string {
  // \x60 is the backtick, as in escapeLinkText.
  return label.replace(/\\([!-/:-@[-\x60{-~])/g, "$1").replace(/\s+/g, " ");
}

function specOf(
  state: EditorState,
  range: StagedTokenRange,
  spaces: { leading: boolean; trailing: boolean },
): ChipSpec {
  const doc = state.doc;
  const label = doc.sliceString(range.labelFrom, range.labelTo);
  const staged = state.facet(stagedEntry)(range.key);
  const image = doc.sliceString(range.from, range.from + 1) === "!";
  const status: ChipStatus = staged?.status ?? "staged";
  const thumbnail =
    staged !== undefined && image && !state.field(brokenField).has(range.key);
  const toolbar = state.field(toolbarField);
  return {
    key: range.key,
    file: staged?.file ?? null,
    image,
    name: readName(label),
    // The same test `resolveStagedTokens` makes for a name nobody rewrote.
    nameless:
      thumbnail &&
      staged.renamed &&
      label === escapeLinkText(staged.file.name) &&
      status !== "failed",
    thumbnail,
    status,
    error: staged?.error ?? "",
    ...spaces,
    start: range.from - range.unitFrom,
    selected: state.selection.ranges.some(
      (s) => !s.empty && s.from <= range.from && s.to >= range.to,
    ),
    pressed: toolbar !== null && toolbar.from === range.from,
  };
}

/** What a screen reader hears for a chip, and its toolbar's name. */
function spoken(spec: ChipSpec): string {
  const kind = spec.image ? "Image" : "File";
  const what = spec.nameless
    ? "Pasted image"
    : spec.name === ""
      ? kind
      : `${kind}: ${spec.name}`;
  if (spec.status === "uploading") return `${what}, uploading`;
  if (spec.status === "failed") return `${what}, not uploaded`;
  return what;
}

const CHIP = sel("orz-staged-token");

/**
 * The name's head gives way to an ellipsis; its last 8 characters, the
 * extension among them, always show.
 */
const NAME_TAIL = 8;

/**
 * Selected or pressed, which change on a chip already drawn: attributes on
 * the chip and on the spaces it draws, which the look reads.
 */
function markChip(chip: HTMLElement, spec: ChipSpec) {
  chip.toggleAttribute("data-selected", spec.selected);
  chip.toggleAttribute("data-pressed", spec.pressed);
}

function space(selected: boolean): HTMLElement {
  const dom = document.createElement("span");
  setSlot(dom, "staged-token-space");
  dom.className = partClass("staged-token-space");
  dom.toggleAttribute("data-selected", selected);
  dom.textContent = " ";
  return dom;
}

/** The React roots drawing a chip's icons, by the widget's DOM. */
const iconRoots = new WeakMap<HTMLElement, Root[]>();

function chipOf(dom: HTMLElement): HTMLElement | null {
  return dom.matches(CHIP) ? dom : dom.querySelector<HTMLElement>(CHIP);
}

function sameLook(a: ChipSpec, b: ChipSpec): boolean {
  return (
    a.key === b.key &&
    a.file === b.file &&
    a.image === b.image &&
    a.name === b.name &&
    a.nameless === b.nameless &&
    a.thumbnail === b.thumbnail &&
    a.status === b.status &&
    a.error === b.error &&
    a.leading === b.leading &&
    a.trailing === b.trailing &&
    a.start === b.start
  );
}

class ChipWidget extends WidgetType {
  readonly spec: ChipSpec;

  constructor(spec: ChipSpec) {
    super();
    this.spec = spec;
  }

  override eq(other: ChipWidget): boolean {
    return (
      sameLook(this.spec, other.spec) &&
      this.spec.selected === other.spec.selected &&
      this.spec.pressed === other.spec.pressed
    );
  }

  /** Selected or pressed: the same chip, marked otherwise. */
  override updateDOM(dom: HTMLElement, _view: EditorView, from: this): boolean {
    if (!sameLook(this.spec, from.spec)) return false;
    const chip = chipOf(dom);
    if (chip === null) return false;
    markChip(chip, this.spec);
    for (const gap of dom.querySelectorAll(sel("orz-staged-token-space"))) {
      gap.toggleAttribute("data-selected", this.spec.selected);
    }
    return true;
  }

  override toDOM(view: EditorView): HTMLElement {
    const spec = this.spec;
    const roots: Root[] = [];
    const drawn = (icon: LucideIcon) => {
      const host = document.createElement("span");
      host.setAttribute("aria-hidden", "true");
      const root = createRoot(host);
      root.render(createElement(icon));
      roots.push(root);
      return host;
    };

    const chip = document.createElement("span");
    setSlot(chip, "staged-token");
    chip.className = partClass("staged-token");
    chip.dataset.state = spec.status;
    markChip(chip, spec);
    // As `resolve` words the error it throws.
    chip.title =
      spec.status === "failed" ? `${spec.name}: ${spec.error}` : spec.name;

    if (spec.status === "failed") {
      const alert = drawn(CircleAlertIcon);
      setSlot(alert, "staged-token-alert");
      alert.className = partClass("staged-token-alert");
      chip.append(alert);
    }

    const named = !spec.nameless && spec.name !== "";
    chip.toggleAttribute("data-named", named);
    let face: HTMLElement;
    if (spec.thumbnail && spec.file !== null) {
      const img = document.createElement("img");
      setSlot(img, "staged-token-thumbnail");
      img.decoding = "async";
      img.alt = "";
      img.className = partClass("staged-token-thumbnail");
      const key = spec.key;
      img.addEventListener("error", () => thumbnailFailed(view, key), {
        once: true,
      });
      const url = view.plugin(chipView)?.thumbnail(key, spec.file) ?? "";
      if (typeof url === "string") img.src = url;
      else {
        // An <img> without a `src` reports no error, which would leave the chip its icon for good.
        url.then((read) => {
          img.src = read;
        });
      }
      face = img;
    } else {
      face = drawn(spec.image ? ImageIcon : FileIcon);
      setSlot(face, "staged-token-icon");
      face.className = partClass("staged-token-icon");
    }
    if (spec.status === "uploading") {
      // The face keeps its place, so the line does not move.
      const box = document.createElement("span");
      setSlot(box, "staged-token-face");
      box.className = partClass("staged-token-face");
      const spinner = drawn(LoaderCircleIcon);
      setSlot(spinner, "staged-token-spinner");
      spinner.className = partClass("staged-token-spinner");
      const hourglass = drawn(HourglassIcon);
      setSlot(hourglass, "staged-token-hourglass");
      hourglass.className = partClass("staged-token-hourglass");
      box.append(face, spinner, hourglass);
      chip.append(box);
    } else {
      chip.append(face);
    }

    const said = document.createElement("span");
    setSlot(said, "staged-token-said");
    said.className = partClass("staged-token-said");
    said.textContent = spoken(spec);
    chip.append(said);
    if (named) {
      const shown = document.createElement("span");
      setSlot(shown, "staged-token-name");
      shown.setAttribute("aria-hidden", "true");
      const chars = [...spec.name];
      if (chars.length > NAME_TAIL) {
        const head = document.createElement("span");
        setSlot(head, "staged-token-name-head");
        head.className = partClass("staged-token-name-head");
        head.textContent = chars.slice(0, -NAME_TAIL).join("");
        shown.append(head, chars.slice(-NAME_TAIL).join(""));
      } else {
        shown.textContent = spec.name;
      }
      chip.append(shown);
    }

    let dom = chip;
    if (spec.trailing) {
      // The space after the chip, drawn with it, so a line never breaks
      // between the two and starts with that space.
      dom = document.createElement("span");
      setSlot(dom, "staged-token-unit");
      dom.className = partClass("staged-token-unit");
      dom.dataset.space = "after";
      dom.append(chip, space(spec.selected));
    }
    if (spec.leading) {
      // The space before the chip, drawn inside the widget too: between the
      // two, the browser's caret would rest inside the unit, and the filter
      // would move what an input method composes there out from under it.
      // A line may still break before the chip.
      const outer = document.createElement("span");
      outer.dataset.space = "before";
      outer.append(space(spec.selected), dom);
      dom = outer;
    }
    iconRoots.set(dom, roots);
    return dom;
  }

  /**
   * The token's start, inside the unit: where the chip, and the space after
   * it, start. The toolbar is anchored there.
   */
  override coordsAt(dom: HTMLElement, pos: number): Rect | null {
    if (pos === 0 || pos !== this.spec.start) return null;
    const body = this.spec.leading ? dom.lastElementChild : dom;
    const rect = body?.getClientRects()[0];
    if (rect === undefined) return null;
    return {
      left: rect.left,
      right: rect.left,
      top: rect.top,
      bottom: rect.bottom,
    };
  }

  /** A press is CodeMirror's and the browser's first, for the caret and focus. */
  override ignoreEvent(): boolean {
    return false;
  }

  override destroy(dom: HTMLElement): void {
    const roots = iconRoots.get(dom);
    if (roots === undefined) return;
    iconRoots.delete(dom);
    // React refuses to unmount a root synchronously while it renders.
    queueMicrotask(() => {
      for (const root of roots) root.unmount();
    });
  }
}

function thumbnailFailed(view: EditorView, key: string) {
  queueMicrotask(() => {
    if (!view.state.field(brokenField, false)?.has(key)) {
      view.dispatch({ effects: thumbnailBroke.of(key) });
    }
  });
}

type Chips = { decorations: DecorationSet; atoms: DecorationSet };

function buildChips(state: EditorState): Chips {
  const doc = state.doc;
  const expanded = state.field(expandedField);
  const decorations: Range<Decoration>[] = [];
  const atoms: Range<Decoration>[] = [];
  // The spaces drawn are the ones `resolveStagedTokens` keeps: it tracks
  // what the sent text ends with so far, and so does this.
  let sentEnd = "";
  let last = 0;
  for (const range of state.field(rangesField)) {
    if (range.unitFrom > last) {
      sentEnd = doc.sliceString(range.unitFrom - 1, range.unitFrom);
    }
    const leading =
      range.unitFrom < range.from && sentEnd !== "" && !/\s/.test(sentEnd);
    const after = doc.sliceString(range.unitTo, range.unitTo + 1);
    const trailing = range.unitTo > range.to && /\S/.test(after);
    sentEnd = trailing ? " " : ")";
    last = range.unitTo;
    if (inSegment(range, expanded)) continue;
    atoms.push(unit.range(range.unitFrom, range.unitTo));
    // The whole unit, a space the sent text drops included: no place the
    // browser's caret can rest then lies inside it.
    decorations.push(
      Decoration.replace({
        widget: new ChipWidget(specOf(state, range, { leading, trailing })),
      }).range(range.unitFrom, range.unitTo),
    );
  }
  return {
    decorations: Decoration.set(decorations, true),
    atoms: Decoration.set(atoms),
  };
}

/**
 * The chips, and the units as atoms. A field rather than a plugin: link text
 * may run onto a second line (Enter under Edit text), and only decorations
 * given directly may replace across a line break.
 */
const chipsField = StateField.define<Chips>({
  create: buildChips,
  update(value, tr) {
    const before = tr.startState;
    const after = tr.state;
    if (
      tr.docChanged ||
      tr.selection !== undefined ||
      tr.effects.some((e) => e.is(refreshChips)) ||
      before.field(rangesField) !== after.field(rangesField) ||
      before.field(toolbarField) !== after.field(toolbarField) ||
      before.field(expandedField) !== after.field(expandedField) ||
      before.field(brokenField) !== after.field(brokenField)
    ) {
      return buildChips(after);
    }
    return value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (chips) => chips.decorations),
    EditorView.atomicRanges.of((view) => view.state.field(field).atoms),
  ],
});

function chipAt(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest(CHIP) : null;
}

/** The unit a chip on screen, or a space it draws, belongs to. */
function unitOf(view: EditorView, chip: Element): StagedTokenRange | null {
  // A widget's position is where it starts, which is its unit's.
  const pos = view.posAtDOM(chip);
  const expanded = view.state.field(expandedField);
  return (
    view.state
      .field(rangesField)
      .find((r) => r.unitFrom === pos && !inSegment(r, expanded)) ?? null
  );
}

type Side = "before" | "after";

/** The side of its chip a space on screen stands on, if `target` is one. */
function sideOf(target: EventTarget | null): Side | null {
  if (!(target instanceof HTMLElement) || chipAt(target) !== null) return null;
  return (target.dataset.space as Side | undefined) ?? null;
}

/**
 * A plain press on a space a chip draws puts the caret at its unit's end on
 * that side. CodeMirror's hit test takes the space before the chip for a box
 * of its own, whose right half it reads as the unit's far end; a finger's tap
 * leaves the browser's caret inside the widget, which reads as the unit's
 * start whichever space it was on.
 */
function pressSpace(view: EditorView, range: StagedTokenRange, side: Side) {
  const selection = view.state.selection;
  if (selection.ranges.length > 1 || !selection.main.empty) return;
  const anchor = side === "before" ? range.unitFrom : range.unitTo;
  if (selection.main.head === anchor) return;
  view.dispatch({ selection: { anchor }, userEvent: "select.pointer" });
}

/** A thumbnail's address, a promise until an SVG has been read, and what gives it back. */
type Thumbnail = { file: File } & ReturnType<typeof pictureUrl>;

/**
 * A press that went down on a chip or a space it draws, told by where its unit
 * starts: the element pressed may be gone by the time it is let go. Going down
 * moves the caret, which closes the toolbar of the chip pressed before or
 * folds up the placeholder Edit text opened, and CodeMirror draws a chip right
 * after the one that changed anew.
 */
type Press = {
  unitFrom: number;
  /** The side of a space that was pressed; null for the chip itself. */
  side: Side | null;
  /** Under a selection, which is that selection's to drag. */
  covered: boolean;
  x: number;
  y: number;
  touch: boolean;
};

function isPlain(event: MouseEvent): boolean {
  return (
    event.button === 0 &&
    !(event.shiftKey || event.altKey || event.ctrlKey || event.metaKey)
  );
}

/** How far a mouse may slip, in px, and still have pressed where it went down. */
const SLIP = 4;

/**
 * The thumbnails' addresses by key, given back once the text no longer
 * places the key; and what of a chip a press went down on.
 */
const chipView = ViewPlugin.fromClass(
  class {
    thumbnails = new Map<string, Thumbnail>();
    pressing: Press | null = null;

    thumbnail(key: string, file: File): string | Promise<string> {
      const known = this.thumbnails.get(key);
      if (known?.file === file) return known.url;
      known?.revoke();
      const made: Thumbnail = { file, ...pictureUrl(file) };
      this.thumbnails.set(key, made);
      if (typeof made.url !== "string") {
        // The chip is drawn anew as its file goes up, and is not to blink then.
        made.url.then((url) => {
          made.url = url;
        });
      }
      return made.url;
    }

    update(update: ViewUpdate) {
      if (this.pressing !== null && update.docChanged) {
        const { pressing } = this;
        pressing.unitFrom = update.changes.mapPos(pressing.unitFrom, 1);
      }
      const ranges = update.state.field(rangesField);
      if (ranges === update.startState.field(rangesField)) return;
      const placed = new Set(ranges.map((r) => r.key));
      for (const [key, { revoke }] of this.thumbnails) {
        if (placed.has(key)) continue;
        revoke();
        this.thumbnails.delete(key);
      }
    }

    /** The press is over, and counts if it was let go where it went down. */
    release(event: MouseEvent, view: EditorView) {
      const { pressing } = this;
      this.pressing = null;
      if (pressing === null || pressing.covered || !isPlain(event)) return;
      // The line may have moved from under the pointer in between, as the
      // placeholder Edit text opened is longer than its chip: then where the
      // pointer is says more than what is there now. A finger that moved
      // scrolls, and its tap comes to nothing by itself.
      const still =
        pressing.touch ||
        Math.max(
          Math.abs(event.clientX - pressing.x),
          Math.abs(event.clientY - pressing.y),
        ) <= SLIP;
      if (!still) {
        const on = chipAt(event.target) ?? event.target;
        if (!(on instanceof Element) || sideOf(on) !== pressing.side) return;
        if (unitOf(view, on)?.unitFrom !== pressing.unitFrom) return;
      }
      const expanded = view.state.field(expandedField);
      const range = view.state
        .field(rangesField)
        .find(
          (r) => r.unitFrom === pressing.unitFrom && !inSegment(r, expanded),
        );
      if (range === undefined) return;
      if (pressing.side !== null) {
        pressSpace(view, range, pressing.side);
        return;
      }
      view.dispatch({
        selection: { anchor: range.unitTo },
        effects: pressChip.of(range),
        userEvent: "select.pointer",
      });
    }

    destroy() {
      this.pressing = null;
      for (const { revoke } of this.thumbnails.values()) revoke();
      this.thumbnails.clear();
    }
  },
  {
    eventHandlers: {
      // Noted, not handled: CodeMirror and the browser still place the caret
      // and take focus (a phone's keyboard opens on it), and a chip under a
      // selection is that selection's to drag.
      pointerdown(event, view) {
        this.pressing = null;
        const side = sideOf(event.target);
        const on = side === null ? chipAt(event.target) : event.target;
        const range = on instanceof Element ? unitOf(view, on) : null;
        if (range === null) return false;
        const covered = view.state.selection.ranges.some(
          (r) => !r.empty && r.from <= range.from && r.to >= range.to,
        );
        const press: Press = {
          unitFrom: range.unitFrom,
          side,
          covered,
          x: event.clientX,
          y: event.clientY,
          touch: event.pointerType === "touch",
        };
        this.pressing = press;
        // A browser clicks what the press went down on, and nothing where
        // that element is gone since. The click comes in the task of the
        // mouseup, on a finger's tap as well, so by the next one it is known.
        view.contentDOM.ownerDocument.addEventListener(
          "mouseup",
          (up) =>
            setTimeout(() => {
              if (this.pressing === press) this.release(up, view);
            }),
          { capture: true, once: true },
        );
        return false;
      },
      // After the press has placed the caret, on a mouse and a finger alike.
      click(event, view) {
        const side = sideOf(event.target);
        if (this.pressing !== null) this.release(event, view);
        else if (side !== null && isPlain(event)) {
          // A finger that went down beside the space it is taken to tap.
          const range = unitOf(view, event.target as Element);
          if (range !== null) pressSpace(view, range, side);
        }
        return false;
      },
    },
  },
);

function toolbarOf(view: EditorView): HTMLElement | null {
  return view.dom.querySelector<HTMLElement>(".cm-staged-file-toolbar");
}

/**
 * The selection out of the unit Edit text opened, as it closes again: an end
 * inside it goes after it, where the caret may rest.
 */
function collapsing(state: EditorState, segment: Segment): TransactionSpec {
  const range = state.field(rangesField).find((r) => inSegment(r, segment));
  if (range === undefined) return {};
  const out = (pos: number) =>
    range.unitFrom < pos && pos < range.unitTo ? range.unitTo : pos;
  return {
    selection: EditorSelection.create(
      state.selection.ranges.map((r) =>
        EditorSelection.range(out(r.anchor), out(r.head)),
      ),
      state.selection.mainIndex,
    ),
  };
}

/**
 * Close what Edit text opened, and the toolbar: Escape, or focus leaving
 * the editor. False when neither was open.
 */
function closeAll(view: EditorView): boolean {
  const expanded = view.state.field(expandedField, false) ?? null;
  const toolbar = view.state.field(toolbarField, false) ?? null;
  if (expanded === null && toolbar === null) return false;
  view.dispatch({
    ...(expanded === null ? {} : collapsing(view.state, expanded)),
    effects: [
      ...(expanded === null ? [] : [collapseChip.of(null)]),
      ...(toolbar === null ? [] : [closeToolbar.of(null)]),
    ],
  });
  return true;
}

function leave(view: EditorView) {
  // Focus moves arrive in the middle of DOM work CodeMirror may itself be
  // doing; dispatching from inside it would throw.
  queueMicrotask(() => closeAll(view));
}

function editText(view: EditorView) {
  const range = view.state.field(toolbarField, false);
  if (!range) return;
  view.dispatch({
    selection: EditorSelection.single(range.labelFrom, range.labelTo),
    effects: [
      expandChip.of({ from: range.from, to: range.to }),
      closeToolbar.of(null),
    ],
    scrollIntoView: true,
    userEvent: "select",
  });
  view.focus();
}

/** As Backspace after the chip: the unit goes, spaced as `wholeTokenFilter` leaves it. */
function removeChip(view: EditorView) {
  const range = view.state.field(toolbarField, false);
  if (!range) return;
  view.dispatch({
    changes: { from: range.unitFrom, to: range.unitTo },
    selection: { anchor: range.unitFrom },
    scrollIntoView: true,
    userEvent: "delete.backward",
  });
  view.focus();
}

function createChipToolbar(view: EditorView): TooltipView {
  const dom = createToolbarDom("cm-staged-file-toolbar", "");
  const edit = toolbarButton("Edit text");
  edit.tabIndex = 0;
  const remove = toolbarButton("Remove");
  dom.append(edit, remove);
  wireToolbar(view, dom, {
    onReturn: () => view.focus(),
    onDismiss: () => leave(view),
  });
  edit.addEventListener("click", () => editText(view));
  remove.addEventListener("click", () => removeChip(view));
  const sync = () => {
    const range = view.state.field(toolbarField, false);
    if (range) {
      const spec = specOf(view.state, range, {
        leading: false,
        trailing: false,
      });
      dom.setAttribute("aria-label", spoken(spec));
    }
  };
  sync();
  return { dom, update: sync };
}

const chipKeymap = Prec.highest(
  keymap.of([
    {
      // Only while there is something to close; otherwise Escape is still
      // the editor's cancel.
      key: "Escape",
      run: closeAll,
    },
    {
      key: "Mod-.",
      run: (view) => {
        if (!view.state.field(toolbarField, false)) return false;
        toolbarOf(view)?.querySelector<HTMLElement>("button")?.focus();
        return true;
      },
    },
  ]),
);

/** The annotations a rewritten transaction carries over from the original. */
const KEPT_ANNOTATIONS: AnnotationType<unknown>[] = [
  Transaction.userEvent,
  Transaction.addToHistory,
  Transaction.remote,
  isolateHistory,
];

type Edit = {
  from: number;
  to: number;
  insert: string;
  /** Each original change merged into this one: where its text began
   * in the original result, how long it is, and where it sits in `insert`. */
  parts: Array<{ fromB: number; length: number; offset: number }>;
};

/**
 * One change, kept whole-unit: an insertion inside a unit moves to its end,
 * a change that covers part of a token grows to cover its whole unit, and
 * one that reaches only a unit's spaces shrinks to leave them — Enter
 * trims the spaces around the caret, and growing that would take the file.
 */
function adjust(
  fromA: number,
  toA: number,
  units: StagedTokenRange[],
): { from: number; to: number } {
  let from = fromA;
  let to = toA;
  for (const u of units) {
    if (from === to) {
      if (u.unitFrom < from && from < u.unitTo) from = to = u.unitTo;
    } else if (from < u.to && to > u.from) {
      if (from > u.unitFrom || to < u.unitTo) {
        from = Math.min(from, u.unitFrom);
        to = Math.max(to, u.unitTo);
      }
    } else if (from < u.unitTo && to > u.unitFrom) {
      if (to <= u.from) to = u.unitFrom;
      else from = u.unitTo;
    }
  }
  return { from, to };
}

/** Whether `from`–`to` is exactly one unit, or several that touch. */
function isUnitRun(
  from: number,
  to: number,
  units: StagedTokenRange[],
): boolean {
  let at = from;
  for (const u of units) {
    if (u.unitFrom < at) continue;
    if (u.unitFrom > at) return false;
    at = u.unitTo;
    if (at === to) return true;
  }
  return false;
}

/**
 * Keep every unit whole against edits that do not move the caret through
 * it — Mod-D selecting `png` inside a token, then typing, for instance — and
 * leave the words around a deleted unit spaced as they read. The placeholder
 * Edit text opened is text until it closes. Undo and redo never come here:
 * history dispatches them with `filter: false`, and replays only what
 * already passed through here.
 */
function wholeTokenFilter(knows: (key: string) => boolean): Extension {
  return EditorState.transactionFilter.of(
    (tr): Transaction | TransactionSpec => {
      if (!tr.docChanged) return tr;
      const text = tr.startState.doc.toString();
      const expanded = tr.startState.field(expandedField, false) ?? null;
      const units = stagedTokenRanges(text, knows).filter(
        (u) => !inSegment(u, expanded),
      );
      if (units.length === 0) return tr;

      const edits: Edit[] = [];
      let changed = false;
      tr.changes.iterChanges((fromA, toA, fromB, _toB, inserted) => {
        const { from, to } = adjust(fromA, toA, units);
        if (from !== fromA || to !== toA) changed = true;
        const insert = inserted.toString();
        edits.push({
          from,
          to,
          insert,
          parts: [{ fromB, length: insert.length, offset: 0 }],
        });
      });

      edits.sort((a, b) => a.from - b.from);
      const merged: Edit[] = [];
      for (const edit of edits) {
        const last = merged.at(-1);
        if (last !== undefined && edit.from < last.to) {
          const offset = last.insert.length;
          last.to = Math.max(last.to, edit.to);
          last.insert += edit.insert;
          for (const part of edit.parts) {
            last.parts.push({ ...part, offset: part.offset + offset });
          }
        } else {
          merged.push({ ...edit, parts: [...edit.parts] });
        }
      }
      // Units deleted and nothing typed: the words on each side may need a
      // space to keep apart. The caret stays on the side it came from, past
      // the space for Backspace and in front of it for Delete.
      const forward = tr.isUserEvent("delete.forward");
      for (const edit of merged) {
        if (edit.insert !== "" || !isUnitRun(edit.from, edit.to, units)) {
          continue;
        }
        const gap = stagedUnitGap(text, edit.from, edit.to);
        if (gap === "") continue;
        edit.insert = gap;
        if (!forward) {
          for (const part of edit.parts) part.offset = gap.length;
        }
        changed = true;
      }
      if (!changed) return tr;

      const changes: ChangeSet = tr.startState.changes(
        merged.map(({ from, to, insert }) => ({ from, to, insert })),
      );

      const annotations = KEPT_ANNOTATIONS.flatMap((type) => {
        const value = tr.annotation(type);
        return value === undefined ? [] : [type.of(value)];
      });
      const spec: TransactionSpec = {
        changes,
        effects: tr.effects,
        annotations,
        scrollIntoView: tr.scrollIntoView,
      };
      // Without a selection of its own the transaction maps the old one
      // through the new changes, which is already right.
      if (tr.selection !== undefined) {
        // A position in text a change inserted follows that text to where it
        // now lands; any other one goes back to the old document and forward
        // through the new changes.
        const placed = merged.flatMap((edit) => {
          const start = changes.mapPos(edit.from, -1);
          return edit.parts.map((part) => ({
            ...part,
            at: start + part.offset,
          }));
        });
        const back = tr.changes.invertedDesc;
        const map = (pos: number): number => {
          for (const part of placed) {
            if (part.fromB <= pos && pos <= part.fromB + part.length) {
              return part.at + (pos - part.fromB);
            }
          }
          return changes.mapPos(back.mapPos(pos), 1);
        };
        spec.selection = EditorSelection.create(
          tr.selection.ranges.map((range) =>
            EditorSelection.range(map(range.anchor), map(range.head)),
          ),
          tr.selection.mainIndex,
        );
      }
      return spec;
    },
  );
}

/**
 * A selection a command sets without stepping over atomic ranges keeps no end
 * inside a unit. Home is one: it stops past a line's leading space, which is
 * the space before a chip the line starts with. A caret goes to the unit's
 * nearer end, so Home, pressed again, stays at the line's start; one end of
 * a selection goes to the end that takes the whole unit in. A selection with
 * both ends in one unit, a search match in a token's text, is left alone.
 */
const caretOutOfUnits = EditorState.transactionFilter.of(
  (tr): Transaction | TransactionSpec => {
    if (tr.docChanged || tr.selection === undefined) return tr;
    if (tr.effects.some((e) => e.is(expandChip))) return tr;
    const state = tr.startState;
    const expanded = state.field(expandedField, false) ?? null;
    const units = (state.field(rangesField, false) ?? []).filter(
      (u) => !inSegment(u, expanded),
    );
    if (units.length === 0) return tr;
    const around = (pos: number) =>
      units.find((u) => u.unitFrom < pos && pos < u.unitTo);
    let moved = false;
    const ranges = tr.selection.ranges.map((range) => {
      const atAnchor = around(range.anchor);
      const atHead = around(range.head);
      if (atAnchor === undefined && atHead === undefined) return range;
      if (range.empty && atHead !== undefined) {
        moved = true;
        const { unitFrom, unitTo } = atHead;
        return EditorSelection.cursor(
          range.head - unitFrom <= unitTo - range.head ? unitFrom : unitTo,
        );
      }
      if (atAnchor === atHead) return range;
      moved = true;
      const forward = range.head > range.anchor;
      const anchor =
        atAnchor === undefined
          ? range.anchor
          : forward
            ? atAnchor.unitFrom
            : atAnchor.unitTo;
      const head =
        atHead === undefined
          ? range.head
          : forward
            ? atHead.unitTo
            : atHead.unitFrom;
      return EditorSelection.range(anchor, head);
    });
    if (!moved) return tr;
    return {
      selection: EditorSelection.create(ranges, tr.selection.mainIndex),
      effects: tr.effects,
      annotations: KEPT_ANNOTATIONS.flatMap((type) => {
        const value = tr.annotation(type);
        return value === undefined ? [] : [type.of(value)];
      }),
      scrollIntoView: tr.scrollIntoView,
    };
  },
);

/**
 * Redraw every chip in `view` on the next microtask: the staging's files
 * changed without the text (an upload's status, a `clear`). Queued, as it may
 * be called in the middle of an update.
 */
export function refreshStagedTokens(view: EditorView): void {
  queueMicrotask(() => view.dispatch({ effects: refreshChips.of(null) }));
}

/**
 * Staged-file tokens as single units, each token with the spaces on either
 * side of it, drawn as a chip: an image's thumbnail, another file's icon,
 * and the link text, which a pasted screenshot under the name the editor gave
 * it goes without. The caret cannot stop inside a unit (arrow keys, clicks
 * and Backspace/Delete all skip atomic ranges, and a filter moves out what
 * Home and the other commands that skip nothing leave there), and a filter
 * keeps whole the edits that skip nothing. A unit's spaces show where the sent text keeps
 * them, both drawn with the chip, so the browser's own caret, and what an
 * input method composes at it, never rests between a space and its chip. A
 * line may break before a chip, never between it and the space after it.
 *
 * Pressing a space a chip draws puts the caret on that side of it. Pressing a
 * chip puts the caret after it and opens a toolbar above it, as
 * does selecting exactly its unit (Shift+←/→): Edit text opens the
 * placeholder as markdown with its link text selected, until the selection
 * leaves it, Escape or focus leaving the editor; Remove takes the unit out as
 * Backspace after it would. Mod-. reaches the toolbar and Escape closes it.
 *
 * `knows` says which keys the editor staged; anything else is text. `entry`
 * gives a chip its file, for the thumbnail, the name and the upload status;
 * without it every chip draws an icon and its name. The editor's other
 * extensions go by `knows` too: `imagePairs({ offers: "staged" })` counts
 * only these placeholders.
 */
export function stagedTokenAtoms(
  knows: (key: string) => boolean,
  entry?: (key: string) => StagedFile | undefined,
): Extension {
  return [
    stagedKeys.of(knows),
    entry === undefined ? [] : stagedEntry.of(entry),
    rangesField,
    expandedField,
    toolbarField,
    brokenField,
    chipsField,
    chipView,
    chipKeymap,
    toolbarTheme,
    EditorView.domEventHandlers({
      blur: (event, view) => {
        const next = event.relatedTarget as Node | null;
        if (next !== null && toolbarOf(view)?.contains(next)) return false;
        leave(view);
        return false;
      },
    }),
    wholeTokenFilter(knows),
    caretOutOfUnits,
  ];
}
