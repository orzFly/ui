import { redo, undo } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { LinkChip } from "@orz/ui/components/link-chip";
import { svgPicture } from "@orz/ui/lib/picture";
import { partClass } from "@orz/ui/names";
import { act, render, waitFor } from "@testing-library/react";
import { FileIcon } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { keysTaken } from "../../ui/test/keys-taken.ts";
import { partCascaded, partDeclaration } from "../../ui/test/part-css.ts";
import {
  type EditorFileStaging,
  MarkdownEditor,
} from "../src/components/markdown-editor.tsx";
import { refreshStagedTokens } from "../src/extensions/staged-token-atoms.ts";
import { stagedTokenRanges } from "../src/extensions/staged-tokens.ts";
import type { StagedFile } from "../src/hooks/use-staged-files.ts";
import { readPart } from "../src/names.ts";
import {
  cleanupInAct,
  cmFocus,
  cmGetValue,
  cmInput,
  cmPress,
  cmPressKey,
  cmView,
  queueSelectionChange,
} from "./cm.ts";
import { mountStaging, pasteFiles } from "./staging.tsx";

let unqueue = () => {};

beforeEach(() => {
  unqueue = queueSelectionChange();
});

afterEach(async () => {
  await cleanupInAct();
  unqueue();
  vi.restoreAllMocks();
});

const TOKEN = "![shot.png](staged:1-k3f9)";

/**
 * An editor at `caret`. Without `files` it staged `1-k3f9` and nothing else,
 * and gives its chips no entry; with them it staged those.
 */
function mount(
  doc: string,
  caret: number,
  options: { files?: StagedFile[]; onCancel?: () => void } = {},
) {
  const { files } = options;
  const staging: EditorFileStaging = {
    bind: () => {},
    sync: () => {},
    knows: (key) =>
      files === undefined
        ? key === "1-k3f9"
        : files.some((item) => item.key === key),
    entry: (key) => files?.find((item) => item.key === key),
    paste: () => {},
    drop: () => false,
    dragOver: () => {},
    copyText: (text) => text,
    pasteText: (text) => text,
  };
  const view = render(
    <MarkdownEditor
      initialValue={doc}
      staging={staging}
      onCancel={options.onCancel}
    />,
  );
  const cm = cmView(view.container);
  cm.dispatch({ selection: { anchor: caret } });
  return { root: view.container, cm, unmount: view.unmount };
}

const SHOT = "image-20261213-131811-3c57.png";

const png = (name: string) => new File(["png"], name, { type: "image/png" });

function staged(
  key: string,
  file: File,
  more: Partial<StagedFile> = {},
): StagedFile {
  return { key, file, token: "", renamed: false, ...more };
}

const chipsIn = (cm: EditorView) => [
  ...cm.contentDOM.querySelectorAll<HTMLElement>("[data-slot=staged-token]"),
];

/** The one chip `cm` draws, or the first. */
function chipIn(cm: EditorView): HTMLElement {
  const [chip] = chipsIn(cm);
  if (chip === undefined) throw new Error("no chip drawn");
  return chip;
}

const part = (chip: Element, name: string) =>
  chip.querySelector<HTMLElement>(`[data-slot="staged-token-${name}"]`);

/** What the cascade gives `property` of an element the chip draws. */
const draws = (el: Element | null | undefined, property: string) => {
  if (el == null) throw new Error("nothing drawn there");
  return partCascaded(el, property);
};

/** Whether a selection's fill is what `el` is filled with. */
const wearsSelection = (el: Element) =>
  draws(el, "background-color") === "var(--orz-selection)";

/** What the chip's name reads, or null where it draws none. */
const shown = (chip: Element) => part(chip, "name")?.textContent ?? null;

const said = (chip: Element) => part(chip, "said")?.textContent;

/** Line `index` as it reads on screen, each chip a ▣. */
function lineText(cm: EditorView, index = 0): string {
  const line = cm.contentDOM.querySelectorAll(".cm-line")[index];
  const copy = line?.cloneNode(true) as HTMLElement | undefined;
  if (copy === undefined) return "";
  for (const chip of copy.querySelectorAll("[data-slot=staged-token]")) {
    chip.replaceWith("▣");
  }
  return copy.textContent ?? "";
}

/** The status and redraws a `refreshStagedTokens` brings. */
async function refreshed(cm: EditorView) {
  await act(async () => {
    refreshStagedTokens(cm);
  });
}

const toolbarIn = (root: ParentNode) =>
  root.querySelector<HTMLElement>(".cm-staged-file-toolbar");

function button(root: ParentNode, label: string): HTMLButtonElement {
  const found = [...(toolbarIn(root)?.querySelectorAll("button") ?? [])].find(
    (b) => b.textContent === label,
  );
  if (found === undefined) throw new Error(`no ${label} button`);
  return found;
}

function keyOn(target: Element | null, key: string) {
  act(() => {
    target?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });
}

describe("a staged-file token is one unit with its spaces", () => {
  const doc = `a ${TOKEN} b`;
  const end = 3 + TOKEN.length;

  it("goes in one Backspace from just after it", () => {
    const { root, cm } = mount(doc, end);
    cmPressKey(root, "Backspace");
    expect(cmGetValue(root)).toBe("a b");
    expect(cm.state.selection.main.head).toBe(2);
    undo(cm);
    expect(cmGetValue(root)).toBe(doc);
  });

  it("goes in one Delete from just before it", () => {
    const { root, cm } = mount(doc, 1);
    cmPressKey(root, "Delete");
    expect(cmGetValue(root)).toBe("a b");
    expect(cm.state.selection.main.head).toBe(1);
  });

  it("joins Chinese, Japanese and Korean text with no space", () => {
    const { root } = mount(`看 ${TOKEN} 你`, 3 + TOKEN.length);
    cmPressKey(root, "Backspace");
    expect(cmGetValue(root)).toBe("看你");
  });

  it("takes it out clean beside whitespace", () => {
    const { root } = mount(`a ${TOKEN} `, end);
    cmPressKey(root, "Backspace");
    expect(cmGetValue(root)).toBe("a");
  });

  it("is stepped over by one ArrowLeft", () => {
    const { root, cm } = mount(doc, end);
    cmPressKey(root, "ArrowLeft");
    expect(cm.state.selection.main.head).toBe(1);
    cmPressKey(root, "ArrowRight");
    expect(cm.state.selection.main.head).toBe(end);
  });

  it("keeps an edit to its spaces alone outside it", () => {
    const after = mount(`a ${TOKEN} `, end);
    cmPressKey(after.root, "Enter");
    expect(cmGetValue(after.root)).toBe(`a ${TOKEN} \n`);
    expect(after.cm.state.selection.main.head).toBe(end + 1);
    const before = mount(` ${TOKEN} b`, 0);
    cmPressKey(before.root, "Enter");
    expect(cmGetValue(before.root)).toBe(`\n ${TOKEN} b`);
  });

  it("takes the whole unit for an edit that reaches its token's edge", () => {
    const close = 2 + TOKEN.length - 1;
    for (const [from, to] of [
      [close, close + 2],
      [close, close + 1],
      [1, 3],
    ]) {
      const { cm } = mount(doc, 0);
      cm.dispatch({ changes: { from, to }, userEvent: "delete" });
      expect(cm.state.doc.toString()).toBe("a b");
    }
  });

  it("keeps the unit before when one edit reaches into the next token", () => {
    const two = ` ${TOKEN}  ${TOKEN} `;
    const { cm } = mount(two, 0);
    const from = 1 + TOKEN.length;
    cm.dispatch({ changes: { from, to: from + 4 }, userEvent: "delete" });
    expect(cm.state.doc.toString()).toBe(` ${TOKEN} `);
  });

  it("spaces only a deletion of whole units, judged on the run's outer sides", () => {
    const mixed = mount(`foo bar ${TOKEN} baz`, 0);
    mixed.cm.dispatch({ selection: { anchor: 5, head: 9 + TOKEN.length } });
    cmPressKey(mixed.root, "Backspace");
    expect(cmGetValue(mixed.root)).toBe("foo bbaz");
    const run = mount(`a ${TOKEN}  ${TOKEN} b`, 0);
    run.cm.dispatch({ selection: { anchor: 1, head: 5 + 2 * TOKEN.length } });
    cmPressKey(run.root, "Backspace");
    expect(cmGetValue(run.root)).toBe("a b");
  });

  it("is ordinary text inside inline code", () => {
    const doc = `\`${TOKEN}\``;
    const { root } = mount(doc, doc.length - 1);
    cmPressKey(root, "Backspace");
    expect(cmGetValue(root)).toBe(`\`${TOKEN.slice(0, -1)}\``);
  });

  it("sends an insertion inside it to its end", () => {
    for (const inside of [2 + "![shot.".length, 2 + TOKEN.length, 2]) {
      const { cm } = mount(doc, 0);
      cm.dispatch({
        changes: { from: inside, insert: "z" },
        userEvent: "input.type",
      });
      expect(cm.state.doc.toString()).toBe(`a ${TOKEN} zb`);
    }
  });

  it("is replaced whole by an edit to part of it, and undoes verbatim", () => {
    const { cm } = mount(doc, 0);
    const png = 2 + TOKEN.indexOf("png");
    cm.dispatch({
      changes: { from: png, to: png + 3, insert: "z" },
      userEvent: "input.type",
    });
    expect(cm.state.doc.toString()).toBe("azb");
    undo(cm);
    expect(cm.state.doc.toString()).toBe(doc);
    redo(cm);
    expect(cm.state.doc.toString()).toBe("azb");
  });

  it("lets undo take back an edit beside it without growing it", () => {
    const link = "[x](staged:1-k3f9)";
    const { cm } = mount(link, 0);
    cm.dispatch({
      changes: { from: 0, insert: "!" },
      userEvent: "input.type",
    });
    expect(cm.state.doc.toString()).toBe(`!${link}`);
    undo(cm);
    expect(cm.state.doc.toString()).toBe(link);
  });

  it("puts the caret after an insertion it moved out of the token", () => {
    const { cm } = mount(doc, 0);
    const inside = 2 + "![shot.".length;
    cm.dispatch({
      changes: { from: inside, insert: "z" },
      selection: { anchor: inside + 1 },
      userEvent: "input.type",
    });
    expect(cm.state.doc.toString()).toBe(`a ${TOKEN} zb`);
    expect(cm.state.selection.main.head).toBe(end + 1);
  });

  it("leaves an unknown key's link to ordinary Backspace", () => {
    const doc = "a ![x](staged:9-k3f9)";
    const { root } = mount(doc, doc.length);
    cmPressKey(root, "Backspace");
    expect(cmGetValue(root)).toBe("a ![x](staged:9-k3f9");
  });
});

describe("a selection a command leaves inside a unit", () => {
  // The line `first`, then one a chip starts: its space before the chip is
  // the line's leading whitespace, which Home stops past.
  const doc = `first\n ${TOKEN} after`;
  const lineFrom = 6;
  const unitTo = lineFrom + 1 + TOKEN.length + 1;

  it("leaves Home at the line's start", () => {
    const { root, cm } = mount(doc, doc.length);
    cmPressKey(root, "Home");
    expect(cm.state.selection.main.head).toBe(lineFrom);
  });

  it("takes the whole chip into Shift-Home's selection", () => {
    const { root, cm } = mount(doc, unitTo);
    cmPressKey(root, "Home", { shiftKey: true });
    expect(cm.state.selection.main).toMatchObject({
      anchor: unitTo,
      head: lineFrom,
    });
  });

  it("sends a caret put inside to the unit's nearer end", () => {
    const { cm } = mount(doc, 0);
    cm.dispatch({ selection: { anchor: lineFrom + 2 } });
    expect(cm.state.selection.main.head).toBe(lineFrom);
    cm.dispatch({ selection: { anchor: unitTo - 2 } });
    expect(cm.state.selection.main.head).toBe(unitTo);
  });

  it("leaves a selection with both ends in one token, as a search match", () => {
    const { cm } = mount(doc, 0);
    const png = doc.indexOf("png");
    cm.dispatch({ selection: { anchor: png, head: png + 3 } });
    expect(cm.state.selection.main).toMatchObject({
      anchor: png,
      head: png + 3,
    });
  });
});

describe("the browser's own caret beside a chip", () => {
  /** Every DOM place on line `index` a `Selection` can put a caret. */
  function places(cm: EditorView, index = 0): Array<[Node, number]> {
    const found: Array<[Node, number]> = [];
    const walk = (node: Node) => {
      const size =
        node.nodeType === Node.TEXT_NODE
          ? (node.nodeValue?.length ?? 0)
          : node.childNodes.length;
      for (let offset = 0; offset <= size; offset++) found.push([node, offset]);
      for (const child of node.childNodes) walk(child);
    };
    const line = cm.contentDOM.querySelectorAll(".cm-line")[index];
    if (line === undefined) throw new Error("no line");
    walk(line);
    return found;
  }

  /** The text node right before the element on its line that holds the chip. */
  function textBeforeChip(cm: EditorView): Text {
    let holder: Element = chipIn(cm);
    while (
      holder.parentElement !== null &&
      !holder.parentElement.classList.contains("cm-line")
    ) {
      holder = holder.parentElement;
    }
    let at = holder.previousSibling;
    while (at !== null && at.nodeType !== Node.TEXT_NODE) {
      at = at.previousSibling;
    }
    if (at === null) throw new Error("no text before the chip");
    return at as Text;
  }

  /** CodeMirror's reading of the DOM: a mutation and `selectionchange`. */
  async function settle() {
    await act(async () => {
      await new Promise((done) => setTimeout(done, 0));
    });
  }

  it("lands on an end of the unit wherever it is put", () => {
    const docs = [
      `看 ${TOKEN} b`,
      ` ${TOKEN} b`,
      `a  ${TOKEN} b`,
      `a ${TOKEN} ${TOKEN} b`,
      `a ${TOKEN}`,
      `a ${TOKEN} \nb`,
    ];
    for (const doc of docs) {
      const { cm } = mount(doc, 0);
      const units = stagedTokenRanges(doc, (key) => key === "1-k3f9");
      for (const [node, offset] of places(cm)) {
        const pos = cm.posAtDOM(node, offset);
        const inside = units.some((u) => u.unitFrom < pos && pos < u.unitTo);
        expect(inside, `${doc}: ${node.nodeName} ${offset} is ${pos}`).toBe(
          false,
        );
      }
    }
  });

  it("is read as the unit's start when it rests at the end of the text before the chip", async () => {
    const doc = `中文在前 ${TOKEN} after`;
    const { root, cm } = mount(doc, doc.length);
    cmFocus(root);
    const text = textBeforeChip(cm);
    act(() => {
      getSelection()?.collapse(text, text.length);
    });
    await settle();
    expect(cm.state.selection.main.head).toBe(4);
  });

  it("keeps what an input method composes there before the unit, the text node and all", async () => {
    const doc = `中文在前 ${TOKEN} after`;
    const { root, cm } = mount(doc, doc.length);
    cmFocus(root);
    const text = textBeforeChip(cm);
    act(() => {
      getSelection()?.collapse(text, text.length);
    });
    await settle();
    const content = cm.contentDOM;
    act(() => {
      content.dispatchEvent(
        new CompositionEvent("compositionstart", { bubbles: true, data: "" }),
      );
    });
    const end = text.length;
    for (const candidate of ["d", "da", "dan", "单"]) {
      act(() => {
        text.replaceData(end, text.length - end, candidate);
        getSelection()?.collapse(text, end + candidate.length);
      });
      await settle();
      expect(cmGetValue(root)).toBe(`中文在前${candidate} ${TOKEN} after`);
      expect(text.isConnected).toBe(true);
    }
    act(() => {
      content.dispatchEvent(
        new CompositionEvent("compositionend", { bubbles: true, data: "单" }),
      );
    });
    await settle();
    expect(cmGetValue(root)).toBe(`中文在前单 ${TOKEN} after`);
    expect(cm.state.selection.main.head).toBe(5);
  });

  // WebKit starts the composition over whenever the chip is drawn anew beside
  // it; CodeMirror did that on every update until its patch (UI-530).
  it("keeps the chip a composition runs up against, not drawing it anew", async () => {
    const doc = `中文在前 ${TOKEN} after`;
    const { root, cm } = mount(doc, doc.length);
    cmFocus(root);
    const text = textBeforeChip(cm);
    const holder = chipIn(cm).closest('[contenteditable="false"]');
    act(() => {
      getSelection()?.collapse(text, text.length);
    });
    await settle();
    act(() => {
      cm.contentDOM.dispatchEvent(
        new CompositionEvent("compositionstart", { bubbles: true, data: "" }),
      );
    });
    const end = text.length;
    for (const candidate of ["d", "da", "dan"]) {
      act(() => {
        text.replaceData(end, text.length - end, candidate);
        getSelection()?.collapse(text, end + candidate.length);
      });
      await settle();
      expect(cmGetValue(root)).toBe(`中文在前${candidate} ${TOKEN} after`);
      expect(chipIn(cm).closest('[contenteditable="false"]')).toBe(holder);
    }
  });

  it("leaves a composed insertion at either end of the unit where it is", () => {
    const doc = `中文在前 ${TOKEN} after`;
    const unitTo = 6 + TOKEN.length;
    for (const [at, want] of [
      [4, `中文在前单 ${TOKEN} after`],
      [unitTo, `中文在前 ${TOKEN} 单after`],
    ] as const) {
      const { cm } = mount(doc, at);
      cm.dispatch({
        changes: { from: at, insert: "单" },
        selection: { anchor: at + 1 },
        userEvent: "input.type.compose",
      });
      expect(cm.state.doc.toString()).toBe(want);
      expect(cm.state.selection.main.head).toBe(at + 1);
    }
  });
});

describe("a staged file's chip", () => {
  it("stands in for its placeholder, which other links and unknown keys do not", () => {
    const attachment = "![x](/api/projects/p/attachments/1/download/x.png)";
    const unknown = "![x](staged:9-k3f9)";
    const { cm } = mount(`${TOKEN} ${attachment} ${unknown}`, 0);
    expect(chipsIn(cm)).toHaveLength(1);
    const text = cm.contentDOM.textContent ?? "";
    expect(text).not.toContain("staged:1-k3f9");
    expect(text).toContain(attachment);
    expect(text).toContain(unknown);
  });

  it("draws a pasted screenshot as its thumbnail alone", () => {
    const shot = staged("1-k3f9", png(SHOT), { renamed: true });
    const { cm } = mount(`a ![${SHOT}](staged:1-k3f9) b`, 0, {
      files: [shot],
    });
    const chip = chipIn(cm);
    expect(part(chip, "thumbnail")).not.toBeNull();
    expect(shown(chip)).toBeNull();
    expect(said(chip)).toBe("Pasted image");
    expect(chip.title).toBe(SHOT);
    expect(chip.dataset.state).toBe("staged");
  });

  it("names an image its author named, beside its thumbnail", () => {
    const shot = staged("1-k3f9", png(SHOT), { renamed: true });
    const before = staged("2-abcd", png("before.png"));
    const { cm } = mount(
      "![the bar](staged:1-k3f9) ![before.png](staged:2-abcd)",
      0,
      { files: [shot, before] },
    );
    expect(
      chipsIn(cm).map((chip) => [
        part(chip, "thumbnail") !== null,
        shown(chip),
        said(chip),
      ]),
    ).toEqual([
      [true, "the bar", "Image: the bar"],
      [true, "before.png", "Image: before.png"],
    ]);
  });

  it("draws another file, or one without its entry, as an icon and the name", () => {
    const notes = staged(
      "2-abcd",
      new File(["notes"], "notes.txt", { type: "text/plain" }),
    );
    const file = mount("[notes.txt](staged:2-abcd)", 0, { files: [notes] });
    const bare = mount(`a ${TOKEN} b`, 0);
    expect(
      [chipIn(file.cm), chipIn(bare.cm)].map((chip) => [
        part(chip, "icon") !== null,
        part(chip, "thumbnail") !== null,
        shown(chip),
        said(chip),
      ]),
    ).toEqual([
      [true, false, "notes.txt", "File: notes.txt"],
      [true, false, "shot.png", "Image: shot.png"],
    ]);
  });

  it("cuts a long name ahead of its last 8 characters, and reads its escapes", () => {
    const panel = staged("2-abcd", png("settings-panel.png"));
    const escaped = staged("3-abcd", png("a[1].png"));
    const { cm } = mount(
      "![settings-panel.png](staged:2-abcd) ![a\\[1\\].png](staged:3-abcd)",
      0,
      { files: [panel, escaped] },
    );
    const [long, short] = chipsIn(cm);
    const head = part(long as Element, "name-head");
    expect(head?.textContent).toBe("settings-p");
    expect(head?.parentElement).toBe(part(long as Element, "name"));
    expect(draws(head, "text-overflow")).toBe("ellipsis");
    expect(draws(head, "overflow")).toBe("hidden");
    expect(draws(head, "white-space")).toBe("nowrap");
    expect(draws(head, "max-width")).toBe("7.5em");
    expect(shown(long as Element)).toBe("settings-panel.png");
    expect(shown(short as Element)).toBe("a[1].png");
    expect(part(short as Element, "name-head")).toBeNull();
  });

  it("draws a unit's spaces only where the sent text keeps them", () => {
    const cases: Array<[string, string]> = [
      [`a ${TOKEN} b`, "a ▣ b"],
      [`${TOKEN} b`, "▣ b"],
      [` ${TOKEN} b`, "▣ b"],
      [`a  ${TOKEN} b`, "a ▣ b"],
      [`a ${TOKEN} \nb`, "a ▣"],
      [`a ${TOKEN}  b`, "a ▣ b"],
      [`a ${TOKEN} ${TOKEN} b`, "a ▣ ▣ b"],
    ];
    for (const [doc, drawn] of cases) {
      const { cm } = mount(doc, 0);
      expect(lineText(cm), doc).toBe(drawn);
    }
    // The space after a chip goes with it, so a line never starts with it.
    // The one before is drawn in the same widget, but a line may break
    // after it.
    const { cm } = mount(`a ${TOKEN} b`, 0);
    const wrapper = chipIn(cm).parentElement;
    expect(draws(wrapper, "white-space")).toBe("pre");
    expect(wrapper?.textContent?.endsWith(" ")).toBe(true);
    const widget = wrapper?.parentElement;
    expect(readPart(widget as Element, "staged-token-unit")).toBeNull();
    expect(widget?.firstChild?.textContent).toBe(" ");
    expect(widget?.parentElement?.classList).toContain("cm-line");
    const atEnd = mount(`a ${TOKEN} \nb`, 0);
    const alone = chipIn(atEnd.cm).parentElement;
    expect(readPart(alone as Element, "staged-token-unit")).toBeNull();
    expect(alone?.textContent).toBe(` ${chipIn(atEnd.cm).textContent}`);
    expect(alone?.parentElement?.classList).toContain("cm-line");
  });

  it("shows its file uploading, failing and staged again", async () => {
    const shot = staged("1-k3f9", png(SHOT), { renamed: true });
    const { cm } = mount(`a ![${SHOT}](staged:1-k3f9) b`, 0, {
      files: [shot],
    });
    shot.status = "uploading";
    await refreshed(cm);
    let chip = chipIn(cm);
    expect(chip.dataset.state).toBe("uploading");
    expect(said(chip)).toBe("Pasted image, uploading");
    expect(part(chip, "spinner")).not.toBeNull();
    expect(part(chip, "hourglass")).not.toBeNull();
    expect(draws(part(chip, "thumbnail"), "opacity")).toBe(".4");

    shot.status = "failed";
    shot.error = "Upload refused";
    await refreshed(cm);
    chip = chipIn(cm);
    expect(chip.dataset.state).toBe("failed");
    expect(shown(chip)).toBe(SHOT);
    expect(part(chip, "alert")).not.toBeNull();
    expect(chip.title).toBe(`${SHOT}: Upload refused`);
    expect(said(chip)).toBe(`Image: ${SHOT}, not uploaded`);

    shot.status = undefined;
    shot.error = undefined;
    await refreshed(cm);
    chip = chipIn(cm);
    expect(chip.dataset.state).toBe("staged");
    expect(shown(chip)).toBeNull();
  });

  it("reads a file with no name as its kind", () => {
    const before = staged("1-k3f9", png("before.png"));
    const { cm } = mount("a ![](staged:1-k3f9) b", 0, { files: [before] });
    expect(said(chipIn(cm))).toBe("Image");
    expect(shown(chipIn(cm))).toBeNull();
  });

  it("wears the selection when one covers it, its alert too", () => {
    const failed = staged("1-k3f9", png("before.png"), {
      status: "failed",
      error: "no",
    });
    const doc = "a ![before.png](staged:1-k3f9) b";
    const { cm } = mount(doc, 0, { files: [failed] });
    expect(wearsSelection(chipIn(cm))).toBe(false);
    expect(draws(chipIn(cm), "--tw-inset-ring-color")).toBe(
      "var(--orz-destructive)",
    );
    expect(draws(part(chipIn(cm), "alert"), "color")).toBe(
      "var(--orz-destructive-ink)",
    );
    act(() => {
      cm.dispatch({ selection: { anchor: 0, head: doc.length } });
    });
    expect(wearsSelection(chipIn(cm))).toBe(true);
    // Flat, as the text beside it: no edge and no lift.
    expect(draws(chipIn(cm), "--tw-inset-ring-color")).toBeUndefined();
    expect(draws(chipIn(cm), "--tw-shadow")).toBe("0 0 #0000");
    const alert = part(chipIn(cm), "alert");
    expect(alert).not.toBeNull();
    expect(draws(alert, "color")).toBeUndefined();
  });

  it("wears the selection on the spaces it draws, which the selection layer leaves out", () => {
    const doc = `a ${TOKEN} b`;
    const { cm } = mount(doc, 0);
    const spaces = () => [
      ...cm.contentDOM.querySelectorAll<HTMLElement>(
        "[data-slot=staged-token-space]",
      ),
    ];
    expect(
      spaces().map((s) =>
        s.closest("[data-space]")?.getAttribute("data-space"),
      ),
    ).toEqual(["before", "after"]);
    expect(spaces().map(wearsSelection)).toEqual([false, false]);
    act(() => {
      cm.dispatch({ selection: { anchor: 0, head: doc.length } });
    });
    expect(spaces().map(wearsSelection)).toEqual([true, true]);
    act(() => {
      cm.dispatch({ selection: { anchor: 0, head: 1 } });
    });
    expect(spaces().map(wearsSelection)).toEqual([false, false]);
  });

  it("draws an icon and the name for a thumbnail the browser cannot draw", async () => {
    const shot = staged("1-k3f9", png(SHOT), { renamed: true });
    const { cm } = mount(`a ![${SHOT}](staged:1-k3f9) b`, 0, {
      files: [shot],
    });
    await act(async () => {
      part(chipIn(cm), "thumbnail")?.dispatchEvent(new Event("error"));
    });
    const chip = chipIn(cm);
    expect(part(chip, "thumbnail")).toBeNull();
    expect(part(chip, "icon")).not.toBeNull();
    expect(shown(chip)).toBe(SHOT);
  });

  // The sent text shows a framed LinkChip where the chip stood. The look is
  // written out in staged-token.css, as a package's CSS draws its own parts.
  it("draws the box and the icon a framed LinkChip does", () => {
    const notes = staged("1-k3f9", new File(["x"], "notes.txt"));
    const { cm } = mount("a [notes.txt](staged:1-k3f9) b", 0, {
      files: [notes],
    });
    const { container } = render(
      <LinkChip href="#" boxed icon={FileIcon}>
        notes.txt
      </LinkChip>,
    );
    const link = container.querySelector("a");
    for (const property of [
      "display",
      "max-width",
      "overflow-x",
      "text-overflow",
      "white-space",
      "line-height",
      "margin-top",
      "margin-bottom",
      "vertical-align",
      "border-radius",
    ]) {
      const drawn = draws(link, property);
      expect(drawn, property).toBeDefined();
      expect(draws(chipIn(cm), property), property).toBe(drawn);
    }
    // A small block in the line: a card's colour, off it by a shadow alone.
    expect(draws(chipIn(cm), "background-color")).toBe("var(--orz-card)");
    expect(draws(chipIn(cm), "--tw-shadow")).toBe("var(--orz-shadow-raised)");
    expect(draws(chipIn(cm), "border-width")).toBeUndefined();
    for (const side of ["left", "right"])
      expect(draws(chipIn(cm), `padding-${side}`)).toBe(".36em");
    for (const side of ["top", "bottom"])
      expect(draws(chipIn(cm), `padding-${side}`)).toBe("2px");
    const icon = part(chipIn(cm), "icon");
    for (const property of [
      "width",
      "height",
      "vertical-align",
      "margin-top",
    ]) {
      const drawn = draws(link?.querySelector("svg"), property);
      expect(drawn, property).toBeDefined();
      expect(draws(icon, property), property).toBe(drawn);
    }
    expect(draws(icon, "margin-right")).toBe(".28em");
  });

  // A span takes a size only as an inline-block. With the look off the base
  // file draws alone, and an icon filling a slot of no size fills the line.
  it("gives each picture's slot its box in the base file, not in the look", () => {
    const failed = staged("1-k3f9", new File(["x"], "no.txt"), {
      status: "failed",
      error: "no",
    });
    const shot = staged("2-abcd", png("shot.png"));
    const { cm } = mount(
      "a [no.txt](staged:1-k3f9) ![shot.png](staged:2-abcd) b",
      0,
      { files: [failed, shot] },
    );
    for (const [name, width] of [
      ["icon", "1em"],
      ["alert", "1em"],
      ["thumbnail", "1.75em"],
    ] as const) {
      const slot = cm.contentDOM.querySelector(
        `[data-slot=staged-token-${name}]`,
      ) as Element;
      expect(partDeclaration(slot, "display"), name).toMatchObject({
        value: "inline-block",
        layer: "orz.base",
      });
      expect(partDeclaration(slot, "width"), name).toMatchObject({
        value: width,
        layer: "orz.base",
      });
    }
  });

  // A menu's row sizes any svg in it, from a later layer than the base's.
  it("keeps its icons' size in a row that sizes the icons it holds", async () => {
    const up = staged("1-k3f9", new File(["x"], "up.txt"), {
      status: "uploading",
    });
    const no = staged("2-abcd", new File(["x"], "no.txt"), {
      status: "failed",
      error: "no",
    });
    const { root, cm } = mount(
      "a [up.txt](staged:1-k3f9) [no.txt](staged:2-abcd) b",
      0,
      { files: [up, no] },
    );
    (root as Element).className = partClass("dropdown-menu-item");
    const loose = root.appendChild(document.createElement("span"));
    loose.innerHTML = "<svg></svg>";
    expect(draws(loose.firstElementChild, "width")).toBe("1rem");
    await waitFor(() =>
      expect(cm.contentDOM.querySelectorAll("svg")).toHaveLength(5),
    );
    for (const svg of cm.contentDOM.querySelectorAll("svg"))
      for (const side of ["width", "height"])
        expect(
          draws(svg, side),
          `${svg.parentElement?.dataset.slot} ${side}`,
        ).toBe("100%");
  });

  it("leaves the gap before the name to the face, or to the box round it", async () => {
    const shot = staged("1-k3f9", png("shot.png"));
    const { cm } = mount(`a ${TOKEN} b`, 0, { files: [shot] });
    expect(draws(part(chipIn(cm), "thumbnail"), "margin-right")).toBe(".3em");
    shot.status = "uploading";
    await refreshed(cm);
    expect(draws(part(chipIn(cm), "face"), "margin-right")).toBe(".3em");
    expect(
      draws(part(chipIn(cm), "thumbnail"), "margin-right"),
    ).toBeUndefined();
    const nameless = mount("a ![](staged:1-k3f9) b", 0, { files: [shot] });
    expect(
      draws(part(chipIn(nameless.cm), "face"), "margin-right"),
    ).toBeUndefined();
  });

  it("draws link text that runs onto a second line as one chip", () => {
    const before = staged("1-k3f9", png("before.png"));
    const { cm } = mount("a ![two\nlines](staged:1-k3f9) b", 0, {
      files: [before],
    });
    expect(chipsIn(cm)).toHaveLength(1);
    expect(shown(chipIn(cm))).toBe("two lines");
  });

  it("draws an SVG from an address that is only a picture, once it has read it", async () => {
    const create = vi.spyOn(URL, "createObjectURL");
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><script>top.sender</script></svg>';
    const files = ["logo.svg", "logo.png", "logo"].map((name, i) =>
      staged(`${i}-abcd`, new File([svg], name, { type: "image/svg+xml" })),
    );
    for (const file of files) {
      const { cm, unmount } = mount(`a ![logo](staged:${file.key}) b`, 0, {
        files: [file],
      });
      const image = () => part(chipIn(cm), "thumbnail") as HTMLImageElement;
      // No `src` rather than an empty one, whose error would leave the chip its icon.
      expect(image().hasAttribute("src")).toBe(false);
      await act(async () => {
        await file.file.arrayBuffer();
      });
      const url = image().getAttribute("src") ?? "";
      expect(url).toBe(svgPicture(await file.file.arrayBuffer()));
      expect(url).toMatch(/^data:image\/svg\+xml,/);
      unmount();
    }
    expect(create).not.toHaveBeenCalled();
  });

  it("gives any file that is no plain picture an address no browser opens", () => {
    const create = vi.spyOn(URL, "createObjectURL");
    for (const [type, opened] of [
      ["image/png", "image/png"],
      ["text/html", "application/octet-stream"],
      ["image/x+xml", "application/octet-stream"],
    ]) {
      const file = staged("1-abcd", new File(["<p>"], "a.png", { type }));
      const { unmount } = mount("a ![a](staged:1-abcd) b", 0, {
        files: [file],
      });
      expect((create.mock.lastCall as [Blob])[0].type).toBe(opened);
      unmount();
    }
  });

  it("gives back a thumbnail's address once the text no longer places it", () => {
    const create = vi.spyOn(URL, "createObjectURL");
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    const token = "![before.png](staged:2-abcd)";
    const before = staged("2-abcd", png("before.png"));
    const { cm, unmount } = mount(`a ${token} b`, 0, { files: [before] });
    expect(create).toHaveBeenCalledOnce();
    const first = create.mock.results[0]?.value;
    act(() => {
      cm.dispatch({
        changes: { from: 1, to: 3 + token.length },
        userEvent: "delete",
      });
    });
    expect(revoke).toHaveBeenCalledWith(first);
    act(() => {
      undo(cm);
    });
    expect(chipsIn(cm)).toHaveLength(1);
    expect(create).toHaveBeenCalledTimes(2);
    const second = create.mock.results[1]?.value;
    unmount();
    expect(revoke).toHaveBeenLastCalledWith(second);
  });
});

describe("pressing a chip", () => {
  const doc = `a ${TOKEN} b`;
  const end = 3 + TOKEN.length;

  it("puts the caret after it and opens its toolbar, until the next keystroke", () => {
    const { root, cm } = mount(doc, 0);
    cmPress(chipIn(cm));
    expect(cm.state.selection.main).toMatchObject({ from: end, to: end });
    expect(toolbarIn(root)?.getAttribute("aria-label")).toBe("Image: shot.png");
    expect(draws(chipIn(cm), "outline-width")).toBe("var(--orz-focus-width)");
    act(() => {
      cmInput(root, "z");
    });
    expect(toolbarIn(root)).toBeNull();
    expect(cmGetValue(root)).toBe(`a ${TOKEN} zb`);
    expect(draws(chipIn(cm), "outline-width")).toBeUndefined();
  });

  /** The space the chip draws on `side` of it. */
  function spaceIn(cm: EditorView, side: "before" | "after"): HTMLElement {
    const found = cm.contentDOM.querySelector<HTMLElement>(
      `[data-space="${side}"]`,
    );
    if (found === null) throw new Error(`no space ${side}`);
    return found;
  }

  it("only places the caret on the space after it", () => {
    const { root, cm } = mount(doc, 0);
    cmPress(spaceIn(cm, "after"));
    expect(toolbarIn(root)).toBeNull();
    expect(cm.state.selection.main).toMatchObject({ from: end, to: end });
  });

  it("puts the caret before it for a press on the space before it", () => {
    const { root, cm } = mount(doc, doc.length);
    cmPress(spaceIn(cm, "before"));
    expect(toolbarIn(root)).toBeNull();
    expect(cm.state.selection.main).toMatchObject({ from: 1, to: 1 });
  });

  it("leaves a press on its spaces with a modifier, or over a selection, alone", () => {
    const { cm } = mount(doc, doc.length);
    const before = spaceIn(cm, "before");
    act(() => {
      before.dispatchEvent(
        new MouseEvent("click", { bubbles: true, button: 0, shiftKey: true }),
      );
    });
    expect(cm.state.selection.main.head).toBe(doc.length);
    act(() => {
      cm.dispatch({ selection: { anchor: 0, head: doc.length } });
    });
    cmPress(spaceIn(cm, "before"));
    expect(cm.state.selection.main).toMatchObject({ from: 0, to: doc.length });
  });

  /**
   * A press as a browser sends it: the caret CodeMirror places as it goes down
   * may draw what was pressed anew, and then the browser clicks nothing.
   */
  describe("right after another", () => {
    const [ONE, TWO] = [
      "![one.png](staged:1-k3f9)",
      "![two.png](staged:2-abcd)",
    ];
    const files = () => [
      staged("1-k3f9", png("one.png")),
      staged("2-abcd", png("two.png")),
    ];
    const at = { clientX: 100, clientY: 20 };

    async function pressAs(
      cm: EditorView,
      target: Element,
      caret: number,
      up: { clientX: number; clientY: number; target?: Element } = at,
    ) {
      const event = (type: string, where: MouseEventInit) =>
        new PointerEvent(type, {
          bubbles: true,
          cancelable: true,
          pointerType: "mouse",
          button: 0,
          ...where,
        });
      act(() => {
        target.dispatchEvent(event("pointerdown", at));
      });
      act(() => {
        cm.dispatch({
          selection: { anchor: caret },
          userEvent: "select.pointer",
        });
      });
      const { target: over = cm.contentDOM, ...where } = up;
      const same = target.isConnected && over.contains(target);
      act(() => {
        over.dispatchEvent(event("mouseup", where));
        if (same) target.dispatchEvent(event("click", where));
      });
      await act(async () => {
        await new Promise((done) => setTimeout(done, 0));
      });
      return { clicked: same };
    }

    /** The first chip pressed, its toolbar up, the second right beside it. */
    function first() {
      const mounted = mount(`a  ${ONE}  ${TWO}, both`, 0, { files: files() });
      cmPress(chipIn(mounted.cm));
      expect(toolbarIn(mounted.root)?.getAttribute("aria-label")).toBe(
        "Image: one.png",
      );
      // The far end of the second, where CodeMirror takes the caret for a press
      // on its middle.
      const between = 4 + ONE.length;
      return { ...mounted, between, far: between + 1 + TWO.length };
    }

    it("opens the second's toolbar, though the browser clicks nothing", async () => {
      const { root, cm, far } = first();
      const { clicked } = await pressAs(cm, chipsIn(cm)[1] as Element, far);
      expect(clicked).toBe(false);
      expect(toolbarIn(root)?.getAttribute("aria-label")).toBe(
        "Image: two.png",
      );
      expect(cm.state.selection.main.head).toBe(far);
    });

    it("opens it while Edit text has the first open", async () => {
      const { root, cm, far } = first();
      act(() => {
        toolbarIn(root)?.querySelector("button")?.click();
      });
      expect(chipsIn(cm)).toHaveLength(1);
      await pressAs(cm, chipIn(cm), far);
      expect(chipsIn(cm)).toHaveLength(2);
      expect(toolbarIn(root)?.getAttribute("aria-label")).toBe(
        "Image: two.png",
      );
    });

    it("takes a press let go somewhere else for no press", async () => {
      const { root, cm, far } = first();
      await pressAs(cm, chipsIn(cm)[1] as Element, far, {
        clientX: 160,
        clientY: 20,
      });
      expect(toolbarIn(root)).toBeNull();
    });

    it("puts the caret on the side of the space pressed", async () => {
      const { cm, between, far } = first();
      const target = chipsIn(cm)[1]?.closest('[data-space="before"]');
      // CodeMirror takes the right half of that space for the chip's far end.
      await pressAs(cm, target as Element, far);
      expect(cm.state.selection.main.head).toBe(between);
    });
  });

  it("leaves a chip under a selection to that selection", () => {
    const { root, cm } = mount(doc, 0);
    act(() => {
      cm.dispatch({ selection: { anchor: 0, head: doc.length } });
    });
    cmPress(chipIn(cm));
    expect(toolbarIn(root)).toBeNull();
    expect(cm.state.selection.main).toMatchObject({ from: 0, to: doc.length });
  });

  it("opens its toolbar for Shift+→ over it, and Escape closes only that", () => {
    const onCancel = vi.fn();
    const { root, cm } = mount(doc, 1, { onCancel });
    cmPressKey(root, "ArrowRight", { shiftKey: true });
    expect(cm.state.selection.main).toMatchObject({ from: 1, to: end });
    expect(toolbarIn(root)).not.toBeNull();
    cmPressKey(root, "Escape");
    expect(toolbarIn(root)).toBeNull();
    expect(onCancel).not.toHaveBeenCalled();
    expect(cm.state.selection.main).toMatchObject({ from: 1, to: end });
    cmPressKey(root, "Escape");
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("is reached with Mod-., and Escape goes back to the text", () => {
    const { root, cm } = mount(doc, 0);
    cmFocus(root);
    cmPress(chipIn(cm));
    act(() => {
      cmPressKey(root, ".", { ctrlKey: true });
    });
    expect(document.activeElement).toBe(button(root, "Edit text"));
    // With Alt, Ctrl or ⌘ held an arrow is the browser's (UI-792).
    const at = document.activeElement as Element;
    const focused = () => document.activeElement?.textContent;
    expect(keysTaken(at, focused)).toEqual([]);
    keyOn(document.activeElement, "ArrowRight");
    expect(document.activeElement).toBe(button(root, "Remove"));
    keyOn(document.activeElement, "Escape");
    expect(document.activeElement).toBe(cm.contentDOM);
    expect(toolbarIn(root)).not.toBeNull();
  });

  it("closes its toolbar when focus leaves the editor", async () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    const { root, cm } = mount(doc, 0);
    cmFocus(root);
    cmPress(chipIn(cm));
    expect(toolbarIn(root)).not.toBeNull();
    await act(async () => {
      outside.focus();
    });
    expect(toolbarIn(root)).toBeNull();
    outside.remove();
  });

  it("removes it as Backspace after it would", () => {
    const docs = [
      `a ${TOKEN} b`,
      `${TOKEN} b`,
      `a ${TOKEN} ${TOKEN} b`,
      `看 ${TOKEN} 你`,
    ];
    for (const text of docs) {
      const units = stagedTokenRanges(text, (key) => key === "1-k3f9");
      units.forEach((unit, index) => {
        const backspaced = mount(text, unit.unitTo);
        cmPressKey(backspaced.root, "Backspace");
        const removed = mount(text, 0);
        cmPress(chipsIn(removed.cm)[index] as HTMLElement);
        act(() => {
          button(removed.root, "Remove").click();
        });
        const label = `${text} #${index}`;
        expect(cmGetValue(removed.root), label).toBe(
          cmGetValue(backspaced.root),
        );
        expect(removed.cm.state.selection.main.head, label).toBe(
          backspaced.cm.state.selection.main.head,
        );
        act(() => {
          undo(removed.cm);
        });
        expect(cmGetValue(removed.root), label).toBe(text);
      });
    }
  });

  it("stays away while an image pair's offer is up", () => {
    const mounted = mountStaging({
      initialValue: "![a](/a.png)\n\n",
      imagePairOffers: "staged",
    });
    act(() => {
      mounted.cm().dispatch({ selection: { anchor: mounted.text().length } });
    });
    pasteFiles(mounted, png("shot.png"));
    expect(mounted.root.querySelector(".cm-image-pair-offer")).not.toBeNull();
    expect(toolbarIn(mounted.root)).toBeNull();
  });
});

describe("Edit text", () => {
  const doc = `a ${TOKEN} b`;
  const end = 3 + TOKEN.length;

  /** `text` with its first chip open under Edit text. */
  function opened(
    text: string,
    options: { files?: StagedFile[]; onCancel?: () => void } = {},
  ) {
    const mounted = mount(text, 0, options);
    cmFocus(mounted.root);
    cmPress(chipIn(mounted.cm));
    act(() => {
      button(mounted.root, "Edit text").click();
    });
    return mounted;
  }

  it("opens the placeholder as markdown with its link text selected", () => {
    const { root, cm } = opened(doc);
    expect(chipsIn(cm)).toHaveLength(0);
    expect(cm.contentDOM.textContent).toContain(TOKEN);
    expect(cm.state.selection.main).toMatchObject({
      from: 4,
      to: 4 + "shot.png".length,
    });
    expect(toolbarIn(root)).toBeNull();
    expect(document.activeElement).toBe(cm.contentDOM);
  });

  it("takes new link text, and is a chip of that name once the caret leaves", () => {
    const shot = staged("1-k3f9", png(SHOT), { renamed: true });
    const { root, cm } = opened(`a ![${SHOT}](staged:1-k3f9) b`, {
      files: [shot],
    });
    act(() => {
      cmInput(root, "the bar");
    });
    expect(cmGetValue(root)).toBe("a ![the bar](staged:1-k3f9) b");
    expect(chipsIn(cm)).toHaveLength(0);
    act(() => {
      cm.dispatch({ selection: { anchor: 0 } });
    });
    const chip = chipIn(cm);
    expect(shown(chip)).toBe("the bar");
    expect(part(chip, "thumbnail")).not.toBeNull();
  });

  it("closes on Escape with the caret after the chip, cancelling nothing", () => {
    const onCancel = vi.fn();
    const { root, cm } = opened(doc, { onCancel });
    cmPressKey(root, "Escape");
    expect(chipsIn(cm)).toHaveLength(1);
    expect(cm.state.selection.main).toMatchObject({ from: end, to: end });
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("closes when focus leaves the editor", async () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    const { cm } = opened(doc);
    await act(async () => {
      outside.focus();
    });
    expect(chipsIn(cm)).toHaveLength(1);
    expect(cm.state.selection.main).toMatchObject({ from: end, to: end });
    outside.remove();
  });

  it("deletes one character at a time while open", () => {
    const { root, cm } = opened(doc);
    act(() => {
      cm.dispatch({ selection: { anchor: 4 + "shot.png".length } });
    });
    cmPressKey(root, "Backspace");
    expect(cmGetValue(root)).toBe("a ![shot.pn](staged:1-k3f9) b");
  });

  it("puts the caret between the brackets of empty link text", () => {
    const { cm } = opened("a ![](staged:1-k3f9) b");
    expect(cm.state.selection.main).toMatchObject({ from: 4, to: 4 });
  });

  it("lets the file go once its markdown is broken, and undo brings both back", () => {
    const mounted = mountStaging({ initialValue: "see " });
    act(() => {
      mounted.hook().stage([png("shot.png")]);
    });
    cmFocus(mounted.root);
    cmPress(chipIn(mounted.cm()));
    act(() => {
      button(mounted.root, "Edit text").click();
    });
    const close = mounted.text().indexOf("](");
    act(() => {
      mounted.cm().dispatch({
        changes: { from: close, to: close + 1 },
        userEvent: "delete.backward",
      });
    });
    act(() => {
      mounted.cm().dispatch({ selection: { anchor: 0 } });
    });
    expect(chipsIn(mounted.cm())).toHaveLength(0);
    expect(mounted.hook().staged).toEqual([]);
    act(() => {
      undo(mounted.cm());
    });
    expect(chipsIn(mounted.cm())).toHaveLength(1);
    expect(mounted.hook().staged).toHaveLength(1);
  });
});
