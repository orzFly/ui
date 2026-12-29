import type { EditorView } from "@codemirror/view";
import { act, cleanup, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iphone } from "../../ui/test/iphone.ts";
import { safariFocus } from "../../ui/test/safari-focus.ts";
import {
  CodeEditor,
  type CodeEditorHandle,
} from "../src/components/code-editor.tsx";
import { PlainMarkdownEditor } from "../src/components/plain-markdown-editor.tsx";

// An editor in a bar that rides an iPhone's keyboard, where Safari would scroll the page behind for it
// (UI-762). CodeMirror gives the focus without `preventScroll` in Safari from 26 on, and puts the scroll
// back at once, long before the keyboard has come: what counts comes from `useFocusInPlace`.

// CodeMirror asks what browser it is in once, as it loads.
vi.hoisted(() => {
  const is = (name: string, value: string) =>
    Object.defineProperty(navigator, name, { value, configurable: true });
  is("vendor", "Apple Computer, Inc.");
  is(
    "userAgent",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Mobile/15E148 Safari/604.1",
  );
});

afterEach(() => {
  cleanup();
  document.removeEventListener("selectionchange", unheard, { capture: true });
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const EDITORS = [
  ["CodeEditor", CodeEditor],
  ["PlainMarkdownEditor", PlainMarkdownEditor],
] as const;

const unheard = (event: Event) => event.stopImmediatePropagation();
const typed = () =>
  document.querySelector<HTMLElement>(".cm-content, textarea") as HTMLElement;

describe.each([26, 27] as const)("on an iPhone with Safari %i", (version) => {
  const setUp = (reveal = 0) => {
    iphone();
    // happy-dom tells of a selection in the middle of CodeMirror's own change to it, a browser after.
    document.addEventListener("selectionchange", unheard, { capture: true });
    return safariFocus(version, { reveal });
  };
  const bar = (editor: React.ReactNode, marked = true) => (
    <div
      data-vv-follow={marked ? "" : undefined}
      style={{ position: marked ? "fixed" : "static", bottom: 0 }}
    >
      {editor}
    </div>
  );

  describe.each(EDITORS)("the page behind a %s", (_, Editor) => {
    it("stays where it is as it opens with `autoFocus`", async () => {
      const safari = setUp();
      await act(async () => {
        render(bar(<Editor autoFocus ariaLabel="Comment" />));
      });
      expect(document.activeElement).toBe(typed());
      expect(safari.scrolls()).toBe(false);
    });

    it("stays as its handle gives it the focus", async () => {
      const safari = setUp();
      const handle = createRef<CodeEditorHandle>();
      render(bar(<Editor ref={handle} ariaLabel="Comment" />));
      await act(async () => handle.current?.focus());
      expect(document.activeElement).toBe(typed());
      expect(safari.scrolls()).toBe(false);
    });

    it("stays as a finger comes to it", () => {
      const safari = setUp();
      render(bar(<Editor initialValue="one" ariaLabel="Comment" />));
      safari.tap(typed().querySelector(".cm-line") ?? typed());
      expect(document.activeElement).toBe(typed());
      expect(safari.scrolls()).toBe(false);
    });

    it("is scrolled to it where it stands in the page itself", async () => {
      const safari = setUp();
      await act(async () => {
        render(bar(<Editor autoFocus ariaLabel="Comment" />, false));
      });
      expect(safari.scrolls()).toBe(true);
    });
  });

  it("stays as an app or an extension focuses the view by itself", async () => {
    const safari = setUp();
    let view: EditorView | null = null;
    render(
      bar(
        <CodeEditor
          ariaLabel="Comment"
          onView={(now) => {
            view = now;
          }}
        />,
      ),
    );
    await act(async () => (view as EditorView | null)?.focus());
    expect(document.activeElement).toBe(typed());
    expect(safari.scrolls()).toBe(false);
  });

  // In the page itself, near the foot of the window, where the caret is behind its edge: the engine scrolls
  // to it by itself, and CodeMirror would put that back, the end of the scroll that brings the editor over
  // the keys (UI-767).
  describe("near the foot of the page", () => {
    const setUpAtFoot = () => setUp(40);

    it.each(EDITORS)("a %s is scrolled to as it opens", async (_, Editor) => {
      const safari = setUpAtFoot();
      await act(async () => {
        render(bar(<Editor autoFocus ariaLabel="Body" />, false));
      });
      expect(document.activeElement).toBe(typed());
      expect(safari.scrolls()).toBe(true);
    });

    it.each(EDITORS)(
      "a %s is scrolled to as its handle gives it the focus",
      async (_, Editor) => {
        const safari = setUpAtFoot();
        const handle = createRef<CodeEditorHandle>();
        render(bar(<Editor ref={handle} ariaLabel="Body" />, false));
        await act(async () => handle.current?.focus());
        expect(document.activeElement).toBe(typed());
        expect(safari.scrolls()).toBe(true);
      },
    );

    it("an editor is, whoever focuses its view, and its caret is where it was", async () => {
      const safari = setUpAtFoot();
      let view: EditorView | null = null;
      render(
        bar(
          <CodeEditor
            initialValue={"one\ntwo"}
            ariaLabel="Body"
            onView={(now) => {
              view = now;
            }}
          />,
          false,
        ),
      );
      const now = view as EditorView | null;
      now?.dispatch({ selection: { anchor: 7, head: 5 } });
      await act(async () => now?.focus());
      expect(safari.scrolls()).toBe(true);
      expect(document.documentElement.scrollTop).toBe(0);
      const { anchor, head } = now?.state.selection.main ?? {};
      expect([anchor, head]).toEqual([7, 5]);
      expect(String(document.getSelection())).toBe("wo");
    });

    it("one in a bar that rides the keyboard still leaves the page where it is", async () => {
      const safari = setUpAtFoot();
      await act(async () => {
        render(bar(<CodeEditor autoFocus ariaLabel="Comment" />));
      });
      expect(safari.scrolls()).toBe(false);
    });
  });
});

describe("in any other browser", () => {
  it("an editor takes the focus as CodeMirror gives it", async () => {
    let view: EditorView | null = null;
    render(
      <CodeEditor
        ariaLabel="Body"
        onView={(now) => {
          view = now;
        }}
      />,
    );
    const set = vi.spyOn(Selection.prototype, "collapse");
    let before = Number.NaN;
    typed().addEventListener("focus", () => {
      before = set.mock.calls.length;
    });
    await act(async () => (view as EditorView | null)?.focus());
    expect(before).toBe(0);
  });
});
