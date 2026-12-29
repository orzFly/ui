import { undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import { act, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeEditor } from "../src/components/code-editor.tsx";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import { cmGetValue, cmView, queueSelectionChange } from "./cm.ts";

// CodeMirror decides once, as it is imported, that it runs on iOS.
const { phone, desktop } = vi.hoisted(() => {
  const say = (vendor: string, userAgent: string) => {
    Object.defineProperty(navigator, "vendor", {
      configurable: true,
      get: () => vendor,
    });
    Object.defineProperty(navigator, "userAgent", {
      configurable: true,
      get: () => userAgent,
    });
  };
  const phone = () =>
    say(
      "Apple Computer, Inc.",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1",
    );
  phone();
  return {
    phone,
    desktop: () =>
      say("Apple Computer, Inc.", "Mozilla/5.0 (Macintosh) Version/27.3"),
  };
});

/** The private member the extension reads through. */
type Observed = { observer: { forceFlush: () => void; delayedFlush: number } };
const observerOf = (view: EditorView) => (view as unknown as Observed).observer;

const doc = (view: EditorView) => view.state.doc.toString();
const line = (view: EditorView) => {
  const found = view.contentDOM.querySelector(".cm-line");
  if (found === null) throw new Error("no line");
  return found;
};

/** One of WebKit's own events, to the element it goes to. */
function tell(view: EditorView, inputType: string, data: string | null) {
  view.contentDOM.dispatchEvent(
    new InputEvent("input", { bubbles: true, inputType, data }),
  );
}

/** The line's text, as the input method rewrites it in the page. */
function write(view: EditorView, text: string) {
  const node = [...line(view).childNodes].find((n) => n instanceof Text);
  if (node instanceof Text) node.data = text;
  else line(view).prepend(document.createTextNode(text));
  const at = [...line(view).childNodes].find((n) => n instanceof Text);
  if (at !== undefined) document.getSelection()?.collapse(at, text.length);
}

/** CodeMirror's observer has been called, and no frame has come yet. */
const observed = () => new Promise<void>((done) => setTimeout(done, 0));

/** A step of the composition: the text so far, as `insertCompositionText` writes it. */
async function compose(view: EditorView, text: string) {
  if (!view.compositionStarted) {
    view.contentDOM.dispatchEvent(
      new CompositionEvent("compositionstart", { bubbles: true }),
    );
  }
  write(view, text);
  tell(view, "insertCompositionText", text);
  await observed();
}

/** How WebKit ends one: the text comes out, the picked word, if any, goes in. */
async function finish(view: EditorView, word: string) {
  write(view, "");
  tell(view, "deleteCompositionText", null);
  await Promise.resolve();
  if (word !== "") {
    write(view, word);
    tell(view, "insertFromComposition", word);
  }
  view.contentDOM.dispatchEvent(
    new CompositionEvent("compositionend", { bubbles: true, data: word }),
  );
  await observed();
}

// The frame CodeMirror puts its reading off to comes only when a test asks.
let frames: FrameRequestCallback[] = [];
let undoQueue = () => {};

beforeEach(() => {
  undoQueue = queueSelectionChange();
  frames = [];
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) =>
    frames.push(run),
  );
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    frames[id - 1] = () => {};
  });
});

afterEach(() => {
  undoQueue();
  vi.restoreAllMocks();
  phone();
});

function editor(): EditorView {
  const { container } = render(<CodeEditor autoFocus />);
  return cmView(container);
}

describe("compositionPromptRead", () => {
  it("has the method of CodeMirror's it reads through", () => {
    // Private to @codemirror/view: with it gone or renamed the extension does
    // nothing, and iOS pinyin leaves stray letters again (UI-739).
    expect(observerOf(editor()).forceFlush).toBeTypeOf("function");
  });

  it("takes in a composition that got shorter before anything can write", async () => {
    const view = editor();
    for (const text of ["t", "ti", "ti a", "ti an"]) await compose(view, text);
    expect(doc(view)).toBe("ti an");

    await compose(view, "tian");
    expect(observerOf(view).delayedFlush).toBe(-1);
    view.dispatch({});
    expect(line(view).textContent).toBe("tian");
    expect(doc(view)).toBe("tian");
  });

  it("takes in the picked word, which WebKit takes the pinyin out for first", async () => {
    const view = editor();
    for (const text of ["t", "tian", "tian qi"]) await compose(view, text);

    await finish(view, "天气");
    view.dispatch({});
    expect(line(view).textContent).toBe("天气");
    expect(doc(view)).toBe("天气");
  });

  it("takes in the last letter deleted", async () => {
    const view = editor();
    for (const text of ["n", "ni", "n"]) await compose(view, text);

    await finish(view, "");
    view.dispatch({});
    expect(doc(view)).toBe("");
  });

  it("leaves a deletion unread until the composition ends", async () => {
    const view = editor();
    for (const text of ["t", "tian qi"]) await compose(view, text);

    // Read here, the deletion would redraw the line between WebKit's taking
    // the pinyin out and its putting the word in.
    write(view, "");
    tell(view, "deleteCompositionText", null);
    expect(doc(view)).toBe("tian qi");
  });

  it("leaves the reading to CodeMirror anywhere but on iOS", async () => {
    const view = editor();
    const read = vi.spyOn(observerOf(view), "forceFlush");
    desktop();
    await compose(view, "t");
    await finish(view, "天");
    expect(read).not.toHaveBeenCalled();
  });

  it("undoes a composed word in one step", async () => {
    const view = editor();
    for (const text of ["t", "ti a", "ti an", "tian"])
      await compose(view, text);
    await finish(view, "天");
    expect(doc(view)).toBe("天");
    undo(view);
    expect(doc(view)).toBe("");
  });
});

describe("a host that draws the editor at every key", () => {
  /** How many transactions installed extensions anew. */
  function counting() {
    const seen = { installs: 0 };
    const extension = EditorView.updateListener.of((update) => {
      seen.installs += update.transactions.filter((t) => t.reconfigured).length;
    });
    return { seen, extension };
  }

  it("installs no extension again, so nothing is written to the editor", () => {
    const { seen, extension } = counting();
    function Host() {
      const [draft, setDraft] = useState("");
      return (
        <>
          <MarkdownEditor extensions={extension} onChange={setDraft} />
          <output>{draft}</output>
        </>
      );
    }
    const { container } = render(<Host />);
    seen.installs = 0;
    for (const text of ["t", "ti", "tia"]) {
      act(() => {
        cmView(container).dispatch({
          changes: { from: text.length - 1, insert: text.at(-1) },
        });
      });
    }
    expect(container.querySelector("output")?.textContent).toBe("tia");
    expect(seen.installs).toBe(0);
  });

  it("installs them again for a prop of theirs that changed", () => {
    const { seen, extension } = counting();
    const text = "![a](a.png) → ![b](b.log)";
    const { container, rerender } = render(
      <MarkdownEditor initialValue={text} extensions={extension} />,
    );
    const arrow = () => container.querySelector(".cm-image-pair-arrow");
    expect(arrow()).not.toBeNull();
    seen.installs = 0;

    rerender(
      <MarkdownEditor
        initialValue={text}
        extensions={extension}
        isImage={(url) => url.endsWith(".png")}
      />,
    );
    expect(seen.installs).toBe(1);
    expect(arrow()).toBeNull();
    expect(cmGetValue(container)).toBe(text);
  });
});
