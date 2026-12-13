import {
  autocompletion,
  type CompletionSource,
  completionStatus,
  startCompletion,
} from "@codemirror/autocomplete";
import { undo } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { hasUnsavedWork } from "@orz/ui/lib/unsaved-guard";
import { act, render, waitFor } from "@testing-library/react";
import { createRef, type ReactElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TYPED, touchTextPx } from "../../ui/test/touch-text.ts";
import {
  CodeEditor,
  type CodeEditorHandle,
  PROGRAMMATIC_USER_EVENT,
} from "../src/components/code-editor.tsx";
import { jsonSupport } from "../src/extensions/json.ts";
import { cmPlaceholder, cmSetValue, cmView } from "./cm.ts";

function mount(initialValue = "start") {
  const ref = createRef<CodeEditorHandle>();
  const view = render(<CodeEditor ref={ref} initialValue={initialValue} />);
  const handle = ref.current;
  if (handle === null) throw new Error("CodeEditor exposed no handle");
  return { view, handle, cm: cmView(view.container) };
}

describe("CodeEditor provenance", () => {
  it("leaves a write tagged as programmatic out of userChanged", () => {
    const { handle, cm } = mount();
    cm.dispatch({
      changes: { from: 0, insert: "machine: " },
      userEvent: PROGRAMMATIC_USER_EVENT,
    });
    expect(handle.getValue()).toBe("machine: start");
    expect(handle.userChanged()).toBe(false);
  });

  it("counts a typed change", () => {
    const { view, handle } = mount();
    expect(handle.userChanged()).toBe(false);
    cmSetValue(view.container, "typed");
    expect(handle.userChanged()).toBe(true);
  });

  it("counts a move.* transaction, which no whitelist of input events names", () => {
    const { handle, cm } = mount("a\nb");
    cm.dispatch({
      changes: { from: 0, to: 3, insert: "b\na" },
      userEvent: "move.line",
    });
    expect(handle.userChanged()).toBe(true);
  });

  it("counts a batch that mixes one unannotated change with tagged ones", () => {
    const { handle, cm } = mount();
    const tagged = cm.state.update({
      changes: { from: 0, insert: "a" },
      userEvent: PROGRAMMATIC_USER_EVENT,
    });
    const unannotated = tagged.state.update({
      changes: { from: 0, insert: "b" },
    });
    const taggedAgain = unannotated.state.update({
      changes: { from: 0, insert: "c" },
      userEvent: PROGRAMMATIC_USER_EVENT,
    });
    // One view update carrying all three, as a batched dispatch produces.
    cm.update([tagged, unannotated, taggedAgain]);
    expect(cm.state.doc.toString()).toBe("cbastart");
    expect(handle.userChanged()).toBe(true);
  });

  it("counts setValue, which is deliberately unannotated", () => {
    const { handle } = mount();
    handle.setValue("replaced");
    expect(handle.getValue()).toBe("replaced");
    expect(handle.userChanged()).toBe(true);
  });

  it("counts append and leaves the caret after the appended text", () => {
    const { handle, cm } = mount();
    handle.append(" and more");
    expect(handle.getValue()).toBe("start and more");
    expect(cm.state.selection.main.head).toBe("start and more".length);
    expect(handle.userChanged()).toBe(true);
  });

  it("hands the view out on mount and takes it back on unmount", () => {
    const onView = vi.fn<(view: EditorView | null) => void>();
    const view = render(<CodeEditor onView={onView} />);
    expect(onView).toHaveBeenCalledTimes(1);
    expect(onView.mock.calls[0]?.[0]).toBe(cmView(view.container));
    view.unmount();
    expect(onView).toHaveBeenLastCalledWith(null);
  });
});

describe("CodeEditor", () => {
  it("reconfigures readOnly and placeholder without rebuilding the view", () => {
    const view = render(<CodeEditor placeholder="first" />);
    const cm = cmView(view.container);
    cmSetValue(view.container, "kept in history");

    view.rerender(<CodeEditor placeholder="second" readOnly />);
    expect(cmView(view.container)).toBe(cm);
    expect(cm.state.readOnly).toBe(true);

    view.rerender(<CodeEditor placeholder="second" />);
    expect(cm.state.readOnly).toBe(false);
    undo(cm);
    expect(cm.state.doc.toString()).toBe("");
    expect(cmPlaceholder(view.container)).toBe("second");
  });

  it("registers a dirty source", () => {
    const view = render(<CodeEditor initialValue="start" />);
    cmSetValue(view.container, "edited");
    expect(hasUnsavedWork()).toBe(true);
  });

  it("registers none when its owner manages the dirty state", () => {
    const view = render(<CodeEditor initialValue="start" ownerManagedDirty />);
    cmSetValue(view.container, "edited");
    expect(hasUnsavedWork()).toBe(false);
  });

  it("keeps the same handle across a re-render with new props", () => {
    const ref = createRef<CodeEditorHandle>();
    const view = render(<CodeEditor ref={ref} placeholder="first" />);
    const first = ref.current;
    view.rerender(<CodeEditor ref={ref} placeholder="second" readOnly />);
    expect(first).not.toBeNull();
    expect(ref.current).toBe(first);
  });

  it("reports whether dismissCompletion closed an open panel", async () => {
    const source: CompletionSource = (context) => ({
      from: context.pos,
      options: [{ label: "alpha" }, { label: "beta" }],
    });
    const ref = createRef<CodeEditorHandle>();
    const view = render(
      <CodeEditor
        ref={ref}
        extensions={autocompletion({ override: [source] })}
      />,
    );
    const cm = cmView(view.container);
    expect(ref.current?.dismissCompletion()).toBe(false);

    startCompletion(cm);
    await waitFor(() => expect(completionStatus(cm.state)).toBe("active"));
    expect(ref.current?.dismissCompletion()).toBe(true);
    expect(completionStatus(cm.state)).toBeNull();
    expect(ref.current?.dismissCompletion()).toBe(false);
  });
});

describe("CodeEditor input attributes", () => {
  function inputAttributes(container: HTMLElement) {
    const content = cmView(container).contentDOM;
    return {
      spellcheck: content.getAttribute("spellcheck"),
      autocapitalize: content.getAttribute("autocapitalize"),
      autocorrect: content.getAttribute("autocorrect"),
    };
  }

  const prose = {
    spellcheck: "true",
    autocapitalize: "sentences",
    autocorrect: "on",
  };
  const code = {
    spellcheck: "false",
    autocapitalize: "off",
    autocorrect: "off",
  };

  it("checks and capitalises prose by default", () => {
    const view = render(<CodeEditor />);
    expect(inputAttributes(view.container)).toEqual(prose);
  });

  it("leaves a JSON document unchecked and uncapitalised", () => {
    const view = render(<CodeEditor language={jsonSupport} />);
    expect(inputAttributes(view.container)).toEqual(code);
  });

  it("does the same when jsonSupport comes in after the shell, through extensions", () => {
    const view = render(<CodeEditor extensions={jsonSupport} />);
    expect(inputAttributes(view.container)).toEqual(code);
  });
});

// iOS Safari zooms the page into a focused field whose text is under 16px, a
// tablet's at `md` and up too, and a read-only editor still takes the focus.
describe("CodeEditor's text on touch", () => {
  it.each([false, true])("is 16px at every width, read-only %s", (readOnly) => {
    const view = render(
      <div className="text-ui-sm">
        <CodeEditor readOnly={readOnly} initialValue="text" />
      </div>,
    );
    const content = view.container.querySelector(TYPED);
    if (content === null) throw new Error("no editable content");
    expect(touchTextPx(content, { wide: true })).toBeGreaterThanOrEqual(16);
    expect(touchTextPx(content, { wide: false })).toBeGreaterThanOrEqual(16);
  });
});

describe("CodeEditor's line numbers", () => {
  it("come and go without rebuilding the view", () => {
    const onView = vi.fn<(view: EditorView | null) => void>();
    const view = render(<CodeEditor initialValue={"a\nb"} onView={onView} />);
    const gutters = () => view.container.querySelector(".cm-gutters");
    expect(gutters()).toBeNull();

    view.rerender(
      <CodeEditor initialValue={"a\nb"} onView={onView} lineNumbers />,
    );
    expect(gutters()).not.toBeNull();
    expect(gutters()?.textContent).toContain("2");

    view.rerender(<CodeEditor initialValue={"a\nb"} onView={onView} />);
    expect(gutters()).toBeNull();
    expect(onView).toHaveBeenCalledTimes(1);
  });
});

describe("CodeEditor's selection without the focus", () => {
  it("keeps the selected text in the selection's colour", async () => {
    const view = render(<CodeEditor initialValue="select me" />);
    const cm = cmView(view.container);
    const marked = () => view.container.querySelector(".cm-selection-text");
    cm.focus();
    cm.dispatch({ selection: { anchor: 0, head: 6 } });
    await waitFor(() => expect(cm.hasFocus).toBe(true));
    expect(marked()).toBeNull();

    cm.contentDOM.blur();
    await waitFor(() => expect(marked()?.textContent).toBe("select"));

    cm.focus();
    await waitFor(() => expect(marked()).toBeNull());
  });

  it("marks nothing for a caret", async () => {
    const view = render(<CodeEditor initialValue="caret" />);
    const cm = cmView(view.container);
    cm.dispatch({ selection: { anchor: 2 } });
    expect(view.container.querySelector(".cm-selection-text")).toBeNull();
  });
});

describe("CodeEditor as a document", () => {
  // Under raymond a document that draws its own well keeps its text 2px off
  // the bevel; one in a document pane leaves the well to the pane.
  it("keeps 2px inside its own well under raymond, over the caller's padding", () => {
    const view = render(
      <CodeEditor purpose="document" className="px-2 py-2" />,
    );
    const host = view.container.querySelector('[data-slot="code-editor"]');
    expect(host?.className).toContain(
      "raymond:not-in-data-[purpose=document]:*:m-0.5",
    );
    expect(host?.className).toMatch(/(^| )px-2 py-2( |$)/);
    expect(host?.className).not.toMatch(/:p-0\.5\b/);
    expect(host?.className).toContain(
      "raymond:in-data-[purpose=document]:shadow-none",
    );
  });
});

// The view mounts in an effect, after the page is laid out and, served from a
// server, drawn; a host that stood empty until then grew by a line or more
// under a page that had placed itself against it (UI-511). Its stand-in holds
// the place: the document, or the placeholder an empty one shows, in the box
// the content will take. happy-dom lays nothing out, so the box is compared
// rule by rule with the view's, whose theme it computes.
describe("CodeEditor before its view mounts", () => {
  const BOX = [
    "paddingTop",
    "paddingBottom",
    "paddingLeft",
    "paddingRight",
    "lineHeight",
    "whiteSpace",
    "wordBreak",
    "overflowWrap",
    "tabSize",
  ] as const;

  /** The server's markup for `element`, in the page, and its stand-in. */
  function served(element: ReactElement) {
    const container = document.createElement("div");
    container.innerHTML = renderToString(element);
    document.body.append(container);
    const host = container.querySelector('[data-slot="code-editor"]');
    const standIn = host?.querySelector<HTMLElement>(
      ':scope > [data-slot="code-editor-stand-in"]',
    );
    if (standIn == null) throw new Error("the served host holds no stand-in");
    return { container, host, standIn };
  }

  function box(el: Element, keys: readonly (typeof BOX)[number][] = BOX) {
    const style = getComputedStyle(el);
    return Object.fromEntries(keys.map((key) => [key, style[key]]));
  }

  it("serves the document in the content's box", () => {
    const element = <CodeEditor initialValue={"first\r\nsecond\n"} />;
    const { container, host, standIn } = served(element);
    expect(host?.children).toHaveLength(1);
    expect(standIn.getAttribute("aria-hidden")).toBe("true");
    const view = render(element);
    const cm = cmView(view.container);
    // Its last line too, which the document leaves empty: the <br> ends it.
    expect(standIn.textContent).toBe(cm.state.doc.toString());
    expect(standIn.lastChild?.nodeName).toBe("BR");
    expect(box(standIn)).toEqual(box(cm.contentDOM));
    container.remove();
  });

  it("serves the placeholder an empty one shows, or one empty line", () => {
    const { container, standIn } = served(
      <CodeEditor placeholder="Write a comment…" />,
    );
    expect(standIn.textContent).toBe("Write a comment…");
    const bare = served(<CodeEditor />);
    expect(bare.standIn.textContent).toBe("");
    expect(bare.standIn.childNodes).toHaveLength(1);
    expect(bare.standIn.firstChild?.nodeName).toBe("BR");
    container.remove();
    bare.container.remove();
  });

  it("leaves line numbers' room above and below, and either side", () => {
    const element = <CodeEditor initialValue={"a\nb"} lineNumbers />;
    const { container, standIn } = served(element);
    const view = render(element);
    const cm = cmView(view.container);
    const block = ["paddingTop", "paddingBottom", "lineHeight"] as const;
    expect(box(standIn, block)).toEqual(box(cm.contentDOM, block));
    // A line's own padding, which happy-dom reads no further than this.
    expect(getComputedStyle(standIn).paddingRight).toBe(
      getComputedStyle(cm.contentDOM).getPropertyValue("--orz-cm-line-pad"),
    );
    container.remove();
  });

  it("wears the classes a code language gives the view's root, and its face", () => {
    const element = <CodeEditor language={jsonSupport} initialValue="{}" />;
    const { container, standIn } = served(element);
    const view = render(element);
    expect(cmView(view.container).dom.classList.contains("cm-code")).toBe(true);
    expect(standIn.classList.contains("cm-code")).toBe(true);
    expect(standIn.classList.contains("font-ui")).toBe(true);
    container.remove();
  });

  it("hydrates as served, then gives its place to the view", async () => {
    const element = (
      <CodeEditor initialValue="text" placeholder="Write…" lineNumbers />
    );
    const { container, host } = served(element);
    const onRecoverableError = vi.fn();
    const root = await act(async () =>
      hydrateRoot(container, element, { onRecoverableError }),
    );
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(container.querySelector('[data-slot="code-editor"]')).toBe(host);
    expect(host?.children).toHaveLength(1);
    expect(host?.firstElementChild?.classList.contains("cm-editor")).toBe(true);
    act(() => root.unmount());
    container.remove();
  });
});
