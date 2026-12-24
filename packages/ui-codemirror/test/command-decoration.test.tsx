import {
  type CommandRegistry,
  createCommandRegistry,
  type ValueProviders,
} from "@orz/query";
import { readPart } from "@orz/ui/names";
import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
import { MarkdownEditor } from "../src/components/markdown-editor.tsx";
import {
  commandDecoration,
  revealBrokenCommands,
} from "../src/extensions/slash-commands.ts";
import { cmView } from "./cm.ts";

const registry = createCommandRegistry([
  {
    name: "close",
    detail: "→ Done",
    args: [],
    summarize: () => "close",
    compile: () => "close",
  },
  {
    name: "label",
    detail: "add a label",
    args: [
      { name: "label", value: { kind: "named", source: "label" }, rest: true },
    ],
    summarize: ([name]) => `label ${name}`,
    compile: ([name]) => (name === "bug" ? "label bug" : null),
  },
  {
    name: "assign",
    detail: "assign people",
    args: [
      {
        name: "login",
        value: { kind: "named", source: "member", special: ["@me"] },
        multiple: true,
      },
    ],
    summarize: () => "assign",
    compile: () => "assign",
  },
  {
    name: "reopen",
    detail: "reopen",
    args: [],
    summarize: () => "reopen",
    compile: () => null,
    invalidReason: () => "already open",
  },
  {
    name: "swap",
    detail: "swap two",
    args: [
      { name: "a", value: { kind: "free" } },
      { name: "b", value: { kind: "free" } },
    ],
    summarize: () => "swap",
    compile: () => null,
  },
]);

const PROVIDERS: ValueProviders = {
  label: { options: [{ value: "bug" }] },
  member: { options: [{ value: "alice" }, { value: "bot-one" }] },
};

const DOC = "/close\n/label nope\n```\n/close\n```\nprose";

/** The class list of each document line, in order. */
function lineClasses(root: ParentNode): string[] {
  const view = cmView(root);
  return Array.from({ length: view.state.doc.lines }, (_, i) => {
    const { from } = view.state.doc.line(i + 1);
    const { node } = view.domAtPos(from);
    const element = node instanceof Element ? node : node.parentElement;
    return element?.closest(".cm-line")?.className ?? "";
  });
}

/** Each document line's own `spellcheck` attribute, null where it has none. */
function lineSpellcheck(root: ParentNode): (string | null)[] {
  const view = cmView(root);
  return Array.from({ length: view.state.doc.lines }, (_, i) => {
    const { from } = view.state.doc.line(i + 1);
    const { node } = view.domAtPos(from);
    const element = node instanceof Element ? node : node.parentElement;
    return element?.closest(".cm-line")?.getAttribute("spellcheck") ?? null;
  });
}

/** Each marked token's text and its classes of the editor's own, in document order. */
function tokens(root: ParentNode): [string, string][] {
  return Array.from(
    root.querySelectorAll(".cm-command-name, .cm-command-arg"),
    (element) => [
      element.textContent ?? "",
      [...element.classList].filter((each) => each.startsWith("cm-")).join(" "),
    ],
  );
}

describe("commandDecoration", () => {
  it("marks recognized lines, flags broken ones and skips fenced ones", () => {
    const view = render(
      <MarkdownEditor
        initialValue={DOC}
        extensions={commandDecoration(() => registry)}
      />,
    );
    const classes = lineClasses(view.container);
    expect(classes[0]).toContain("cm-command-line");
    expect(classes[0]).not.toContain("cm-command-line-broken");
    expect(classes[1]).toContain("cm-command-line");
    expect(classes[1]).toContain("cm-command-line-broken");
    for (const fenced of classes.slice(2)) {
      expect(fenced).not.toContain("cm-command-line");
    }
  });

  it("keeps the browser's spell checker off every command line, broken or not", () => {
    const view = render(
      <MarkdownEditor
        initialValue={`${DOC}\n/assign alice`}
        extensions={commandDecoration(
          () => registry,
          () => PROVIDERS,
        )}
      />,
    );
    const spellcheck = lineSpellcheck(view.container);
    expect(spellcheck[0]).toBe("false");
    expect(spellcheck[1]).toBe("false");
    expect(spellcheck.at(-1)).toBe("false");
    // Prose, and a command inside a fence, are checked as the editor checks text.
    for (const checked of spellcheck.slice(2, -1)) {
      expect(checked).toBeNull();
    }
    expect(cmView(view.container).contentDOM.getAttribute("spellcheck")).toBe(
      "true",
    );
  });

  it("redraws once the registry arrives, with no document change", () => {
    let current: CommandRegistry<string> | null = null;
    const view = render(
      <MarkdownEditor
        initialValue={DOC}
        extensions={commandDecoration(() => current)}
      />,
    );
    expect(lineClasses(view.container)[0]).not.toContain("cm-command-line");

    current = registry;
    cmView(view.container).dispatch({});
    expect(lineClasses(view.container)[0]).toContain("cm-command-line");
    expect(lineClasses(view.container)[1]).toContain("cm-command-line-broken");
  });

  it("marks the command name and each argument by its verdict", () => {
    const view = render(
      <MarkdownEditor
        initialValue={"/label bug\n/assign {alice,@me}\n/assign {alice,nobody}"}
        extensions={commandDecoration(
          () => registry,
          () => PROVIDERS,
        )}
      />,
    );
    expect(tokens(view.container)).toEqual([
      ["/label", "cm-command-name"],
      ["bug", "cm-command-arg"],
      ["/assign", "cm-command-name"],
      ["{alice,@me}", "cm-command-arg cm-command-arg-special"],
      ["/assign", "cm-command-name"],
      ["{alice,nobody}", "cm-command-arg cm-command-arg-invalid"],
    ]);
  });

  it("colours its marks as @orz/ui's highlightQuery colours a query", () => {
    const view = render(
      <MarkdownEditor
        initialValue={"/label bug\n/assign @me\n/assign nobody\n/reopen"}
        extensions={commandDecoration(
          () => registry,
          () => PROVIDERS,
        )}
      />,
    );
    const drawn = Array.from(
      view.container.querySelectorAll(
        ".cm-command-name, .cm-command-arg, .cm-command-broken",
      ),
      (mark) => [
        mark.textContent,
        readPart(mark, "query-highlight-key") !== null,
        mark.getAttribute("data-verdict"),
        partCascaded(mark, "color"),
      ],
    );
    expect(drawn).toEqual([
      ["/label", true, null, "var(--orz-primary-ink)"],
      ["bug", false, "valid", "var(--orz-foreground)"],
      ["/assign", true, null, "var(--orz-primary-ink)"],
      ["@me", false, "special", "var(--orz-foreground)"],
      ["/assign", true, null, "var(--orz-primary-ink)"],
      ["nobody", false, "invalid", "var(--orz-warning-ink)"],
      ["/reopen", false, "invalid", "var(--orz-warning-ink)"],
      ["/reopen", true, null, "var(--orz-primary-ink)"],
    ]);
  });

  it("draws no fill and no wave across a line, broken or not, and the name in semibold", () => {
    const view = render(
      <MarkdownEditor
        initialValue={"/close\n/label nope"}
        extensions={commandDecoration(
          () => registry,
          () => PROVIDERS,
        )}
      />,
    );
    const lines = view.container.querySelectorAll<HTMLElement>(".cm-line");
    expect(lines[1]?.className).toContain("cm-command-line-broken");
    for (const line of lines) {
      expect(getComputedStyle(line).textDecoration).not.toContain("wavy");
    }
    // happy-dom computes no colour-mix fill, so the rules themselves are read.
    const rules = [...document.styleSheets, ...document.adoptedStyleSheets]
      .flatMap((sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
      .filter((rule) => rule.includes(".cm-command-"));
    expect(rules.some((rule) => rule.includes(".cm-command-arg"))).toBe(true);
    expect(rules.filter((rule) => rule.includes(".cm-command-line"))).toEqual(
      [],
    );
    const name = view.container.querySelector<HTMLElement>(".cm-command-name");
    expect(getComputedStyle(name as HTMLElement).fontWeight).toBe("600");
  });

  it("puts a broken line's one wave under the part to blame", () => {
    const view = render(
      <MarkdownEditor
        initialValue={"/label nope\n/reopen\n/swap one two\n/close"}
        // No providers: nothing rules `nope` out, so compile is what refuses.
        extensions={commandDecoration(() => registry)}
      />,
    );
    const blamed = Array.from(
      view.container.querySelectorAll(".cm-command-broken"),
      (element) => element.textContent,
    );
    expect(blamed).toEqual(["nope", "/reopen", "one two"]);
    // The part to blame wraps the arguments it covers, so they lose their
    // tint and take its colour.
    expect(
      view.container.querySelectorAll(".cm-command-broken .cm-command-arg"),
    ).toHaveLength(3);
    expect(lineClasses(view.container)[3]).not.toContain(
      "cm-command-line-broken",
    );
  });

  it("leaves the wave to an argument that names nothing", () => {
    const view = render(
      <MarkdownEditor
        initialValue="/label nope"
        extensions={commandDecoration(
          () => registry,
          () => PROVIDERS,
        )}
      />,
    );
    expect(view.container.querySelector(".cm-command-broken")).toBeNull();
    expect(tokens(view.container)[1]).toEqual([
      "nope",
      "cm-command-arg cm-command-arg-invalid",
    ]);
  });

  it("redraws on a new providers object, with no document change", () => {
    let providers: ValueProviders | null = null;
    const view = render(
      <MarkdownEditor
        initialValue="/label nope"
        extensions={commandDecoration(
          () => registry,
          () => providers,
        )}
      />,
    );
    // Without a provider nothing can tell, so only compile breaks the line.
    expect(tokens(view.container)).toEqual([
      ["/label", "cm-command-name"],
      ["nope", "cm-command-arg"],
    ]);

    providers = PROVIDERS;
    cmView(view.container).dispatch({});
    expect(tokens(view.container)).toEqual([
      ["/label", "cm-command-name"],
      ["nope", "cm-command-arg cm-command-arg-invalid"],
    ]);
  });
});

describe("commandDecoration while typing", () => {
  beforeEach(() => {
    // Only the timers: CodeMirror measures through requestAnimationFrame.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  function mount(initialValue: string, brokenAfter?: number) {
    const view = render(
      <MarkdownEditor
        initialValue={initialValue}
        extensions={commandDecoration(
          () => registry,
          () => PROVIDERS,
          brokenAfter === undefined ? {} : { brokenAfter },
        )}
      />,
    );
    return { root: view.container, cm: cmView(view.container) };
  }

  /** Types `text` at `at` (default: the end), as a keystroke does. */
  function type(
    cm: ReturnType<typeof cmView>,
    text: string,
    at = cm.state.doc.length,
  ) {
    cm.dispatch({
      changes: { from: at, insert: text },
      selection: { anchor: at + text.length },
      userEvent: "input.type",
    });
  }

  function erase(cm: ReturnType<typeof cmView>, from: number, to: number) {
    cm.dispatch({ changes: { from, to }, userEvent: "delete.backward" });
  }

  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const broken = (root: ParentNode) =>
    lineClasses(root).map((c) => c.includes("cm-command-line-broken"));

  it("draws a line being typed broken only once the draft has been still a second", () => {
    const { root, cm } = mount("");
    type(cm, "/label b");
    expect(lineClasses(root)[0]).toContain("cm-command-line");
    expect(broken(root)).toEqual([false]);
    expect(tokens(root)).toEqual([
      ["/label", "cm-command-name"],
      ["b", "cm-command-arg"],
    ]);

    wait(999);
    expect(broken(root)).toEqual([false]);
    wait(1);
    expect(broken(root)).toEqual([true]);
    expect(tokens(root)[1]).toEqual([
      "b",
      "cm-command-arg cm-command-arg-invalid",
    ]);
  });

  it("starts the second again with every change", () => {
    const { root, cm } = mount("");
    type(cm, "/label b");
    wait(600);
    type(cm, "o");
    wait(600);
    expect(broken(root)).toEqual([false]);
    wait(400);
    expect(broken(root)).toEqual([true]);
  });

  it("takes the wait from brokenAfter", () => {
    const { root, cm } = mount("", 300);
    type(cm, "/label b");
    wait(299);
    expect(broken(root)).toEqual([false]);
    wait(1);
    expect(broken(root)).toEqual([true]);
  });

  it("draws a line no edit has touched broken at once", () => {
    const { root } = mount("/label nope\nprose");
    expect(broken(root)).toEqual([true, false]);
  });

  it("stops drawing a line broken the moment it is fixed", () => {
    const { root, cm } = mount("/label nope");
    expect(broken(root)).toEqual([true]);
    erase(cm, "/label ".length, cm.state.doc.length);
    type(cm, "bug");
    expect(broken(root)).toEqual([false]);
    expect(lineClasses(root)[0]).toContain("cm-command-line");
  });

  it("keeps a broken line drawn while another line is typed", () => {
    const { root, cm } = mount("/label nope\n");
    type(cm, "Some prose");
    expect(broken(root)).toEqual([true, false]);
  });

  it("holds a broken line back again while it is edited, until the draft is still", () => {
    const { root, cm } = mount("/label nope\nprose");
    erase(cm, "/label nop".length, "/label nope".length);
    expect(broken(root)).toEqual([false, false]);
    expect(tokens(root)[1]).toEqual(["nop", "cm-command-arg"]);
    wait(1000);
    expect(broken(root)).toEqual([true, false]);
  });

  it("waits on while an input method is still composing", () => {
    const { root, cm } = mount("");
    type(cm, "/label b");
    // @codemirror/view keeps the composition count on its unexported
    // inputState, which `view.composing` reads.
    const { inputState } = cm as unknown as {
      inputState: { composing: number };
    };
    inputState.composing = 1;
    wait(1000);
    expect(broken(root)).toEqual([false]);
    inputState.composing = -1;
    wait(1000);
    expect(broken(root)).toEqual([true]);
  });

  it("draws every held line broken at once on revealBrokenCommands", () => {
    const { root, cm } = mount("");
    type(cm, "/label b");
    expect(revealBrokenCommands(cm)).toBe(true);
    expect(broken(root)).toEqual([true]);
    // Nothing is held back any more, and the timer has nothing left to do.
    expect(revealBrokenCommands(cm)).toBe(false);
    wait(1000);
    expect(broken(root)).toEqual([true]);
  });
});
