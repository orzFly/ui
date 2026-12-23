import { undo } from "@codemirror/commands";
import { showTooltip } from "@codemirror/view";
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { partPx } from "../../ui/test/part-css.ts";
import {
  MarkdownEditor,
  type MarkdownEditorProps,
} from "../src/components/markdown-editor.tsx";
import type { PastedImage } from "../src/extensions/image-pairs.ts";
import { cleanupInAct, cmPressKey, cmView } from "./cm.ts";
import { IMAGE_PAIR_CASES } from "./image-pair-cases.ts";
import { dropFiles, mountStaging, pasteFiles } from "./staging.tsx";

afterEach(cleanupInAct);

const A = "![a](/a.png)";
const B = "![b](/b.png)";

function editor(doc: string, offers?: MarkdownEditorProps["imagePairOffers"]) {
  const view = render(
    <MarkdownEditor initialValue={doc} imagePairOffers={offers} />,
  );
  return { root: view.container, cm: () => cmView(view.container) };
}

/** Put `text` in at `at` the way a paste or a drop does. */
function insert(
  root: ParentNode,
  at: number,
  text: string,
  userEvent = "input.paste",
) {
  const view = cmView(root);
  act(() => {
    view.dispatch({
      changes: { from: at, insert: text },
      selection: { anchor: at + text.length },
      userEvent,
    });
  });
}

function offer(root: ParentNode): HTMLButtonElement | null {
  return root.querySelector<HTMLButtonElement>(".cm-image-pair-offer button");
}

const arrows = (root: ParentNode) =>
  [...root.querySelectorAll(".cm-image-pair-arrow")].map(
    (el) => el.textContent,
  );

describe("the green arrow", () => {
  it.each(IMAGE_PAIR_CASES)("$name → pair: $pair", ({ markdown, pair }) => {
    const { root } = editor(markdown);
    expect(arrows(root).length > 0).toBe(pair);
  });

  it("follows an edit that makes or breaks a pair", () => {
    const { root, cm } = editor(`${A} ${B}\n`);
    expect(arrows(root)).toEqual([]);
    act(() => {
      cm().dispatch({ changes: { from: A.length, insert: " ->" } });
    });
    expect(arrows(root)).toEqual(["->"]);
    expect(
      root.querySelector(".cm-image-pair-arrow")?.getAttribute("title"),
    ).toBe("Shown as a comparison");
  });
});

describe("the offer to compare", () => {
  it("joins a pasted image to the lone one above, as one undo step", () => {
    const { root, cm } = editor(`${A}\n\n`);
    insert(root, cm().state.doc.length, B);
    const button = offer(root);
    expect(button?.textContent).toBe("Compare with the image above");
    act(() => button?.click());
    expect(cm().state.doc.toString()).toBe(`${A} → ${B}`);
    expect(cm().state.selection.main.head).toBe(`${A} → ${B}`.length);
    expect(offer(root)).toBeNull();
    expect(arrows(root)).toEqual(["→"]);
    act(() => {
      undo(cm());
    });
    expect(cm().state.doc.toString()).toBe(`${A}\n\n${B}`);
  });

  it("joins a second image pasted on the first one's line", () => {
    const { root, cm } = editor(`${A} `);
    insert(root, cm().state.doc.length, B);
    const button = offer(root);
    expect(button?.textContent).toBe("Compare with the image before");
    act(() => button?.click());
    expect(cm().state.doc.toString()).toBe(`${A} → ${B}`);
  });

  it("offers nothing for a second image pasted into a sentence", () => {
    const { root, cm } = editor(`see ${A} `);
    insert(root, cm().state.doc.length, B);
    expect(offer(root)).toBeNull();
  });

  it("keeps a list item's prefix", () => {
    const { root, cm } = editor(`- ${A}\n\n  `);
    insert(root, cm().state.doc.length, B);
    act(() => offer(root)?.click());
    expect(cm().state.doc.toString()).toBe(`- ${A} → ${B}`);
    expect(arrows(root)).toEqual(["→"]);
  });

  it("keeps a quote's prefix", () => {
    const { root, cm } = editor(`> ${A}\n>\n> `);
    insert(root, cm().state.doc.length, B);
    act(() => offer(root)?.click());
    expect(cm().state.doc.toString()).toBe(`> ${A} → ${B}`);
    expect(arrows(root)).toEqual(["→"]);
  });

  it("offers to compare two images dropped at once", () => {
    const { root } = editor("");
    insert(root, 0, `${A}\n\n${B}`, "input.drop");
    expect(offer(root)?.textContent).toBe("Compare");
    act(() => offer(root)?.click());
    expect(cmView(root).state.doc.toString()).toBe(`${A} → ${B}`);
  });

  it("offers nothing above text, above a pair, or for typed text", () => {
    const cases: Array<[string, string]> = [
      ["Some words.\n\n", "input.paste"],
      [`${A} ${A}\n\n`, "input.paste"],
      [`${A}\n\n`, "input.type"],
    ];
    for (const [doc, userEvent] of cases) {
      const { root, cm } = editor(doc);
      insert(root, cm().state.doc.length, B, userEvent);
      expect(offer(root), `${JSON.stringify(doc)} ${userEvent}`).toBeNull();
    }
  });

  it("offers for any image a paste puts in, not only an uploaded file's", () => {
    const { root, cm } = editor("![a](https://example.com/a.png)\n\n");
    insert(root, cm().state.doc.length, "![b](https://example.com/b.png)");
    expect(offer(root)?.textContent).toBe("Compare with the image above");
  });

  it("stands aside while the paste's own options are up", () => {
    const { root, cm } = editor(`${A}\n\n`);
    const data = new DataTransfer();
    data.setData("text/plain", `${B}\nand a second line`);
    const event = new ClipboardEvent("paste", {
      clipboardData: data,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      cm().dispatch({ selection: { anchor: cm().state.doc.length } });
      cm().contentDOM.dispatchEvent(event);
    });
    expect(root.querySelector(".cm-paste-options")).not.toBeNull();
    expect(offer(root)).toBeNull();
  });

  it("goes away on the next edit or caret move", () => {
    const typed = editor(`${A}\n\n`);
    insert(typed.root, typed.cm().state.doc.length, B);
    act(() => {
      typed.cm().dispatch({ changes: { from: 0, insert: "x" } });
    });
    expect(offer(typed.root)).toBeNull();

    const moved = editor(`${A}\n\n`);
    insert(moved.root, moved.cm().state.doc.length, B);
    act(() => {
      moved.cm().dispatch({ selection: { anchor: 0 } });
    });
    expect(offer(moved.root)).toBeNull();
  });

  it("is reachable with Mod-. and Escape goes back to the text", () => {
    const { root, cm } = editor(`${A}\n\n`);
    insert(root, cm().state.doc.length, B);
    const end = cm().state.doc.length;
    act(() => {
      cmPressKey(root, ".", { ctrlKey: true });
    });
    expect(document.activeElement).toBe(offer(root));
    act(() => {
      offer(root)?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(cm().contentDOM);
    expect(cm().state.selection.main.head).toBe(end);
  });

  it("opens above the caret's line, clear of what the app puts under the editor", () => {
    const { root, cm } = editor(`${A}\n\n`);
    insert(root, cm().state.doc.length, B);
    const shown = cm()
      .state.facet(showTooltip)
      .filter((tip) => tip !== null && tip.pos === cm().state.doc.length);
    expect(shown.map((tip) => tip?.above)).toEqual([true]);
  });

  it("is a strip a finger can tap, its button with its hit area", () => {
    const { root, cm } = editor(`${A}\n\n`);
    insert(root, cm().state.doc.length, B);
    const strip = root.querySelector(".cm-image-pair-offer") as Element;
    expect(partPx(strip, "min-height", { touch: true })).toBe(36);
    const button = offer(root) as Element;
    expect(partPx(button, "min-width", { touch: true })).toBe(36);
    for (const side of ["min-width", "min-height"])
      expect(
        partPx(button, side, { touch: true, pseudo: "::after" }),
        side,
      ).toBe(36);
  });
});

describe("files embedded as images", () => {
  const isImage = (url: string) => !/\.(ts|md|pdf)$/.test(url);
  const TS = "![a](/files/retry.ts)";
  const MD = "![b](/files/notes.md)";
  const files = (doc: string, test: typeof isImage | undefined = isImage) => {
    const { container } = render(
      <MarkdownEditor initialValue={doc} isImage={test} />,
    );
    return container;
  };

  it("get no arrow, on either side of an image or on both", () => {
    for (const doc of [`${TS} → ${MD}`, `${TS} → ${B}`, `${A} → ${MD}`]) {
      expect(arrows(files(doc)), doc).toEqual([]);
    }
    expect(arrows(files(`${A} → ${B}`))).toEqual(["→"]);
  });

  it("get no offer, pasted or already there", () => {
    const cases: Array<[string, string]> = [
      [`${TS}\n\n`, MD],
      [`${A}\n\n`, MD],
      [`${TS}\n\n`, B],
      [`${A} `, MD],
      ["", `${TS}\n\n${MD}`],
      ["", `${A} ${MD}`],
    ];
    for (const [doc, pasted] of cases) {
      const root = files(doc);
      insert(root, cmView(root).state.doc.length, pasted);
      expect(offer(root), JSON.stringify([doc, pasted])).toBeNull();
    }
    const root = files(`${A}\n\n`);
    insert(root, cmView(root).state.doc.length, B);
    expect(offer(root)).not.toBeNull();
  });

  it("are images to an editor told nothing", () => {
    const { container } = render(
      <MarkdownEditor initialValue={`${TS} → ${MD}`} />,
    );
    expect(arrows(container)).toEqual(["→"]);
  });

  it("follow a test that changes", () => {
    const view = render(
      <MarkdownEditor initialValue={`${TS} → ${MD}`} isImage={() => true} />,
    );
    expect(arrows(view.container)).toEqual(["→"]);
    view.rerender(
      <MarkdownEditor initialValue={`${TS} → ${MD}`} isImage={isImage} />,
    );
    expect(arrows(view.container)).toEqual([]);
  });

  it("are told by their own type while staged, whatever the test says", () => {
    const embedAll = { isImage: () => true };
    const drop = (...dropped: File[]) => {
      const mounted = mountStaging({ staging: embedAll });
      dropFiles(mounted, ...dropped);
      return offer(mounted.root)?.textContent;
    };
    const png = new File(["bytes"], "a.png", { type: "image/png" });
    const untyped = new File(["bytes"], "b.avif");
    const ts = new File(["bytes"], "retry.ts", { type: "video/mp2t" });
    const md = new File(["bytes"], "notes.md");
    expect(drop(png, untyped)).toBe("Compare");
    expect(drop(ts, md)).toBeUndefined();
    expect(drop(png, md)).toBeUndefined();
  });
});

describe("which images just put in count", () => {
  const png = (name: string) =>
    new File(["bytes"], name, { type: "image/png" });
  const REMOTE = "![b](https://example.com/b.png)";

  function staged(offers?: MarkdownEditorProps["imagePairOffers"]) {
    const mounted = mountStaging({
      initialValue: `${A}\n\n`,
      imagePairOffers: offers,
    });
    act(() => {
      mounted.cm().dispatch({
        selection: { anchor: mounted.cm().state.doc.length },
      });
    });
    return mounted;
  }

  it("counts every image when left out, a staged file's among them", () => {
    const mounted = staged();
    pasteFiles(mounted, png("shot.png"));
    expect(offer(mounted.root)?.textContent).toBe(
      "Compare with the image above",
    );
    const typed = staged();
    insert(typed.root, typed.cm().state.doc.length, REMOTE);
    expect(offer(typed.root)?.textContent).toBe("Compare with the image above");
  });

  it('counts only a file the editor staged under "staged"', () => {
    const pasted = staged("staged");
    pasteFiles(pasted, png("shot.png"));
    expect(offer(pasted.root)?.textContent).toBe(
      "Compare with the image above",
    );
    act(() => offer(pasted.root)?.click());
    // The placeholder keeps the space on each side of it that it went in with.
    expect(pasted.text()).toMatch(
      /^!\[a\]\(\/a\.png\) → {2}!\[shot\.png\]\(staged:\d+-[a-z0-9]+\) $/,
    );
    expect(arrows(pasted.root)).toEqual(["→"]);
    // Past the space the chip draws with it, not between the two.
    expect(pasted.cm().state.selection.main.head).toBe(pasted.text().length);

    const dropped = mountStaging({ imagePairOffers: "staged" });
    dropFiles(dropped, png("before.png"), png("after.png"));
    expect(offer(dropped.root)?.textContent).toBe("Compare");
  });

  it("marks the arrow between two staged files' chips once", () => {
    const mounted = mountStaging({ imagePairOffers: "staged" });
    dropFiles(mounted, png("before.png"), png("after.png"));
    act(() => offer(mounted.root)?.click());
    expect(mounted.text()).toMatch(/\) {2}→ {2}!\[after/);
    expect(
      mounted.cm().contentDOM.querySelectorAll("[data-slot=staged-token]"),
    ).toHaveLength(2);
    expect(arrows(mounted.root)).toEqual(["→"]);
  });

  it('offers nothing under "staged" for an image pasted as text', () => {
    for (const text of [REMOTE, "![b](staged:9-nobody)"]) {
      const mounted = staged("staged");
      insert(mounted.root, mounted.cm().state.doc.length, text);
      expect(offer(mounted.root), text).toBeNull();
    }
    // An editor without staging has no staged files to count.
    const { root, cm } = editor(`${A}\n\n`, "staged");
    insert(root, cm().state.doc.length, "![b](staged:1-abcd)");
    expect(offer(root)).toBeNull();
  });

  it("asks a function about each image, with its address", () => {
    const seen: PastedImage[] = [];
    const ours = (image: PastedImage) => {
      seen.push(image);
      return image.url.startsWith("https://files.example/");
    };
    const kept = editor(`${A}\n\n`, ours);
    const at = kept.cm().state.doc.length;
    const text = '![b](https://files.example/b.png "B")';
    insert(kept.root, at, text);
    expect(seen).toEqual([
      { from: at, to: at + text.length, url: "https://files.example/b.png" },
    ]);
    expect(offer(kept.root)?.textContent).toBe("Compare with the image above");

    const refused = editor(`${A}\n\n`, ours);
    insert(refused.root, refused.cm().state.doc.length, REMOTE);
    expect(offer(refused.root)).toBeNull();
  });

  it("still marks every pair's arrow, whatever counts", () => {
    const { root } = editor(`${A} → ${REMOTE}\n`, "staged");
    expect(arrows(root)).toEqual(["→"]);
  });
});
