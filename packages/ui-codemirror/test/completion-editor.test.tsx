import { setTimeout as delay } from "node:timers/promises";
import {
  type Completion,
  type CompletionSource,
  completionStatus,
  currentCompletions,
  hasNextSnippetField,
  startCompletion,
} from "@codemirror/autocomplete";
import type { EditorView } from "@codemirror/view";
import { createCommandRegistry, type ValueProviders } from "@orz/query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import { completionWith } from "../src/extensions/completion.ts";
import {
  applyWithSpace,
  pendingSpaceAt,
} from "../src/extensions/completion-space.ts";
import { commandCompletionSource } from "../src/extensions/slash-commands.ts";
import {
  cmGetValue,
  cmInput,
  cmPressKey,
  cmType,
  cmView,
  handleViewInput,
  queueSelectionChange,
} from "./cm.ts";

/**
 * `completionWith` on a real MarkdownEditor: tag templates, snippet fields,
 * the keys the panel owns and the ones it leaves to the browser. Key
 * ownership is asserted through `defaultPrevented`, because focus movement
 * is a browser default action that happy-dom does not perform.
 */

// Independent expected document: importing the production template would hide
// broken blank lines and field numbering from this assertion.
const BLOCK =
  "<details>\n<summary>\n\nTitle\n\n</summary>\n\nBody\n\n</details>\n";

/**
 * Long enough to cover both of upstream's delays: `activateOnTypingDelay`
 * before the panel opens, and the `interactionDelay` within which
 * `acceptCompletion` refuses so that a fast typist accepts nothing by
 * accident.
 */
const settle = () => delay(200);

/** A caller's own source: one `@alice` row, accepted with a trailing space. */
const mentionStub: CompletionSource = (context) => {
  const match = context.matchBefore(/@\w*$/);
  if (match === null) return null;
  const options: Completion[] = [
    { label: "@alice", type: "mention", apply: applyWithSpace("@alice") },
  ];
  return { from: match.from, options, validFor: /^@\w*$/ };
};

function editor(onCancel?: () => void, sources = [mentionStub]) {
  return render(
    <MarkdownEditor
      ariaLabel="Body"
      onCancel={onCancel}
      extensions={completionWith(sources)}
    />,
  );
}

async function active(root: ParentNode) {
  await waitFor(() =>
    expect(completionStatus(cmView(root).state)).toBe("active"),
  );
  await settle();
}

async function panelFor(root: ParentNode, text = "<") {
  act(() => cmType(root, text));
  await active(root);
}

function selected(root: ParentNode) {
  const { state } = cmView(root);
  const { from, to } = state.selection.main;
  return state.sliceDoc(from, to);
}

async function insertBlock(root: ParentNode, text = "<") {
  await panelFor(root, text);
  cmPressKey(root, "Tab");
}

const labels = (root: ParentNode) =>
  currentCompletions(cmView(root).state).map((item) => item.label);

describe("details completion and snippet fields", () => {
  it("inserts the exact rich-text template and traverses title, body and exit in both directions", async () => {
    const { container } = editor();
    await panelFor(container);
    expect(labels(container)).toEqual(["<details>"]);
    cmPressKey(container, "Tab");
    expect(cmGetValue(container)).toBe(BLOCK);
    expect(selected(container)).toBe("Title");
    cmPressKey(container, "Tab");
    expect(selected(container)).toBe("Body");
    cmPressKey(container, "Tab", { shiftKey: true });
    expect(selected(container)).toBe("Title");
    cmPressKey(container, "Tab");
    cmPressKey(container, "Tab");
    expect(cmView(container).state.selection.main.head).toBe(BLOCK.length);
    expect(hasNextSnippetField(cmView(container).state)).toBe(false);
    expect(cmPressKey(container, "Tab").defaultPrevented).toBe(false);
    expect(
      cmPressKey(container, "Tab", { shiftKey: true }).defaultPrevented,
    ).toBe(false);
  });

  it.each(["<details", "<DETAILS", "<details>\n<", "<details>\n\nbody\n\n<"])(
    "offers the template in HTML context %j",
    async (text) => {
      const { container } = editor();
      await panelFor(container, text);
      expect(labels(container)).toContain("<details>");
    },
  );

  it("keeps a matching caller row and selects the tag first", async () => {
    const detour: CompletionSource = (context) => {
      const match = context.matchBefore(/\w+$/);
      return match === null
        ? null
        : { from: match.from, options: [{ label: "detour/" }] };
    };
    const { container } = editor(undefined, [detour]);
    await panelFor(container, "<det");
    expect(labels(container)[0]).toBe("<details>");
    expect(labels(container)).toContain("detour/");
    cmPressKey(container, "Enter");
    expect(cmGetValue(container)).toBe(BLOCK);
  });

  it("ignores boost for unfiltered sources and preserves their relative order", async () => {
    // Deliberately oppose boost and source order. An upstream switch to boost
    // must fail here even if <details> still happens to render first.
    const sources: CompletionSource[] = [-99, 99, 0].map(
      (boost, index) => (context) => ({
        from: 0,
        to: context.pos,
        filter: false,
        options: [{ label: `candidate-${index}`, boost }],
      }),
    );
    const { container } = render(
      <MarkdownEditor extensions={completionWith(sources)} />,
    );
    await panelFor(container, "candidate");
    expect(labels(container)).toEqual([
      "candidate-0",
      "candidate-1",
      "candidate-2",
    ]);
  });

  it("fills both fields with Markdown", async () => {
    const { container } = editor();
    await insertBlock(container);
    act(() => cmInput(container, "**bold** and `code`"));
    cmPressKey(container, "Tab");
    act(() => cmInput(container, "**body**"));
    expect(cmGetValue(container)).toBe(
      BLOCK.replace("Title", "**bold** and `code`").replace("Body", "**body**"),
    );
  });

  it.each([
    ["- item\n  <", "  "],
    ["1. item\n   <", "   "],
    ["- outer\n  - inner\n    <", "    "],
  ])(
    "indents the whole template in a list continuation %j",
    async (text, indent) => {
      const { container } = editor();
      await insertBlock(container, text);
      const prefix = text.slice(0, -1 - indent.length);
      // snippet() copies the trigger line's indentation onto every later line,
      // blank ones included, which is what keeps the block inside the item.
      const indented = BLOCK.split("\n")
        .map((line) => `${indent}${line}`)
        .join("\n");
      expect(cmGetValue(container)).toBe(`${prefix}${indented}`);
    },
  );

  it("accepts a title mention before Tab moves the snippet and preserves pending-space punctuation", async () => {
    const { container } = editor();
    await insertBlock(container);
    act(() => cmInput(container, "@ali"));
    await active(container);
    cmPressKey(container, "Tab");
    expect(cmGetValue(container)).toBe(BLOCK.replace("Title", "@alice "));
    expect(pendingSpaceAt(cmView(container).state)).not.toBeNull();
    act(() => expect(cmInput(container, "，")).toBe(true));
    expect(cmGetValue(container)).toBe(BLOCK.replace("Title", "@alice，"));
    cmPressKey(container, "Tab");
    expect(selected(container)).toBe("Body");
  });

  it("still trims a pending mention space on Enter inside the template", async () => {
    const { container } = editor();
    await insertBlock(container);
    act(() => cmInput(container, "@ali"));
    await active(container);
    cmPressKey(container, "Enter");
    expect(cmGetValue(container)).toBe(BLOCK.replace("Title", "@alice "));
    cmPressKey(container, "Enter");
    expect(cmGetValue(container)).toBe(BLOCK.replace("Title", "@alice\n"));
  });

  it("spends Escape on the panel, then snippet, then the enclosing cancel action", async () => {
    const cancel = vi.fn();
    const { container } = editor(cancel);
    await insertBlock(container);
    act(() => cmInput(container, "@ali"));
    await active(container);
    cmPressKey(container, "Escape");
    expect(completionStatus(cmView(container).state)).toBeNull();
    expect(hasNextSnippetField(cmView(container).state)).toBe(true);
    expect(cancel).not.toHaveBeenCalled();
    cmPressKey(container, "Escape");
    expect(hasNextSnippetField(cmView(container).state)).toBe(false);
    expect(cancel).not.toHaveBeenCalled();
    cmPressKey(container, "Escape");
    expect(cancel).toHaveBeenCalledOnce();
  });
});

describe("ordinary Markdown outside the tag trigger", () => {
  it.each([
    "```html\n<",
    "~~~\n<",
    "- item\n  ```html\n  <",
    "    <",
    "\t<",
    "<!--\n<",
    "<!-- comment\n<",
    "a < b",
    "x<",
    "a <",
    "- <",
    "> <",
    "| <",
    "\\<",
    "\u00a0<",
    "<https://example.com",
    "<HARD",
    "<details>",
  ])("leaves %j unchanged without a tag candidate", async (text) => {
    const { container } = editor();
    act(() => cmType(container, text));
    await settle();
    expect(
      currentCompletions(cmView(container).state).some(
        (item) => item.type === "tag",
      ),
    ).toBe(false);
    expect(completionStatus(cmView(container).state)).toBeNull();
    expect(cmGetValue(container)).toBe(text);
  });

  it("does not offer a template before existing line content", async () => {
    const { container } = editor();
    act(() =>
      cmView(container).dispatch({
        changes: { from: 0, insert: "<tail" },
        selection: { anchor: 1 },
        userEvent: "input.type",
      }),
    );
    await settle();
    expect(completionStatus(cmView(container).state)).toBeNull();
    expect(cmGetValue(container)).toBe("<tail");
  });

  it("closes the tag panel when ordinary HTML or an autolink continues", async () => {
    const { container } = editor();
    await panelFor(container);
    act(() => cmInput(container, "https://example.com>"));
    await settle();
    expect(completionStatus(cmView(container).state)).toBeNull();
    expect(cmGetValue(container)).toBe("<https://example.com>");
  });

  it("leaves a literal < followed by a newline after Escape", async () => {
    const { container } = editor();
    await panelFor(container);
    cmPressKey(container, "Escape");
    cmPressKey(container, "Enter");
    expect(cmGetValue(container)).toBe("<\n");
  });

  it("does not open on paste, even when the cursor is after the first <", async () => {
    const { container } = editor();
    const text = "<details>\n<summary>x</summary>\n";
    act(() =>
      cmView(container).dispatch({
        changes: { from: 0, insert: text },
        selection: { anchor: 1 },
        userEvent: "input.paste",
      }),
    );
    await settle();
    expect(completionStatus(cmView(container).state)).toBeNull();
    expect(cmGetValue(container)).toBe(text);
  });

  it("does not intercept the composing DOM input path or accept a snippet during composition", async () => {
    const { container } = editor();
    const view = cmView(container);
    fireEvent.compositionStart(view.contentDOM);
    expect(view.composing).toBe(false);
    const dispatch = vi.spyOn(view, "dispatch");
    expect(handleViewInput(view, "<")).toBe(false);
    expect(view.composing).toBe(true); // helper increment matches applyDOMChangeInner
    expect(dispatch).not.toHaveBeenCalled();
    dispatch.mockRestore();
    // This is the default DOM input transaction after handlers decline it.
    act(() =>
      view.dispatch({
        changes: { from: 0, insert: "<" },
        selection: { anchor: 1 },
        userEvent: "input.type.compose",
      }),
    );
    cmPressKey(container, "Enter");
    expect(cmGetValue(container)).toBe("<");
    fireEvent.compositionEnd(view.contentDOM);
    // After composition the ordinary source is usable; no custom IME state
    // machine or proactive snippet insertion lives in the input handler.
    act(() => startCompletion(view));
    await active(container);
    expect(labels(container)).toContain("<details>");
  });
});

describe("the completion panel's keys", () => {
  it("accepts a caller row on Tab", async () => {
    const view = editor();
    await panelFor(view.container, "hi @");
    const event = cmPressKey(view.container, "Tab");
    expect(cmGetValue(view.container)).toBe("hi @alice ");
    expect(event.defaultPrevented).toBe(true);
  });

  it("keeps the pending space through completion's effect transactions", async () => {
    const view = editor();
    await panelFor(view.container, "hi @");
    cmPressKey(view.container, "Tab");
    await waitFor(() =>
      expect(completionStatus(cmView(view.container).state)).toBeNull(),
    );
    await settle();
    startCompletion(cmView(view.container));

    const handled = cmInput(view.container, "，");
    expect(cmGetValue(view.container)).toBe("hi @alice，");
    expect(handled).toBe(true);
  });

  it("leaves Tab to the browser with no panel open", async () => {
    const view = editor();
    cmType(view.container, "plain prose");
    // Waiting out the delays first, so this is a source that ran and found
    // nothing rather than one that had not started yet.
    await settle();
    expect(completionStatus(cmView(view.container).state)).toBeNull();
    const event = cmPressKey(view.container, "Tab");
    expect(cmGetValue(view.container)).toBe("plain prose");
    expect(event.defaultPrevented).toBe(false);
  });

  it("leaves Shift-Tab alone, so focus still walks backwards", async () => {
    const view = editor();
    await panelFor(view.container, "hi @");
    const event = cmPressKey(view.container, "Tab", { shiftKey: true });
    expect(cmGetValue(view.container)).toBe("hi @");
    expect(event.defaultPrevented).toBe(false);
  });

  describe("with the list out of sight (UI-750)", () => {
    /** Where the picked row stands: `Outside` is where CodeMirror puts a list it has no room for. */
    function pickedAt(top: number) {
      const real = Element.prototype.getBoundingClientRect;
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
        function (this: Element) {
          return this.matches(".cm-tooltip-autocomplete [aria-selected]")
            ? new DOMRect(0, top, 200, 30)
            : real.call(this);
        },
      );
    }
    const OUTSIDE = -10_000;
    afterEach(() => {
      vi.restoreAllMocks();
    });

    async function open(top: number) {
      const { container } = editor();
      cmType(container, "@");
      await settle();
      expect(completionStatus(cmView(container).state)).toBe("active");
      pickedAt(top);
      return container;
    }

    it("breaks the line on Enter, and closes the list", async () => {
      const container = await open(OUTSIDE);
      cmPressKey(container, "Enter");
      expect(cmGetValue(container)).toBe("@\n");
      expect(completionStatus(cmView(container).state)).toBeNull();
    });

    it.each(["Tab", "ArrowUp", "ArrowDown", "PageDown"])(
      "leaves %s to the editor",
      async (key) => {
        const container = await open(OUTSIDE);
        cmPressKey(container, key);
        expect(cmGetValue(container)).toBe("@");
        expect(completionStatus(cmView(container).state)).toBeNull();
      },
    );

    it("writes the row where at least half of it shows", async () => {
      vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(
        window.innerHeight,
      );
      const foot = window.innerHeight;
      const cut = await open(foot - 14);
      cmPressKey(cut, "Enter");
      expect(cmGetValue(cut)).toBe("@\n");
      cleanup();
      vi.restoreAllMocks();
      vi.spyOn(document.documentElement, "clientHeight", "get").mockReturnValue(
        window.innerHeight,
      );
      const shown = await open(foot - 16);
      cmPressKey(shown, "Enter");
      expect(cmGetValue(shown)).toBe("@alice ");
    });
  });

  it("lets the open panel consume Enter without inserting a newline", async () => {
    const view = editor();
    await panelFor(view.container, "hi @");
    const event = cmPressKey(view.container, "Enter");
    expect(event.defaultPrevented).toBe(true);
    expect(cmGetValue(view.container)).toBe("hi @alice ");
    cmPressKey(view.container, "Enter");
    expect(cmGetValue(view.container)).toBe("hi @alice\n");
  });
});

const commandRegistry = createCommandRegistry([
  {
    name: "hide-all",
    detail: "hide every comment before this one",
    args: [
      {
        name: "force",
        value: { kind: "enum", values: ["force"] },
        optional: true,
      },
    ],
    summarize: () => "hide every comment",
    compile: ([force]) => ({ force: force === "force" }),
  },
]);

const commandExtensions = completionWith([
  commandCompletionSource(() => commandRegistry),
]);

describe("the slash panel's keys", () => {
  it("ends the command on Enter rather than reaching force", async () => {
    const view = render(
      <MarkdownEditor ariaLabel="Body" extensions={commandExtensions} />,
    );
    await panelFor(view.container, "/hide-all ");
    cmPressKey(view.container, "Enter");
    expect(cmGetValue(view.container)).toBe("/hide-all \n");
  });

  it("reaches force one row down, so nothing was dropped", async () => {
    const view = render(
      <MarkdownEditor ariaLabel="Body" extensions={commandExtensions} />,
    );
    await panelFor(view.container, "/hide-all ");
    cmPressKey(view.container, "ArrowDown");
    cmPressKey(view.container, "Enter");
    expect(cmGetValue(view.container)).toBe("/hide-all force");
  });
});

const moveRegistry = createCommandRegistry([
  {
    name: "move",
    detail: "change status",
    args: [
      { name: "status", value: { kind: "named", source: "status" } },
      {
        name: "assignee",
        value: { kind: "named", source: "member", special: ["@me"] },
        optional: true,
      },
    ],
    summarize: () => "move",
    compile: () => "move",
  },
]);

/** A member search that answers only when the test says so. */
function controlledSearch() {
  const requests: {
    prefix: string;
    signal: AbortSignal;
    answer: (logins: string[]) => void;
  }[] = [];
  const providers: ValueProviders = {
    status: { options: [{ value: "Todo" }, { value: "In Progress" }] },
    member: {
      search: (prefix, signal) =>
        new Promise((resolve) => {
          requests.push({
            prefix,
            signal,
            answer: (logins) => resolve(logins.map((value) => ({ value }))),
          });
        }),
    },
  };
  return { requests, providers };
}

function moveEditor(providers: ValueProviders) {
  return render(
    <MarkdownEditor
      ariaLabel="Body"
      extensions={completionWith([
        commandCompletionSource(
          () => moveRegistry,
          () => providers,
        ),
      ])}
    />,
  );
}

describe("the slash panel's arguments", () => {
  it("keeps the values in the provider's order, not alphabetical", async () => {
    const view = moveEditor({
      status: {
        options: [
          { value: "Todo" },
          { value: "In Progress" },
          { value: "Done" },
        ],
      },
    });
    await panelFor(view.container, "/move ");
    expect(labels(view.container)).toEqual(["Todo", "In Progress", "Done"]);
  });

  it("moves on to the next argument after accepting one", async () => {
    const { requests, providers } = controlledSearch();
    const view = moveEditor(providers);
    await panelFor(view.container, "/move In");
    cmPressKey(view.container, "Enter");
    expect(cmGetValue(view.container)).toBe("/move 'In Progress' ");
    // The panel reopens on its own for the assignee, which is a search.
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.prefix).toBe("");
  });

  it("shows a search provider's rows once it answers", async () => {
    const { requests, providers } = controlledSearch();
    const view = moveEditor(providers);
    act(() => cmType(view.container, "/move Todo al"));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.prefix).toBe("al");
    act(() => requests[0]?.answer(["alice", "alicia"]));
    await active(view.container);
    expect(labels(view.container)).toEqual(["alice", "alicia"]);
    cmPressKey(view.container, "Enter");
    expect(cmGetValue(view.container)).toBe("/move Todo alice");
  });

  it("aborts a pending search when the next key arrives", async () => {
    const { requests, providers } = controlledSearch();
    const view = moveEditor(providers);
    act(() => cmType(view.container, "/move Todo a"));
    await waitFor(() => expect(requests).toHaveLength(1));
    act(() => cmInput(view.container, "l"));
    expect(requests[0]?.signal.aborted).toBe(true);
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]?.prefix).toBe("al");
    expect(requests[1]?.signal.aborted).toBe(false);
  });
});

const LINE_LABELS = ["bug", "good first issue", "urgent", "closed", "x"];

/** Close, and a label a word after the slash finds by its value. */
function lineEditor(labels: readonly string[] = LINE_LABELS) {
  const registry = createCommandRegistry([
    {
      name: "close",
      detail: "→ Done",
      args: [],
      summarize: () => "close",
      compile: () => ({ type: "close" }),
    },
    {
      name: "label",
      detail: "add a label",
      args: [
        {
          name: "label",
          value: { kind: "named", source: "label" },
          rest: true,
        },
      ],
      foundByValue: true,
      summarize: () => "label",
      compile: ([name]) => ({ type: "label", name: String(name) }),
    },
  ]);
  const providers: ValueProviders = {
    label: { options: labels.map((value) => ({ value })) },
  };
  return render(
    <MarkdownEditor
      ariaLabel="Body"
      extensions={completionWith([
        commandCompletionSource(
          () => registry,
          () => providers,
        ),
      ])}
    />,
  );
}

describe("the slash panel's whole lines", () => {
  it("writes the line a value finds, and its newline, on Enter", async () => {
    const view = lineEditor();
    await panelFor(view.container, "/bug");
    expect(labels(view.container)[0]).toBe("/label bug");
    cmPressKey(view.container, "Enter");
    const doc = cmGetValue(view.container);
    expect(doc).toBe("/label bug\n");
    expect(cmView(view.container).state.selection.main.head).toBe(doc.length);
    await waitFor(() =>
      expect(completionStatus(cmView(view.container).state)).toBeNull(),
    );
  });

  it("ranks the names first, as CodeMirror matches them", async () => {
    const view = lineEditor();
    await panelFor(view.container, "/clo");
    expect(labels(view.container)).toEqual(["/close", "/label closed"]);
  });

  it("keeps a line whose value is the one character typed", async () => {
    // CodeMirror takes a two-character pattern only at word starts, which a
    // value after the command's space is.
    const view = lineEditor();
    await panelFor(view.container, "/x");
    expect(labels(view.container)).toContain("/label x");
  });

  it("marks only what the word matched in the value", async () => {
    const view = lineEditor();
    await panelFor(view.container, "/fir");
    expect(labels(view.container)).toContain("/label good first issue");
    const matched = [
      ...view.container.querySelectorAll(".cm-completionMatchedText"),
    ].map((span) => span.textContent);
    expect(matched).toEqual(["fir"]);
  });

  it("opens on a word an input method commits", async () => {
    const view = lineEditor([...LINE_LABELS, "紧急修复"]);
    await panelFor(view.container, "/");
    const editor = cmView(view.container);
    act(() =>
      editor.dispatch({
        changes: { from: 1, insert: "紧急" },
        selection: { anchor: 3 },
        userEvent: "input.type.compose",
      }),
    );
    await waitFor(() =>
      expect(labels(view.container)).toContain("/label 紧急修复"),
    );
  });

  it("replaces the whole word the cursor is in", async () => {
    const view = lineEditor();
    const editor = cmView(view.container);
    act(() =>
      editor.dispatch({
        changes: { from: 0, insert: "/urent" },
        selection: { anchor: 3 },
      }),
    );
    act(() => cmInput(view.container, "g"));
    await active(view.container);
    expect(labels(view.container)).toContain("/label urgent");
    cmPressKey(view.container, "Enter");
    expect(cmGetValue(view.container)).toBe("/label urgent\n");
  });

  it("loses a line matched past its 200th character, as CodeMirror's filter reads no further", async () => {
    const long = `${"long-".repeat(45)}tail`;
    const view = lineEditor([long, "tailwind"]);
    await panelFor(view.container, "/tail");
    // The value the word begins is offered, so the panel is open.
    expect(labels(view.container)).toEqual(["/label tailwind"]);
  });
});

/**
 * CodeMirror closes a list that is up as the focus goes, and none that is
 * still on its way (UI-741).
 */
describe("a reader who leaves while a completion is on its way", () => {
  let undoQueue = () => {};
  beforeEach(() => {
    undoQueue = queueSelectionChange();
  });
  afterEach(() => undoQueue());

  /** A source that answers when it is told to, and counts the asking. */
  function slowEditor() {
    let answer = () => {};
    const source = vi.fn<CompletionSource>(async (context) => {
      const match = context.matchBefore(/#\w*$/);
      if (match === null) return null;
      await new Promise<void>((done) => {
        answer = done;
      });
      return {
        from: match.from,
        options: [{ label: "#3" }],
        validFor: /^#\w*$/,
      };
    });
    const { container } = editor(undefined, [source]);
    const view = cmView(container);
    act(() => view.contentDOM.focus());
    return { container, view, source, answer: () => act(async () => answer()) };
  }
  const leave = (view: EditorView) => act(() => view.contentDOM.blur());
  const list = (view: EditorView) =>
    view.dom.querySelector(".cm-tooltip-autocomplete");

  /** Back in the editor, Enter breaks the line and takes no row. */
  function expectPlainEnter(container: ParentNode, text: string) {
    act(() => cmView(container).contentDOM.focus());
    cmPressKey(container, "Enter");
    expect(cmGetValue(container)).toBe(`${text}\n`);
  }

  it("brings no list up once the answer comes", async () => {
    const { container, view, source, answer } = slowEditor();
    act(() => cmType(container, "你好#"));
    await waitFor(() => expect(source).toHaveBeenCalled());
    leave(view);
    await delay(30);
    await answer();
    await settle();
    expect(list(view)).toBeNull();
    expectPlainEnter(container, "你好#");
  });

  it("does not ask a source it had yet to ask", async () => {
    const { container, view, source } = slowEditor();
    act(() => cmType(container, "你好#"));
    leave(view);
    await settle();
    expect(source).not.toHaveBeenCalled();
    expect(completionStatus(view.state)).toBeNull();
    expectPlainEnter(container, "你好#");
  });

  it("nor for what a composition leaves in the text as it ends after the focus", async () => {
    const { container, view, source } = slowEditor();
    act(() => cmType(container, "你好"));
    await settle();
    source.mockClear();
    leave(view);
    act(() => cmType(container, "你好#"));
    await settle();
    expect(source).not.toHaveBeenCalled();
    expect(completionStatus(view.state)).toBeNull();
  });

  it("calls it off however often the app writes to the editor meanwhile", async () => {
    const { container, view, source, answer } = slowEditor();
    act(() => cmType(container, "你好#"));
    await waitFor(() => expect(source).toHaveBeenCalled());
    leave(view);
    for (let i = 0; i < 12; i++) {
      view.dispatch({});
      await delay(4);
    }
    expect(completionStatus(view.state)).toBeNull();
    await answer();
  });

  it("offers again to one who is back and types on", async () => {
    const { container, view, source, answer } = slowEditor();
    act(() => cmType(container, "你好#"));
    await waitFor(() => expect(source).toHaveBeenCalled());
    leave(view);
    await delay(30);
    act(() => view.contentDOM.focus());
    act(() => cmType(container, "你好#3"));
    // The first answer belongs to a question called off; it is asked anew.
    await answer();
    await waitFor(() => expect(source).toHaveBeenCalledTimes(2));
    await answer();
    await active(container);
    expect(list(view)).not.toBeNull();
  });

  it("goes on for a focus that only passes through elsewhere", async () => {
    const { container, view, source, answer } = slowEditor();
    act(() => cmType(container, "你好#"));
    await waitFor(() => expect(source).toHaveBeenCalled());
    act(() => {
      view.contentDOM.blur();
      view.contentDOM.focus();
    });
    await delay(30);
    await answer();
    await active(container);
    expect(list(view)).not.toBeNull();
  });
});
