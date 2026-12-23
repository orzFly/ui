import { isolateHistory } from "@codemirror/commands";
import { ensureSyntaxTree, syntaxTree } from "@codemirror/language";
import {
  type EditorState,
  type Extension,
  Facet,
  Prec,
  type Range,
  StateEffect,
  StateField,
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  showTooltip,
  type TooltipView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";

import { stagedEntry, stagedKeys } from "../lib/staged-keys.ts";
import {
  caretToolbar,
  createToolbarDom,
  toolbarButton,
  toolbarTheme,
  wireToolbar,
} from "./editor-toolbar.ts";
import { pasteOffer, pasteOptionsShown } from "./paste-as.ts";
import { stagedTokenRanges } from "./staged-tokens.ts";

/**
 * An author's image pair as the editor sees it: two images and an arrow,
 * alone in a paragraph, which a renderer that knows the convention shows as
 * one comparison. The editor has no preview, so the arrow turning green is
 * the only sign it will; and since screenshots are pasted one at a time, the
 * moment the second lands next to the first is when the editor offers to
 * join them.
 */

// @lezer/common's types, without depending on it directly.
type Tree = ReturnType<typeof syntaxTree>;
type SyntaxNode = Tree["topNode"];

const ARROW = /^\s*(?:→|->)\s*$/;
/** What a quote's continuation lines leave between two blocks of it. */
const QUOTED_BLANKS =
  /^(?:[ \t]*(?:>[ \t]?)*[ \t]*\n)*[ \t]*(?:>[ \t]?)*[ \t]*$/;

/** A paragraph's inline children, without the quote marks lines carry. */
function inlineChildren(paragraph: SyntaxNode): SyntaxNode[] {
  const kids: SyntaxNode[] = [];
  for (let c = paragraph.firstChild; c !== null; c = c.nextSibling) {
    if (c.name !== "QuoteMark") kids.push(c);
  }
  return kids;
}

/** The document between two positions, with the quote marks in it taken out. */
function textBetween(
  state: EditorState,
  paragraph: SyntaxNode,
  from: number,
  to: number,
): string {
  let text = "";
  let at = from;
  for (let c = paragraph.firstChild; c !== null; c = c.nextSibling) {
    if (c.name !== "QuoteMark" || c.to <= from || c.from >= to) continue;
    text += state.sliceDoc(at, c.from);
    at = c.to;
  }
  return text + state.sliceDoc(at, to);
}

const isImageFacet = Facet.define<
  (url: string) => boolean,
  ((url: string) => boolean) | undefined
>({ combine: (values) => values[0] });

const IMAGE_NAME = /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico)$/i;

/** Whether a file is an image: by its type, or by its name where the browser knows no type for it. */
function isImageFile(file: File): boolean {
  return (
    file.type.startsWith("image/") ||
    (file.type === "" && IMAGE_NAME.test(file.name))
  );
}

/**
 * Whether what an image node embeds is an image, Markdown writing any other
 * file the same way: a staged file by its own type, and an address by the
 * editor's `isImage`.
 */
function embedsImage(state: EditorState, image: SyntaxNode): boolean {
  const url = urlOf(state, image);
  const key = url.startsWith("staged:") ? url.slice("staged:".length) : null;
  if (key !== null && state.facet(stagedKeys)(key)) {
    const staged = state.facet(stagedEntry)(key);
    return staged === undefined || isImageFile(staged.file);
  }
  return state.facet(isImageFacet)?.(url) ?? true;
}

/**
 * The rule, over the editor's syntax tree: exactly two images, an arrow
 * (`→` or `->`) between them and nothing else, which may run across soft
 * breaks and sit in a quote or a list item. Returns where the arrow is.
 */
export function pairInParagraph(
  state: EditorState,
  paragraph: SyntaxNode,
): { arrowFrom: number; arrowTo: number } | null {
  const kids = inlineChildren(paragraph);
  if (kids.length !== 2 || kids.some((kid) => kid.name !== "Image")) {
    return null;
  }
  const [before, after] = kids;
  if (textBetween(state, paragraph, paragraph.from, before.from).trim() !== "")
    return null;
  if (textBetween(state, paragraph, after.to, paragraph.to).trim() !== "")
    return null;
  if (!ARROW.test(textBetween(state, paragraph, before.to, after.from))) {
    return null;
  }
  if (!embedsImage(state, before) || !embedsImage(state, after)) return null;
  const between = state.sliceDoc(before.to, after.from);
  const offset = between.search(/→|->/);
  const length = between.startsWith("→", offset) ? 1 : 2;
  return {
    arrowFrom: before.to + offset,
    arrowTo: before.to + offset + length,
  };
}

const arrowMark = Decoration.mark({
  class: "cm-image-pair-arrow",
  attributes: { title: "Shown as a comparison" },
});

function arrows(view: EditorView): DecorationSet {
  const marks: Range<Decoration>[] = [];
  const tree = syntaxTree(view.state);
  // A staged file's chip replaces its text, which splits the visible ranges
  // inside a paragraph; each paragraph is still marked once.
  const seen = new Set<number>();
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        if (node.name !== "Paragraph") return;
        if (seen.has(node.from)) return false;
        seen.add(node.from);
        const pair = pairInParagraph(view.state, node.node);
        if (pair !== null) {
          marks.push(arrowMark.range(pair.arrowFrom, pair.arrowTo));
        }
        return false;
      },
    });
  }
  return Decoration.set(marks, true);
}

const arrowPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = arrows(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.startState.facet(isImageFacet) !==
          update.state.facet(isImageFacet) ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = arrows(update.view);
      }
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

/** The join on offer: replace `from`–`to` with an arrow; the toolbar sits at `end`. */
type Offer = { from: number; to: number; label: string; end: number };

/** An offer on screen: a button of the paste options when they are up, else a toolbar of its own. */
type Shown = Offer & { inPasteOptions: boolean };

const setOffer = StateEffect.define<null>();

/** The image a paragraph holds when it holds nothing else, or null. */
function loneImage(state: EditorState, paragraph: SyntaxNode) {
  const kids = inlineChildren(paragraph);
  if (kids.length !== 1 || kids[0].name !== "Image") return null;
  const [image] = kids;
  if (textBetween(state, paragraph, paragraph.from, image.from).trim() !== "")
    return null;
  if (textBetween(state, paragraph, image.to, paragraph.to).trim() !== "")
    return null;
  return embedsImage(state, image) ? image : null;
}

/** The two images a paragraph holds when it holds them and only whitespace. */
function twoImages(
  state: EditorState,
  paragraph: SyntaxNode,
): [SyntaxNode, SyntaxNode] | null {
  const kids = inlineChildren(paragraph);
  if (kids.length !== 2 || kids.some((kid) => kid.name !== "Image")) {
    return null;
  }
  const [first, second] = kids;
  const gaps = [
    [paragraph.from, first.from],
    [first.to, second.from],
    [second.to, paragraph.to],
  ];
  if (
    gaps.some(
      ([from, to]) => textBetween(state, paragraph, from, to).trim() !== "",
    )
  ) {
    return null;
  }
  if (!embedsImage(state, first) || !embedsImage(state, second)) return null;
  return [first, second];
}

/** The block before `node` in its container, past the quote marks of blank lines. */
function previousBlock(node: SyntaxNode): SyntaxNode | null {
  let prev = node.prevSibling;
  while (prev !== null && prev.name === "QuoteMark") prev = prev.prevSibling;
  return prev;
}

/** The two images as one offer, when only blank lines separate their paragraphs. */
function joinParagraphs(
  state: EditorState,
  first: SyntaxNode,
  second: SyntaxNode,
  label: string,
): Offer | null {
  if (first.name !== "Paragraph" || second.name !== "Paragraph") return null;
  if (previousBlock(second)?.from !== first.from) return null;
  const a = loneImage(state, first);
  const b = loneImage(state, second);
  if (a === null || b === null) return null;
  if (!QUOTED_BLANKS.test(state.sliceDoc(a.to, b.from))) return null;
  return { from: a.to, to: b.from, label, end: b.to };
}

/** An image a paste or a drop just put in, as `offers` is asked about it. */
export type PastedImage = {
  /** Where its Markdown, `![alt](url)`, starts and ends in the document. */
  from: number;
  to: number;
  /**
   * Its address, without the angle brackets it may be written in:
   * `staged:<key>` for a staged file's placeholder, and empty for an image
   * that names a link reference (`![alt][label]`).
   */
  url: string;
};

/**
 * Which of the images a paste or a drop just put in can be offered as one
 * side of a pair: `"staged"` for the placeholders of files the editor staged
 * (those `stagedTokenAtoms` knows; an editor without it has none), or a
 * function that says for each image.
 */
export type ImagePairOffers =
  | "staged"
  | ((image: PastedImage, state: EditorState) => boolean);

const offersFacet = Facet.define<ImagePairOffers, ImagePairOffers | undefined>({
  combine: (values) => values[0],
});

/** The address of an image node, as `PastedImage` gives it. */
function urlOf(state: EditorState, image: SyntaxNode): string {
  // Past the link text: GFM also finds an address in alt text that reads
  // like one.
  const close = image.getChildren("LinkMark")[1];
  const url = image
    .getChildren("URL")
    .find((child) => close !== undefined && child.from >= close.to);
  if (url === undefined) return "";
  const text = state.sliceDoc(url.from, url.to);
  return text.startsWith("<") && text.endsWith(">") ? text.slice(1, -1) : text;
}

/** Whether `image` is one an offer may be made for, by the editor's `offers`. */
function counts(state: EditorState, image: SyntaxNode): boolean {
  const offers = state.facet(offersFacet);
  if (offers === undefined) return true;
  if (offers === "staged") {
    const text = state.sliceDoc(image.from, image.to);
    const [token] = stagedTokenRanges(text, state.facet(stagedKeys));
    return token !== undefined && token.from === 0 && token.to === text.length;
  }
  return offers(
    { from: image.from, to: image.to, url: urlOf(state, image) },
    state,
  );
}

/** The images wholly inside `from`–`to`. */
function imagesIn(tree: Tree, from: number, to: number): SyntaxNode[] {
  const found: SyntaxNode[] = [];
  tree.iterate({
    from,
    to,
    enter: (node) => {
      if (node.name !== "Image") return;
      if (node.from >= from && node.to <= to) found.push(node.node);
      return false;
    },
  });
  return found;
}

/** What a paste or a drop that just put in `ranges` makes joinable, if anything. */
function offerFor(
  state: EditorState,
  ranges: Array<{ from: number; to: number }>,
): Offer | null {
  const end = ranges.reduce((max, r) => Math.max(max, r.to), 0);
  const tree = ensureSyntaxTree(state, end, 50) ?? syntaxTree(state);
  const images = ranges
    .flatMap((r) => imagesIn(tree, r.from, r.to))
    .filter((image) => counts(state, image));
  if (images.length === 1) {
    const paragraph = images[0]?.parent ?? null;
    if (paragraph === null) return null;
    // Two pastes in a row land on one line: the caret is still beside the
    // first image when the second arrives.
    if (inlineChildren(paragraph).length === 2) {
      const two = twoImages(state, paragraph);
      if (two === null || two[1].from !== images[0].from) return null;
      return {
        from: two[0].to,
        to: two[1].from,
        label: "Compare with the image before",
        end: two[1].to,
      };
    }
    const prev = previousBlock(paragraph);
    if (prev === null) return null;
    return joinParagraphs(
      state,
      prev,
      paragraph,
      "Compare with the image above",
    );
  }
  if (images.length === 2) {
    const [a, b] = images;
    const pa = a.parent;
    const pb = b.parent;
    if (pa === null || pb === null) return null;
    if (pa.from === pb.from) {
      // Dropped side by side on one line: the paragraph holds just the two.
      if (twoImages(state, pa) === null) return null;
      return { from: a.to, to: b.from, label: "Compare", end: b.to };
    }
    return joinParagraphs(state, pa, pb, "Compare");
  }
  return null;
}

const offerField = StateField.define<Shown | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setOffer)) return effect.value;
    }
    if (
      tr.docChanged &&
      (tr.isUserEvent("input.paste") || tr.isUserEvent("input.drop"))
    ) {
      const ranges: Array<{ from: number; to: number }> = [];
      tr.changes.iterChangedRanges((_fa, _ta, from, to) => {
        if (to > from) ranges.push({ from, to });
      });
      const offer = ranges.length === 0 ? null : offerFor(tr.state, ranges);
      return offer && { ...offer, inPasteOptions: pasteOptionsShown(tr.state) };
    }
    // Any other edit and the images are no longer the ones just put in.
    if (value === null || tr.docChanged) return null;
    // A caret move ends an offer of its own; one among the paste options
    // stays as long as they do, or the row would change under the pointer.
    if (value.inPasteOptions) return pasteOptionsShown(tr.state) ? value : null;
    return tr.selection ? null : value;
  },
  provide: (field) => [
    showTooltip.from(field, (offer) =>
      offer === null || offer.inPasteOptions
        ? null
        : caretToolbar(offer.end, createOfferToolbar),
    ),
    pasteOffer.of((state) => {
      const offer = state.field(field);
      return offer?.inPasteOptions ? { label: offer.label, run: join } : null;
    }),
  ],
});

/** The offer whose own toolbar is up, or null. */
function ownOffer(state: EditorState): Offer | null {
  const offer = state.field(offerField, false) ?? null;
  return offer === null || offer.inPasteOptions ? null : offer;
}

/**
 * Where the caret goes after the image ending at `end`: past the space a
 * staged file's chip draws with it, as the caret never rests inside a chip.
 */
function caretAfter(state: EditorState, end: number): number {
  const unit = stagedTokenRanges(
    state.doc.toString(),
    state.facet(stagedKeys),
  ).find((r) => r.unitFrom < end && end < r.unitTo);
  return unit?.unitTo ?? end;
}

function join(view: EditorView) {
  const offer = view.state.field(offerField, false);
  if (!offer) return;
  const insert = " → ";
  view.dispatch({
    changes: { from: offer.from, to: offer.to, insert },
    selection: {
      anchor:
        caretAfter(view.state, offer.end) -
        (offer.to - offer.from) +
        insert.length,
    },
    annotations: isolateHistory.of("full"),
    userEvent: "input.compare",
    effects: setOffer.of(null),
  });
  view.focus();
}

function dismiss(view: EditorView) {
  // Focus moves arrive in the middle of DOM work CodeMirror may itself be
  // doing; dispatching from inside it would throw.
  queueMicrotask(() => {
    if (ownOffer(view.state)) view.dispatch({ effects: setOffer.of(null) });
  });
}

function toolbarOf(view: EditorView): HTMLElement | null {
  return view.dom.querySelector<HTMLElement>(".cm-image-pair-offer");
}

function createOfferToolbar(view: EditorView): TooltipView {
  const dom = createToolbarDom("cm-image-pair-offer", "Image pair");
  const button = toolbarButton("");
  button.tabIndex = 0;
  dom.append(button);
  const sync = () => {
    const offer = view.state.field(offerField, false);
    if (offer) button.textContent = offer.label;
  };
  wireToolbar(view, dom, {
    onReturn: () => {
      const offer = view.state.field(offerField, false);
      view.focus();
      if (offer) {
        view.dispatch({
          selection: { anchor: caretAfter(view.state, offer.end) },
        });
      }
    },
    onDismiss: () => dismiss(view),
  });
  button.addEventListener("click", () => join(view));
  sync();
  return { dom, update: sync };
}

const pairTheme = EditorView.theme({
  ".cm-image-pair-arrow": {
    color: "var(--orz-diff-addition)",
    fontWeight: "600",
  },
});

/**
 * The green arrow of a recognised pair, and the offer to make one: after a
 * paste or a drop that puts one image in beside another image alone in its
 * paragraph (or two images at once), a toolbar above the caret offers to
 * join them with an arrow. Mod-. reaches it, Escape dismisses it, and the
 * next edit or caret move takes it away. A paste with options of its own
 * (`pasteAs`) has the offer as the last button of theirs, and it goes when
 * they do. `MarkdownEditor` carries it.
 *
 * `offers` narrows which of the images just put in count, every one when it
 * is left out; the image beside them may be any image. The arrow marks every
 * pair whichever images count.
 *
 * `isImage` says whether an address is an image's, for an app whose Markdown
 * embeds other files as images too: a pair with one of those in it gets no
 * arrow and no offer. Give it the renderer's own test, which is
 * `pairableImage` of `@orz/ui-markdown`. Every address is an image when it is
 * left out; a staged file goes by its own type either way.
 */
export function imagePairs(
  options: {
    offers?: ImagePairOffers;
    isImage?: (url: string) => boolean;
  } = {},
): Extension {
  return [
    options.isImage === undefined ? [] : isImageFacet.of(options.isImage),
    options.offers === undefined ? [] : offersFacet.of(options.offers),
    offerField,
    arrowPlugin,
    toolbarTheme,
    pairTheme,
    Prec.highest(
      keymap.of([
        {
          // Only while the offer is up; otherwise Escape is still the
          // editor's cancel.
          key: "Escape",
          run: (view) => {
            if (ownOffer(view.state) === null) return false;
            view.dispatch({ effects: setOffer.of(null) });
            return true;
          },
        },
      ]),
    ),
    keymap.of([
      {
        key: "Mod-.",
        run: (view) => {
          if (ownOffer(view.state) === null) return false;
          toolbarOf(view)?.querySelector<HTMLElement>("button")?.focus();
          return true;
        },
      },
    ]),
    EditorView.domEventHandlers({
      blur: (event, view) => {
        const next = event.relatedTarget as Node | null;
        if (next !== null && toolbarOf(view)?.contains(next)) return false;
        dismiss(view);
        return false;
      },
    }),
  ];
}
