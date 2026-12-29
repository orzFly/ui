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
  const setUp = () => {
    iphone();
    // happy-dom tells of a selection in the middle of CodeMirror's own change to it, a browser after.
    document.addEventListener("selectionchange", unheard, { capture: true });
    return safariFocus(version);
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
});
