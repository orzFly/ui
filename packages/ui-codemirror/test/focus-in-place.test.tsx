import { EditorView } from "@codemirror/view";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iphone } from "../../ui/test/iphone.ts";
import { safariFocus } from "../../ui/test/safari-focus.ts";
import {
  CodeEditor,
  type CodeEditorHandle,
  type CodeEditorProps,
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
    const phone = iphone();
    // happy-dom tells of a selection in the middle of CodeMirror's own change to it, a browser after.
    document.addEventListener("selectionchange", unheard, { capture: true });
    return Object.assign(safariFocus(version), { phone });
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

  // In the page itself Safari was to scroll to it as the keyboard came, and to an editor it did not always.
  // It is told to leave the page there too, and the page is scrolled from here (UI-767).
  describe("in the page itself", () => {
    const UP = { innerHeight: 448, height: 376 };
    /** The editor from `top`, `height` tall; the caret's line, where it is said, 24 tall. */
    function stand(top: number, height: number, line?: number) {
      const box = document.querySelector(".cm-editor") as HTMLElement;
      box.getBoundingClientRect = () => new DOMRect(0, top, 390, height);
      if (line !== undefined)
        vi.spyOn(EditorView.prototype, "coordsAtPos").mockReturnValue({
          ...{ left: 0, right: 0 },
          ...{ top: line, bottom: line + 24 },
        });
    }
    function open(props: Partial<CodeEditorProps> = {}) {
      const safari = setUp();
      const scrolled = vi
        .spyOn(window, "scrollBy")
        .mockImplementation(() => {});
      let view: EditorView | null = null;
      const { unmount } = render(
        bar(
          <CodeEditor
            ariaLabel="Body"
            onView={(now) => {
              view = now;
            }}
            {...props}
          />,
          false,
        ),
      );
      const by = () =>
        scrolled.mock.calls.map(([to]) => (to as ScrollToOptions).top);
      const { phone } = safari;
      return {
        ...{ safari, phone, scrolled, by, unmount },
        view: view as unknown as EditorView,
        focus: () => act(async () => (view as EditorView | null)?.focus()),
        keyboard: () => phone(UP, "resize"),
      };
    }

    afterEach(() => {
      document.documentElement.removeAttribute("style");
    });

    it("has Safari leave the page, and scrolls to it once the keyboard is there, the whole of it midway", async () => {
      const { safari, focus, keyboard, scrolled } = open();
      stand(610, 320);
      await focus();
      expect(document.activeElement).toBe(typed());
      expect(safari.scrolls()).toBe(false);
      expect(scrolled).not.toHaveBeenCalled();
      keyboard();
      expect(scrolled.mock.calls).toEqual([
        [{ top: 610 - (376 - 320) / 2, behavior: "smooth" }],
      ]);
      // Once: the reader's own from here on.
      keyboard();
      expect(scrolled).toHaveBeenCalledTimes(1);
    });

    it("does as much as it opens with `autoFocus`", async () => {
      const { safari, keyboard, by } = open({ autoFocus: true });
      await act(async () => {});
      stand(610, 320);
      expect(safari.scrolls()).toBe(false);
      keyboard();
      expect(by()).toEqual([582]);
    });

    it("keeps it clear of the page's own bars", async () => {
      const { focus, keyboard, by } = open();
      const { style } = document.documentElement;
      style.scrollPaddingTop = "76px";
      style.scrollPaddingBottom = "20px";
      stand(610, 200);
      await focus();
      keyboard();
      // Midway between 76 and 356.
      expect(by()).toEqual([610 - 76 - (280 - 200) / 2]);
    });

    it.each([
      ["from its start, where that has the caret in sight", 500, 540, 500],
      // From its start the line would stand at 1500. Midway it is at 176.
      ["to the caret", 500, 2000, 2000 + 12 - 188],
      ["back to the caret, past which the page has gone", -900, -300, -476],
    ])(
      "goes to a taller one %s",
      async (_, top: number, line: number, way: number) => {
        const { focus, keyboard, by } = open();
        stand(top, 3000, line);
        await focus();
        keyboard();
        expect(by()).toEqual([way]);
      },
    );

    it.each([
      ["the whole of it in sight", 40, 320, undefined],
      ["a taller one's caret in sight", -500, 3000, 200],
    ])("leaves the page alone with %s", async (_, top, height, line) => {
      const { focus, keyboard, scrolled } = open();
      stand(top, height, line);
      await focus();
      keyboard();
      expect(scrolled).not.toHaveBeenCalled();
    });

    it.each<[string, (now: ReturnType<typeof open>) => void]>([
      ["the page has been scrolled", () => vi.stubGlobal("scrollY", 40)],
      ["a finger has come to it", () => fireEvent.touchStart(typed())],
      ["the focus has gone on", () => typed().blur()],
      ["the editor has gone", ({ unmount }) => unmount()],
    ])("and once %s before the keyboard came", async (_, meanwhile) => {
      const opened = open();
      stand(610, 320);
      await opened.focus();
      await act(async () => meanwhile(opened));
      opened.keyboard();
      expect(opened.scrolled).not.toHaveBeenCalled();
    });

    it("scrolls at once with the keyboard up already, for the field before it", async () => {
      const { safari, focus, keyboard, by } = open();
      stand(610, 320);
      const before = document.createElement("input");
      document.body.append(before);
      before.focus();
      safari.showKeyboard();
      keyboard();
      await focus();
      expect(by()).toEqual([582]);
      before.remove();
    });

    it("does it in one step for a reader who asked for less motion", async () => {
      const { focus, keyboard, scrolled } = open();
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query.includes("reduced-motion"),
      }));
      stand(610, 320);
      await focus();
      keyboard();
      expect(scrolled.mock.calls[0]).toEqual([
        { top: 582, behavior: "instant" },
      ]);
    });

    it("keeps the selection it had, and the page where CodeMirror found it", async () => {
      const { view, focus } = open({ initialValue: "one\ntwo" });
      view.dispatch({ selection: { anchor: 7, head: 5 } });
      await focus();
      const { anchor, head } = view.state.selection.main;
      expect([anchor, head]).toEqual([7, 5]);
      expect(String(document.getSelection())).toBe("wo");
    });

    it("leaves a PlainMarkdownEditor, a text field, to Safari, which never misses one", async () => {
      const safari = setUp();
      const scrolled = vi.spyOn(window, "scrollBy");
      await act(async () => {
        render(bar(<PlainMarkdownEditor autoFocus ariaLabel="Body" />, false));
      });
      expect(safari.scrolls()).toBe(true);
      safari.phone(UP, "resize");
      expect(scrolled).not.toHaveBeenCalled();
    });
  });

  it("leaves the page behind a dialog where it is, for an editor in that", async () => {
    const safari = setUp();
    const scrolled = vi.spyOn(window, "scrollBy");
    const handle = createRef<CodeEditorHandle>();
    render(
      <div style={{ position: "fixed", top: 200 }}>
        <CodeEditor ref={handle} ariaLabel="Comment" />
      </div>,
    );
    // Low in the window, or it is taken for one no keyboard reaches.
    for (const el of [document.querySelector(".cm-editor"), typed()])
      (el as HTMLElement).getBoundingClientRect = () =>
        new DOMRect(0, 500, 390, 120);
    await act(async () => handle.current?.focus());
    expect(document.activeElement).toBe(typed());
    safari.phone({ innerHeight: 448, height: 376 }, "resize");
    expect(scrolled).not.toHaveBeenCalled();
  });

  it("scrolls nothing for one in a bar that rides the keyboard", async () => {
    const safari = setUp();
    const scrolled = vi.spyOn(window, "scrollBy");
    await act(async () => {
      render(bar(<CodeEditor autoFocus ariaLabel="Comment" />));
    });
    safari.phone({ innerHeight: 448, height: 376 }, "resize");
    expect(scrolled).not.toHaveBeenCalled();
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
