import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("sonner", () => ({ toast }));

import { Toolbar } from "@orz/ui/components/toolbar";
import { readPart } from "@orz/ui/names";
import {
  ContentTitleBarControls,
  ContentTitleBarOutlet,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { buttonCascaded } from "../../ui/test/button-css.ts";
import { readsDirections } from "../../ui/test/directions.ts";
import { keysTaken } from "../../ui/test/keys-taken.ts";
import { ownRealm } from "../../ui/test/other-window.tsx";
import { drawn, partCascaded } from "../../ui/test/part-css.ts";
import { JsonView } from "../src/json-view.tsx";
import { sel } from "../src/names.ts";
import { parseJson } from "../src/parse.ts";
import { agentTraceSummary } from "../src/summary.ts";
import { ROW_BUDGET } from "../src/tree.ts";
import type { JsonSelection } from "../src/types.ts";
import { readYaml } from "../src/yaml-reader.ts";

const value = {
  model: "model-large",
  stream: true,
  messages: [
    { role: "user", content: "hi" },
    { role: "assistant", content: "yo" },
  ],
  metadata: { user_id: "claude-agent", tier: 2 },
};

const writeText = vi.fn(async (_text: string) => {});
const rect = (height: number, width = 800) =>
  ({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON() {},
  }) as DOMRect;

beforeEach(() => {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  // happy-dom lays nothing out: give the tree a viewport and the probe a row.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      if (this.getAttribute("role") === "tree") return rect(600);
      return rect(22);
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.getAttribute("role") === "tree" ? 600 : 22;
    },
  );
  // The header is laid out at nothing, as happy-dom lays out, so it moves no
  // part into its ⋯.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
    function (this: HTMLElement) {
      return this.closest("[data-slot=content-header]") ? 0 : 800;
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  writeText.mockClear();
  toast.success.mockClear();
  toast.error.mockClear();
});

const tree = () => screen.getByRole("tree");
const rowOf = (path: string) =>
  document.querySelector<HTMLElement>(`[data-path='${path}']`);
const part = (path: string, name: "key" | "value" | "gutter") =>
  rowOf(path)?.querySelector<HTMLElement>(`[data-part=${name}]`) as HTMLElement;
const paths = () =>
  [...document.querySelectorAll<HTMLElement>("[data-row]")].map(
    (el) => el.dataset.path,
  );

function pressOn(el: Element, init: PointerEventInit = {}) {
  fireEvent.pointerDown(el, {
    button: 0,
    pointerType: "mouse",
    pointerId: 1,
    ...init,
  });
  fireEvent.pointerUp(el, { pointerId: 1, pointerType: "mouse" });
  fireEvent.click(el, init);
}

function key(keyName: string, init: KeyboardEventInit = {}) {
  fireEvent.keyDown(tree(), { key: keyName, ...init });
}

function renderControlled(initial: JsonSelection | null = null) {
  const changes: (JsonSelection | null)[] = [];
  const result = render(
    <JsonView
      value={value}
      defaultExpandDepth={1}
      defaultSelection={initial}
      onSelectionChange={(s) => changes.push(s)}
    />,
  );
  return { ...result, changes, last: () => changes.at(-1) };
}

describe("JsonView rows", () => {
  it("lists the top level of a value, the root hidden, with one level open", () => {
    render(<JsonView value={value} defaultExpandDepth={1} />);
    expect(paths()).toEqual([
      "$.model",
      "$.stream",
      "$.messages",
      "$.metadata",
    ]);
    expect(rowOf("$.messages")?.textContent).toContain("[2 items]");
    expect(rowOf("$.model")?.textContent).toContain('"model-large"');
  });

  it("shows a JSON5 document's comments and literals", () => {
    const parsed = parseJson("// head\n{\n  // about n\n  n: 0x1F, // hex\n}", {
      dialect: "json5",
    });
    if (!parsed.ok) throw new Error();
    render(<JsonView document={parsed.document} />);
    expect(paths()).toEqual(["$#c0", "$.n#c0", "$.n"]);
    expect(rowOf("$#c0")?.textContent).toBe("// head");
    expect(rowOf("$.n")?.textContent).toContain("0x1F");
    expect(rowOf("$.n")?.textContent).toContain("// hex");
  });

  it("opens a container with one click on its value", () => {
    render(<JsonView value={value} defaultExpandDepth={1} />);
    pressOn(part("$.metadata", "value"));
    expect(paths()).toContain("$.metadata.user_id");
    pressOn(part("$.metadata", "value"));
    expect(paths()).not.toContain("$.metadata.user_id");
  });
});

describe("JsonView keys with Alt, Ctrl or ⌘ held", () => {
  const AT: JsonSelection = { type: "value", path: "$.messages" };

  it("are the browser's: it moves, opens and holds up nothing (UI-792)", () => {
    const { changes } = renderControlled(AT);
    const read = () => [changes.length, paths()];
    expect(keysTaken(tree(), read)).toEqual([]);
    expect(keysTaken(tree(), read, ["Enter", "*", "m"])).toEqual([]);
    expect(fireEvent.keyDown(tree(), { key: "ArrowRight" })).toBe(false);
    expect(paths()).toContain("$.messages[0]");
  });

  it("open a row's ⋯ menu on ↓ with none but Alt", () => {
    renderControlled(AT);
    const dots = document.querySelector(
      "[data-slot=json-row-menu]",
    ) as HTMLElement;
    const down = (held: KeyboardEventInit) =>
      fireEvent.keyDown(dots, { key: "ArrowDown", ...held });
    expect(down({ ctrlKey: true })).toBe(true);
    expect(down({ metaKey: true })).toBe(true);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(down({ altKey: true })).toBe(false);
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("are its own to select all, copy and search by, and Escape whatever is held", () => {
    const { last } = renderControlled(AT);
    for (const held of [{ ctrlKey: true }, { metaKey: true }]) {
      writeText.mockClear();
      expect(fireEvent.keyDown(tree(), { key: "a", ...held })).toBe(false);
      expect(fireEvent.keyDown(tree(), { key: "c", ...held })).toBe(false);
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(fireEvent.keyDown(tree(), { key: "Escape", ...held })).toBe(false);
      expect(last()).toBeNull();
    }
  });
});

// The document's words take their direction from themselves, each apart from what marks them: loose
// in a row read from the left, a mark at the end of Arabic stood on the wrong side of it (UI-709).
describe("JsonView words in any script", () => {
  /** What `el` says, each run that takes its own direction in ‹›. */
  const said = (el: Element | null | undefined): string =>
    [...(el?.childNodes ?? [])]
      .map((node) =>
        node.nodeName === "BDI"
          ? `‹${node.textContent}›`
          : node.childNodes.length > 0
            ? said(node as Element)
            : (node.textContent ?? ""),
      )
      .join("");
  const cell = (path: string) =>
    said(rowOf(path)?.querySelector(sel("orz-json-view-content")));

  it("sets a key and a string's words apart, the colon and the quotes outside", () => {
    render(
      <JsonView
        value={{ الاسم: "مرحبا!", said: 'هو "نعم"', note: "Hi!", n: 3 }}
        defaultExpandDepth={1}
      />,
    );
    expect(cell("$.الاسم") || cell('$["الاسم"]')).toBe(
      '‹الاسم›:\u00a0"‹مرحبا!›"',
    );
    expect(cell("$.said")).toBe('said:\u00a0"‹هو \\"نعم\\"›"');
    // Read from the left as the row is, a text needs no element more.
    expect(cell("$.note")).toBe('note:\u00a0"Hi!"');
    expect(cell("$.n")).toBe("n:\u00a03");
    for (const el of tree().querySelectorAll("bdi"))
      expect(el.getAttribute("dir")).toBe("auto");
  });

  it("leaves out the … of a string cut short, and a literal's own quotes", () => {
    const parsed = parseJson("{ a: 'شكرا.', b: \"plain\" }", {
      dialect: "json5",
    });
    if (!parsed.ok) throw new Error();
    const { unmount } = render(<JsonView document={parsed.document} />);
    expect(cell("$.a")).toBe("a:\u00a0'‹شكرا.›'");
    unmount();
    render(<JsonView value={{ long: "ن".repeat(400) }} />);
    expect(cell("$.long")).toContain(`long:\u00a0‹${"ن".repeat(160)}›…`);
  });

  it("sets a comment's words apart from its mark", () => {
    const parsed = parseJson("// تعليق!\n{ n: 1 /* هنا؟ */ }", {
      dialect: "json5",
    });
    if (!parsed.ok) throw new Error();
    render(<JsonView document={parsed.document} />);
    expect(cell("$#c0")).toBe("// ‹تعليق!›");
    expect(cell("$.n")).toMatch(/1\/\* ‹هنا؟/);
  });

  it("marks a match over a quote in both, and one within the words whole", async () => {
    // Only a string holding a quote is found by one, and is then marked at its own as well.
    render(<JsonView value={{ a: 'نعم "نعم' }} />);
    const marks = async (text: string, expected: string[]) => {
      fireEvent.change(screen.getByRole("searchbox"), {
        target: { value: text },
      });
      await waitFor(() =>
        expect(
          [...(rowOf("$.a")?.querySelectorAll("mark") ?? [])].map(
            (el) => el.textContent,
          ),
        ).toEqual(expected),
      );
      expect(cell("$.a")).toBe('a:\u00a0"‹نعم \\"نعم›"');
    };
    await marks('"نع', ['"', "نع", '"نع']);
    await marks("عم", ["عم", "عم"]);
  });

  it("sets each string of a call's summary apart, in the order it is written", () => {
    render(
      <JsonView
        value={{
          call: {
            type: "tool_use",
            name: "بحث",
            input: { مدن: ["دبي", "عمان"], n: 2 },
          },
        }}
        defaultExpandDepth={1}
        summary={agentTraceSummary}
      />,
    );
    const text = cell("$.call");
    expect(text).toContain("‹بحث›");
    expect(text).toContain('["‹دبي›", "‹عمان›"]');
  });

  it("sets the two keys of a bucket's range apart", () => {
    const many = Object.fromEntries(
      Array.from({ length: 1200 }, (_, i) => [`مفتاح ${i}`, i]),
    );
    render(<JsonView value={many} />);
    const bucket = document.querySelector('[data-row="bucket"]');
    expect(said(bucket?.querySelector(sel("orz-json-view-range")))).toMatch(
      /^‹مفتاح 0› … ‹مفتاح \d+›$/,
    );
  });
});

describe("JsonView height", () => {
  it("caps the tree at maxHeight, in pixels or as a CSS length", () => {
    const { unmount } = render(<JsonView value={value} maxHeight={300} />);
    expect(tree().style.maxHeight).toBe("300px");
    unmount();
    render(<JsonView value={value} maxHeight="min(416px, 50vh)" />);
    expect(tree().style.maxHeight).toBe("min(416px, 50vh)");
  });
});

describe("JsonView selection by pointer", () => {
  it("selects the key, the value or the member by where the press lands", () => {
    const { last } = renderControlled();
    pressOn(part("$.model", "key"));
    expect(last()).toEqual({ type: "key", path: "$.model" });
    pressOn(part("$.model", "value"));
    expect(last()).toEqual({ type: "value", path: "$.model" });
    pressOn(part("$.stream", "gutter"));
    expect(last()).toEqual({
      type: "members",
      anchor: "$.stream",
      focus: "$.stream",
    });
  });

  it("extends a range with Shift", () => {
    const { last } = renderControlled();
    pressOn(part("$.model", "value"));
    pressOn(part("$.metadata", "value"), { shiftKey: true });
    expect(last()).toEqual({
      type: "members",
      anchor: "$.model",
      focus: "$.metadata",
    });
  });

  it("moves a selection inside a container to it when it collapses", () => {
    const { last } = renderControlled();
    pressOn(part("$.metadata", "value"));
    pressOn(part("$.metadata.tier", "key"));
    expect(last()).toEqual({ type: "key", path: "$.metadata.tier" });
    pressOn(
      part("$.metadata", "gutter").querySelector("[data-chevron]") as Element,
    );
    expect(last()).toEqual({
      type: "members",
      anchor: "$.metadata",
      focus: "$.metadata",
    });
  });
});

describe("JsonView keyboard", () => {
  it("walks rows and columns with the arrows", () => {
    const { last } = renderControlled({ type: "key", path: "$.model" });
    key("ArrowDown");
    expect(last()).toEqual({ type: "key", path: "$.stream" });
    key("ArrowRight");
    expect(last()).toEqual({ type: "value", path: "$.stream" });
    key("ArrowLeft");
    expect(last()).toEqual({ type: "key", path: "$.stream" });
    key("ArrowLeft");
    expect(last()).toEqual({ type: "members", anchor: "$", focus: "$" });
  });

  it("expands with → and collapses with ←", () => {
    renderControlled({ type: "value", path: "$.metadata" });
    key("ArrowRight");
    expect(paths()).toContain("$.metadata.tier");
    key("ArrowLeft");
    expect(paths()).not.toContain("$.metadata.tier");
  });

  // Source text: from the right, `[2 items]` read "[items 2]" and the keys pointed away.
  it("reads from the left on any page, so its arrows stand as they are (UI-709)", () => {
    renderControlled({ type: "value", path: "$.metadata" });
    expect(tree().getAttribute("dir")).toBe("ltr");
  });

  it("extends with Shift+↓, selects all with Ctrl+A, and goes Home and End", () => {
    const { last } = renderControlled({ type: "value", path: "$.model" });
    key("ArrowDown", { shiftKey: true });
    expect(last()).toEqual({
      type: "members",
      anchor: "$.model",
      focus: "$.stream",
    });
    key("a", { ctrlKey: true });
    expect(last()).toEqual({ type: "value", path: "$" });
    key("End");
    expect(last()).toEqual({ type: "value", path: "$.metadata" });
    key("Home");
    expect(last()).toEqual({ type: "value", path: "$.model" });
  });

  it("clears with Escape and focuses the search with Ctrl+F", () => {
    const { last } = renderControlled({ type: "value", path: "$.model" });
    key("Escape");
    expect(last()).toBeNull();
    key("f", { ctrlKey: true });
    expect(document.activeElement).toBe(
      screen.getByRole("searchbox", { name: "Search keys and values" }),
    );
  });

  it("copies the selection with Ctrl+C and Ctrl+Shift+C, and toasts", async () => {
    renderControlled({ type: "value", path: "$.metadata" });
    key("c", { ctrlKey: true });
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(
        JSON.stringify(value.metadata, null, 2),
      ),
    );
    expect(toast.success).toHaveBeenCalledWith("Copied the value");
    key("C", { ctrlKey: true, shiftKey: true });
    await waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(
        JSON.stringify(value.metadata),
      ),
    );
  });

  it("opens Inspect with Enter", async () => {
    renderControlled({ type: "value", path: "$.model" });
    key("Enter");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("$.model")).toBeTruthy();
  });
});

describe("JsonView menu", () => {
  const items = () =>
    screen.getAllByRole("menuitem").map((item) => item.textContent);

  it("holds ⋯ in from the view's edge by the rest of its hit area on touch, its room the selection's too", () => {
    renderControlled({ type: "value", path: "$.metadata" });
    const button = screen.getByRole("button", {
      name: "Actions for $.metadata",
    });
    // Its own margins, which the selection's frame is built from, replace
    // the room an icon button keeps on both sides on touch.
    const box = tree().querySelector("[role=treeitem]")?.parentElement;
    if (!box) throw new Error("the tree has no rows");
    const hit = partCascaded(box, "--orz-json-hit", { touch: true }) ?? "";
    expect(hit).toContain("--orz-spacing-hit-field");
    expect(partCascaded(box, "--orz-json-slot", { touch: true })).toContain(
      "var(--orz-json-hit)",
    );
    expect(partCascaded(box, "--orz-json-end", { touch: true })).toBe(
      "var(--orz-json-hit)",
    );
    expect(partCascaded(box, "--orz-json-hit")).toBe("0px");
    expect(partCascaded(box, "--orz-json-end")).toBe(".125rem");
    for (const touch of [false, true])
      for (const [property, held] of [
        ["inset-inline-end", "var(--orz-json-hit)"],
        ["margin-right", "var(--orz-json-end)"],
        ["margin-left", "0"],
      ] as const)
        expect(buttonCascaded(button, property, { touch }), property).toBe(
          held,
        );
    expect(
      partCascaded(button, "background-color", {
        touch: true,
        pseudo: "::before",
      }),
    ).toBe("inherit");
    // The toolbar's buttons keep their own room at its start.
    const toolbar = screen.getByRole("toolbar");
    expect(partCascaded(toolbar, "padding-left", { touch: true })).toBe(
      partCascaded(toolbar, "padding-left"),
    );
    for (const tool of within(toolbar).getAllByRole("button")) {
      for (const side of ["margin-left", "margin-right"])
        expect(buttonCascaded(tool, side, { touch: true }), side).toBe(
          "var(--orz-hit-room)",
        );
    }
  });

  it("opens from ⋯, from a right-click and from Shift+F10 alike", async () => {
    renderControlled({ type: "value", path: "$.metadata" });
    const button = screen.getByRole("button", {
      name: "Actions for $.metadata",
    });
    fireEvent.pointerDown(button, { button: 0, pointerType: "mouse" });
    await screen.findByRole("menu");
    const fromButton = items();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

    fireEvent.contextMenu(part("$.metadata", "value"), {
      clientX: 120,
      clientY: 80,
    });
    await screen.findByRole("menu");
    expect(items()).toEqual(fromButton);
    // A right-click's menu stands where the pointer was, not at the row's ⋯.
    const anchor = document.querySelector<HTMLElement>(
      "[data-slot=json-point-menu-anchor]",
    );
    expect(anchor?.style.left).toBe("120px");
    expect(anchor?.style.top).toBe("80px");
    expect(button.getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(
      document.querySelector("[data-slot=json-point-menu-anchor]"),
    ).toBeNull();

    key("F10", { shiftKey: true });
    await screen.findByRole("menu");
    expect(items()).toEqual(fromButton);
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(fromButton).toContain("Expand subtree");
    expect(fromButton).not.toContain("Copy source");
  });

  it("names a range's count and offers Copy source with a source", async () => {
    const parsed = parseJson('{"a": 1, "b": 2, "c": 3}');
    if (!parsed.ok) throw new Error();
    render(
      <JsonView
        document={parsed.document}
        defaultSelection={{ type: "members", anchor: "$.a", focus: "$.b" }}
      />,
    );
    fireEvent.contextMenu(part("$.a", "value"));
    await screen.findByRole("menu");
    expect(items()).toContain("Copy 2 membersCtrl+C");
    expect(items()).toContain("Copy source");
    expect(items()).not.toContain("Copy path");
  });
});

// The rows are read from the left on any page, the ⋯ among them; its menu is the page's (UI-710).
describe("JsonView's menu on a page read from the right", () => {
  readsDirections();

  it("opens as the view stands, not as its rows do", () => {
    render(
      <div dir="rtl">
        <JsonView value={value} defaultExpandDepth={1} />
      </div>,
    );
    pressOn(part("$.model", "value"));
    key("F10", { shiftKey: true });
    expect(screen.getByRole("menu").getAttribute("dir")).toBe("rtl");
  });
});

describe("JsonView over YAML", () => {
  const PIPELINE = `# Build pipeline for the sample service
defaults: &defaults
  image: node:22   # pinned for the cache
  retries: 0x3
build:
  <<: *defaults
  checksum: !!binary aGVsbG8=
  cache: ~
loop: &loop [1, *loop]
`;
  const pipeline = () => {
    const parsed = readYaml(PIPELINE);
    if (!parsed.ok) throw new Error(parsed.error.message);
    return parsed.document;
  };
  const items = () =>
    screen.getAllByRole("menuitem").map((item) => item.textContent);
  const mark = (path: string) =>
    rowOf(path)?.querySelector(sel("orz-json-view-mark"))?.textContent;

  it("draws anchors, tags and aliases before the value", () => {
    render(<JsonView document={pipeline()} defaultExpandDepth={1} />);
    pressOn(part("$.build", "value"));
    expect(mark("$.defaults")).toBe("&defaults ");
    expect(part("$.defaults", "value").textContent).toBe("&defaults {…}");
    expect(mark('$.build["<<"]')).toBe("*defaults ");
    expect(mark("$.build.checksum")).toBe("!!binary ");
    expect(part("$.build.checksum", "value").textContent).toBe(
      '!!binary "aGVsbG8="',
    );
    expect(part("$.build.cache", "value").textContent).toBe("~");
    expect(mark("$.build.cache")).toBeUndefined();
    // An open object's empty preview leaves the mark alone.
    pressOn(part("$.defaults", "value"));
    expect(part("$.defaults", "value").textContent).toBe("&defaults");
  });

  it("draws a recursive alias as a leaf, with no Inspect", async () => {
    render(<JsonView document={pipeline()} defaultExpandDepth={1} />);
    pressOn(part("$.loop", "value"));
    const row = rowOf("$.loop[1]");
    expect(row?.getAttribute("aria-expanded")).toBeNull();
    expect(row?.querySelector("[data-chevron]")).toBeNull();
    pressOn(part("$.loop[1]", "value"));
    expect(row?.getAttribute("aria-expanded")).toBeNull();
    fireEvent.contextMenu(part("$.loop[1]", "value"));
    await screen.findByRole("menu");
    expect(items()).toContain("Go to anchor");
    expect(items()).not.toContain("InspectEnter");
  });

  it("goes to the anchor from an alias's menu", async () => {
    const changes: (JsonSelection | null)[] = [];
    render(
      <JsonView
        document={pipeline()}
        defaultExpandDepth={1}
        onSelectionChange={(s) => changes.push(s)}
      />,
    );
    pressOn(part("$.build", "value"));
    key("Escape");
    fireEvent.contextMenu(part('$.build["<<"]', "value"));
    await screen.findByRole("menu");
    const list = items();
    expect(list.indexOf("Go to anchor")).toBe(list.indexOf("InspectEnter") - 1);
    expect(list.indexOf("Go to anchor")).toBeGreaterThan(
      list.indexOf("Copy key"),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Go to anchor" }));
    await waitFor(() =>
      expect(changes.at(-1)).toEqual({ type: "value", path: "$.defaults" }),
    );
    expect(rowOf("$.defaults")).not.toBeNull();
    expect(rowOf("$.defaults")?.getAttribute("aria-selected")).toBe("true");
  });

  it("offers no Go to anchor on a row that is not an alias", async () => {
    render(
      <JsonView
        document={pipeline()}
        defaultSelection={{ type: "value", path: "$.defaults" }}
      />,
    );
    fireEvent.contextMenu(part("$.defaults", "value"));
    await screen.findByRole("menu");
    expect(items()).not.toContain("Go to anchor");
  });

  it("opens the anchor's ancestors to reach it", async () => {
    const parsed = readYaml(
      "deep:\n  inner:\n    target: &t {k: v}\nuse: *t\n",
    );
    if (!parsed.ok) throw new Error();
    render(
      <JsonView
        document={parsed.document}
        defaultExpandDepth={1}
        defaultSelection={{ type: "value", path: "$.use" }}
      />,
    );
    expect(rowOf("$.deep.inner.target")).toBeNull();
    fireEvent.contextMenu(part("$.use", "value"));
    await screen.findByRole("menu");
    fireEvent.click(screen.getByRole("menuitem", { name: "Go to anchor" }));
    await waitFor(() => expect(rowOf("$.deep.inner.target")).not.toBeNull());
    expect(rowOf("$.deep.inner.target")?.getAttribute("aria-selected")).toBe(
      "true",
    );
  });
});

describe("JsonView in a bar of the caller's", () => {
  /** A surface's bar, lent to the view as the viewer and a card lend theirs. */
  function Lent({ frame }: { frame?: boolean }) {
    const slot = useContentTitleBarSlot();
    return (
      <>
        <Toolbar aria-label="Viewer" size="sm">
          <ContentTitleBarOutlet slot={slot} />
        </Toolbar>
        <JsonView
          value={value}
          defaultExpandDepth={1}
          toolbar={(parts, copy) => (
            <ContentTitleBarControls slot={slot}>
              {parts}
              {copy}
            </ContentTitleBarControls>
          )}
          frame={frame}
        />
      </>
    );
  }
  const bar = () => screen.getByRole("toolbar", { name: "Viewer" });
  const search = () =>
    within(bar()).getByRole("searchbox", {
      name: "Search keys and values",
    }) as HTMLInputElement;
  /** Types `text` as a keystroke does, past React's record of the value, the caret at `caret`. */
  const typed = (input: HTMLInputElement, text: string, caret: number) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, text);
    input.setSelectionRange(caret, caret);
    fireEvent.input(input);
  };

  // The rows' sizes above would read every part of the bar as wider than
  // the bar; laid out at nothing, as happy-dom lays out, it moves no part.
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.closest("[data-slot=toolbar]")) return rect(0, 0);
        return this.getAttribute("role") === "tree" ? rect(600) : rect(22);
      },
    );
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
      function (this: HTMLElement) {
        return this.closest("[data-slot=toolbar]") ? 0 : 800;
      },
    );
  });

  it("puts its commands and search in that bar, at its size, and draws no header of its own", async () => {
    const { container } = render(<Lent />);
    await act(async () => {});
    expect(
      container.querySelector(
        "[data-slot=json-view] [data-slot=content-header]",
      ),
    ).toBeNull();
    const names = [
      "Collapse all",
      "Expand all",
      "Wrap lines",
      "Inspect document",
      "Copy",
    ];
    for (const name of names) {
      const button = within(bar()).getByRole("button", { name });
      expect(readPart(button, "button")?.size).toBe("icon-sm");
      expect(button.hasAttribute("title")).toBe(false);
    }
    // The search first, Copy last, as the caller placed them.
    expect(
      within(bar())
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(names);
    expect(
      search().compareDocumentPosition(
        within(bar()).getByRole("button", { name: "Collapse all" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps the caret where it was typed, and filters the rows", async () => {
    vi.useFakeTimers();
    try {
      render(<Lent />);
      await act(async () => {});
      const input = search();
      act(() => input.focus());
      typed(input, "ter", 3);
      // An "i" typed after the "t".
      typed(input, "tier", 2);
      expect(search()).toBe(input);
      expect(input.value).toBe("tier");
      expect(input.selectionStart).toBe(2);
      act(() => vi.advanceTimersByTime(200));
      expect(paths()).toEqual(["$.metadata", "$.metadata.tier"]);
      expect(within(bar()).getByRole("status").textContent).toBe("1 match");
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves a composition's text alone until it ends", async () => {
    render(<Lent />);
    await act(async () => {});
    const input = search();
    act(() => input.focus());
    fireEvent.compositionStart(input);
    typed(input, "ｔ", 1);
    expect(input.value).toBe("ｔ");
    expect(input.selectionStart).toBe(1);
    typed(input, "ｔｉ", 2);
    expect(input.value).toBe("ｔｉ");
    fireEvent.compositionEnd(input, { data: "ｔｉ" });
    expect(search()).toBe(input);
    expect(input.value).toBe("ｔｉ");
    expect(input.selectionStart).toBe(2);
    expect(document.activeElement).toBe(input);
  });

  it("focuses that bar's search with Ctrl+F in the tree", async () => {
    render(<Lent />);
    await act(async () => {});
    key("f", { ctrlKey: true });
    await act(async () => {});
    expect(document.activeElement).toBe(search());
  });

  it("draws no edge of its own with frame={false}", () => {
    const { container } = render(<Lent frame={false} />);
    const root = container.querySelector<HTMLElement>("[data-slot=json-view]");
    if (root === null) throw new Error("no json view");
    expect(readPart(root, "frame")).toBeNull();
    expect(partCascaded(root, "border-top-width")).toBeUndefined();
    expect(partCascaded(root, "border-radius")).toBeUndefined();
    expect(root.hasAttribute("data-variant")).toBe(false);
  });

  it("keeps its frame and its own header without either prop", () => {
    const { container } = render(<JsonView value={value} />);
    const root = container.querySelector<HTMLElement>("[data-slot=json-view]");
    if (root === null) throw new Error("no json view");
    expect(readPart(root, "frame")).toEqual({});
    expect(partCascaded(root, "border-top-width")).toBe(
      drawn("frame", "border-(length:--orz-spacing-lip)", "border-top-width"),
    );
    expect(root.firstElementChild?.getAttribute("data-slot")).toBe(
      "content-header",
    );
    expect(screen.getByRole("toolbar", { name: "json" })).toBeTruthy();
  });
});

describe("JsonView header", () => {
  const header = () => screen.getByRole("toolbar");

  it("is named after the view's name, carrying it whole in its title", () => {
    render(<JsonView value={value} name="request.json" />);
    expect(screen.getByRole("toolbar", { name: "request.json" })).toBeTruthy();
    expect(
      within(header()).getByText("request.json").getAttribute("title"),
    ).toBe("request.json");
  });

  it("shows the document's format where it has no name, muted as a tag is", () => {
    const parsed = readYaml("a: 1\n");
    if (!parsed.ok) throw new Error(parsed.error.message);
    render(<JsonView document={parsed.document} />);
    const tag = within(header()).getByText("yaml");
    for (const [property, from] of [
      ["color", "text-muted-foreground"],
      ["font-weight", "font-normal"],
    ] as const)
      expect(partCascaded(tag, property), property).toBe(
        drawn("toolbar-item-text", from, property),
      );
    expect(screen.getByRole("toolbar", { name: "yaml" })).toBeTruthy();
  });

  it("stands the search first and Copy last, with Inspect as a lens", () => {
    render(<JsonView value={value} />);
    const search = within(header()).getByRole("searchbox", {
      name: "Search keys and values",
    });
    expect(search.getAttribute("placeholder")).toBe("Search");
    const buttons = within(header()).getAllByRole("button");
    expect(buttons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Collapse all",
      "Expand all",
      "Wrap lines",
      "Inspect document",
      "Copy",
    ]);
    expect(
      search.compareDocumentPosition(buttons[0] as HTMLElement) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const inspect = buttons[3] as HTMLElement;
    expect(inspect.querySelector(".lucide-scan-search")).not.toBeNull();
    expect(inspect.querySelector(".lucide-maximize-2")).toBeNull();
    for (const button of buttons) {
      expect(button.hasAttribute("title")).toBe(false);
    }
  });

  it("copies a parsed document's text as written", async () => {
    const text = "// head\n{\n  n: 0x1F, // hex\n}";
    const parsed = parseJson(text, { dialect: "json5" });
    if (!parsed.ok) throw new Error(parsed.error.message);
    render(<JsonView document={parsed.document} />);
    expect(screen.getByRole("toolbar", { name: "json5" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(text));
  });
});

describe("JsonView props", () => {
  it("follows a controlled selection and wrap", () => {
    const { rerender } = render(
      <JsonView
        value={value}
        selection={{ type: "key", path: "$.model" }}
        wrap
      />,
    );
    expect(rowOf("$.model")?.getAttribute("data-selected")).toBe("key");
    expect(
      screen
        .getByRole("button", { name: "Wrap lines" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    rerender(
      <JsonView
        value={value}
        selection={{ type: "value", path: "$.model" }}
        wrap={false}
      />,
    );
    expect(rowOf("$.model")?.getAttribute("data-selected")).toBe("value");
  });

  it("starts over on a new value, its levels opened again", () => {
    const { rerender } = render(<JsonView value={value} />);
    pressOn(part("$.metadata", "value"));
    expect(paths()).not.toContain("$.metadata.tier");
    rerender(<JsonView value={{ ...value }} />);
    expect(paths()).toContain("$.metadata.tier");
  });

  it("drops a selection that names nothing", () => {
    const onSelectionChange = vi.fn();
    render(
      <JsonView
        value={value}
        selection={{ type: "value", path: "$.gone" }}
        onSelectionChange={onSelectionChange}
      />,
    );
    expect(onSelectionChange).toHaveBeenCalledWith(null);
  });

  it("takes its labels", () => {
    render(
      <JsonView
        value={value}
        labels={{ items: (n) => `[${n} 项]`, collapseAll: "折叠全部" }}
      />,
    );
    expect(rowOf("$.messages")?.textContent).toContain("[2 项]");
    expect(screen.getByRole("button", { name: "折叠全部" })).toBeTruthy();
  });

  it("warns over the row budget, until dismissed", () => {
    vi.useFakeTimers();
    try {
      // Buckets keep any one container to a thousand rows; a search that every member
      // matches opens them all.
      render(
        <JsonView
          value={Array.from({ length: ROW_BUDGET + 10000 }, () => "x")}
        />,
      );
      fireEvent.change(screen.getByRole("searchbox"), {
        target: { value: "x" },
      });
      act(() => vi.advanceTimersByTime(200));
      const status = screen.getByText(/Showing the first 20,000 rows/);
      expect(status).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
      expect(screen.queryByText(/Showing the first/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("answers the header's Copy in place", async () => {
    render(<JsonView value={value} />);
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    await waitFor(() =>
      expect(document.querySelector("[data-copied]")).toBeTruthy(),
    );
    expect(writeText).toHaveBeenCalledWith(JSON.stringify(value, null, 2));
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("filters rows by search", async () => {
    vi.useFakeTimers();
    try {
      render(<JsonView value={value} />);
      fireEvent.change(screen.getByRole("searchbox"), {
        target: { value: "tier" },
      });
      act(() => vi.advanceTimersByTime(200));
      expect(paths()).toEqual(["$.metadata", "$.metadata.tier"]);
      expect(screen.getByText("1 match")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

/** happy-dom's ResizeObserver never calls back; this one reports the sizes a test hands it. */
class SizedResizeObserver {
  static instances = new Set<SizedResizeObserver>();
  readonly observed = new Set<Element>();
  private readonly callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    SizedResizeObserver.instances.add(this);
  }
  observe(el: Element) {
    this.observed.add(el);
  }
  unobserve(el: Element) {
    this.observed.delete(el);
  }
  disconnect() {
    this.observed.clear();
    SizedResizeObserver.instances.delete(this);
  }
  static report(els: Iterable<Element>, height: (el: Element) => number) {
    for (const el of els) {
      for (const observer of SizedResizeObserver.instances) {
        if (!observer.observed.has(el)) continue;
        const size = { blockSize: height(el), inlineSize: 800 };
        const entry = {
          target: el,
          borderBoxSize: [size],
          contentBoxSize: [size],
          devicePixelContentBoxSize: [size],
          contentRect: rect(size.blockSize),
        } as unknown as ResizeObserverEntry;
        observer.callback([entry], observer as unknown as ResizeObserver);
      }
    }
  }
  static watched(): Element[] {
    const all = new Set<Element>();
    for (const observer of SizedResizeObserver.instances) {
      for (const el of observer.observed) all.add(el);
    }
    return [...all];
  }
}

describe("JsonView wrap", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    SizedResizeObserver.instances.clear();
  });

  it("lays out a wrapped row at its own height once the row height changes", () => {
    vi.stubGlobal("ResizeObserver", SizedResizeObserver);
    // A touch row height arriving after the first layout, as a coarse pointer does: the
    // one-line rows grow, the wrapped row is already taller and stays as it is.
    let line = 22;
    const height = (el: Element) =>
      el.getAttribute("role") === "tree"
        ? 600
        : el.getAttribute("data-path") === "$.long"
          ? 132
          : line;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        return rect(height(this));
      },
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
      function (this: HTMLElement) {
        return height(this);
      },
    );
    render(
      <JsonView value={{ model: "m", long: "x".repeat(400), after: 1 }} wrap />,
    );
    const gap = () =>
      Number.parseFloat(rowOf("$.after")?.style.top ?? "") -
      Number.parseFloat(rowOf("$.long")?.style.top ?? "");
    // The real observer reports everything it watches once.
    act(() =>
      SizedResizeObserver.report(SizedResizeObserver.watched(), height),
    );
    expect(gap()).toBe(132);

    line = 44;
    act(() =>
      SizedResizeObserver.report(
        SizedResizeObserver.watched().filter(
          (el) => el.getAttribute("data-path") !== "$.long",
        ),
        height,
      ),
    );
    expect(gap()).toBe(132);
  });

  it("sets no width on a wrapped selection's rows, which fill the view", () => {
    // At a fractional scale a wrapped row's end lands a fraction past the width set from it,
    // so each rounding up set a wider one, without end.
    const contentOf = (el: Element) =>
      el
        .closest("[data-row]")
        ?.querySelector(".orz-json-view-content") as HTMLElement;
    const setTo = (el: Element) => {
      const width = /calc\(([\d.]+)px/.exec(contentOf(el).style.minWidth);
      return width ? Number(width[1]) : 700;
    };
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        if (this.getAttribute("role") === "tree") return rect(600);
        if (this.hasAttribute("data-end")) return rect(22, setTo(this) + 0.4);
        return rect(22);
      },
    );
    render(
      <JsonView
        value={{ system: "x".repeat(400) }}
        selection={{ type: "value", path: "$.system" }}
        wrap
      />,
    );
    const row = rowOf("$.system") as HTMLElement;
    expect(row.getAttribute("aria-selected")).toBe("true");
    expect(contentOf(row).style.minWidth).toBe("");
  });
});

describe("JsonView levels", () => {
  it("opens three levels by default, the root the first", () => {
    render(<JsonView value={value} />);
    expect(paths()).toEqual([
      "$.model",
      "$.stream",
      "$.messages",
      "$.messages[0]",
      "$.messages[0].role",
      "$.messages[0].content",
      "$.messages[1]",
      "$.messages[1].role",
      "$.messages[1].content",
      "$.metadata",
      "$.metadata.user_id",
      "$.metadata.tier",
    ]);
  });

  it("opens as many levels as it is told", () => {
    render(<JsonView value={value} defaultExpandDepth={2} />);
    expect(paths()).toContain("$.messages[1]");
    expect(paths()).not.toContain("$.messages[1].role");
  });
});

/** A root array of `n` items, `n` over a thousand to be bucketed. */
const items = (n: number) => Array.from({ length: n }, (_, i) => i);

describe("JsonView buckets", () => {
  const B0 = "$#b0-999";
  const B1 = "$#b1000-1499";
  const chevron = (path: string) =>
    rowOf(path)?.querySelector("[data-chevron]") as Element;
  const label = (path: string) =>
    rowOf(path)?.querySelector("[data-part=value]") as Element;

  it("shows a large array in buckets, the first open, and opens one with a click on its label", () => {
    const changes: (JsonSelection | null)[] = [];
    render(
      <JsonView
        value={items(1500)}
        onSelectionChange={(s) => changes.push(s)}
      />,
    );
    expect(rowOf(B0)?.getAttribute("aria-expanded")).toBe("true");
    expect(rowOf(B0)?.textContent).toBe("[0 … 999]");
    expect(rowOf("$[0]")).not.toBeNull();
    // The second bucket is a thousand rows down, past the window, until the first closes.
    pressOn(chevron(B0));
    expect(rowOf(B0)?.getAttribute("aria-expanded")).toBe("false");
    expect(rowOf("$[0]")).toBeNull();
    expect(rowOf(B1)?.getAttribute("aria-expanded")).toBe("false");
    pressOn(label(B1));
    expect(changes.at(-1)).toEqual({
      type: "members",
      anchor: "$[1000]",
      focus: "$[1499]",
    });
    expect(rowOf(B1)?.getAttribute("aria-expanded")).toBe("true");
    expect(rowOf("$[1000]")?.getAttribute("aria-selected")).toBe("true");
  });

  it("moves a selection inside a bucket to the bucket when it closes", () => {
    const changes: (JsonSelection | null)[] = [];
    render(
      <JsonView
        value={items(1500)}
        onSelectionChange={(s) => changes.push(s)}
      />,
    );
    pressOn(part("$[10]", "value"));
    pressOn(chevron(B0));
    expect(changes.at(-1)).toEqual({
      type: "members",
      anchor: "$[0]",
      focus: "$[999]",
    });
    expect(rowOf(B0)?.getAttribute("aria-selected")).toBe("true");
  });

  it("offers a bucket's copies and its subtree, and nothing a node has", async () => {
    render(<JsonView value={items(1500)} />);
    pressOn(chevron(B0));
    fireEvent.contextMenu(label(B1));
    await screen.findByRole("menu");
    const list = screen
      .getAllByRole("menuitem")
      .map((item) => item.textContent);
    expect(list).toContain("Copy 500 membersCtrl+C");
    expect(list).toContain("Expand subtree");
    expect(list).not.toContain("Copy path");
    expect(list).not.toContain("InspectEnter");
    expect(screen.getByText("$ [1000 … 1499]")).toBeTruthy();
  });

  it("opens one menu, at an open bucket's own ⋯, beside the members it selects", async () => {
    render(<JsonView value={items(1500)} />);
    const button = within(rowOf(B0) as HTMLElement).getByRole("button");
    fireEvent.pointerDown(button, { button: 0, pointerType: "mouse" });
    await screen.findByRole("menu");
    expect(screen.getAllByRole("menu")).toHaveLength(1);
    // The members are selected, and their frame's ⋯ stays closed.
    expect(rowOf("$[0]")?.getAttribute("aria-selected")).toBe("true");
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(
      document
        .querySelector("[data-slot=json-selection-menu] button")
        ?.getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("goes into a bucket with → and out with ←, Enter doing nothing there", () => {
    const changes: (JsonSelection | null)[] = [];
    render(
      <JsonView
        value={items(1500)}
        defaultSelection={{
          type: "members",
          anchor: "$[1000]",
          focus: "$[1499]",
        }}
        onSelectionChange={(s) => changes.push(s)}
      />,
    );
    key("ArrowRight");
    expect(rowOf(B1)?.getAttribute("aria-expanded")).toBe("true");
    key("ArrowRight");
    expect(changes.at(-1)).toEqual({ type: "value", path: "$[1000]" });
    key("ArrowLeft");
    expect(changes.at(-1)).toEqual({
      type: "members",
      anchor: "$[1000]",
      focus: "$[1499]",
    });
    expect(tree().getAttribute("aria-activedescendant")).toBe(rowOf(B1)?.id);
    key("Enter");
    expect(screen.queryByRole("dialog")).toBeNull();
    key("ArrowLeft");
    expect(rowOf(B1)?.getAttribute("aria-expanded")).toBe("false");
  });

  it("names a bucket row for a screen reader, and counts it among its siblings", () => {
    render(<JsonView value={items(1500)} />);
    expect(rowOf("$[3]")?.getAttribute("aria-level")).toBe("2");
    expect(rowOf("$[3]")?.getAttribute("aria-posinset")).toBe("4");
    expect(rowOf("$[3]")?.getAttribute("aria-setsize")).toBe("1000");
    pressOn(chevron(B0));
    expect(rowOf(B1)?.getAttribute("aria-label")).toBe("Items 1000 to 1499");
    expect(rowOf(B1)?.getAttribute("aria-setsize")).toBe("2");
    expect(rowOf(B1)?.getAttribute("aria-posinset")).toBe("2");
  });
});

describe("JsonView drag", () => {
  const under = vi.fn<(x: number, y: number) => Element | null>();
  beforeEach(() => {
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: (x: number, y: number) => under(x, y),
    });
  });
  afterEach(() => {
    Reflect.deleteProperty(document, "elementFromPoint");
    under.mockReset();
  });

  function drag(from: Element, moves: [number, Element][]) {
    fireEvent.pointerDown(from, {
      button: 0,
      pointerType: "mouse",
      pointerId: 1,
      clientX: 200,
      clientY: 50,
    });
    for (const [x, el] of moves) {
      under.mockReturnValue(el);
      fireEvent.pointerMove(tree(), {
        pointerId: 1,
        pointerType: "mouse",
        clientX: x,
        clientY: 50,
      });
    }
    fireEvent.pointerUp(tree(), { pointerId: 1, pointerType: "mouse" });
    fireEvent.click(tree());
  }

  it("takes the member when a drag from a value reaches its key, and gives the value back", () => {
    const { last } = renderControlled();
    const tier = () => part("$.metadata.tier", "value");
    pressOn(part("$.metadata", "value"));
    drag(tier(), [[40, part("$.metadata.tier", "key")]]);
    expect(last()).toEqual({
      type: "members",
      anchor: "$.metadata.tier",
      focus: "$.metadata.tier",
    });
    drag(tier(), [
      [40, part("$.metadata.tier", "key")],
      [200, tier()],
    ]);
    expect(last()).toEqual({ type: "value", path: "$.metadata.tier" });
  });

  it("still lifts a drag across rows to siblings", () => {
    const { last } = renderControlled();
    drag(part("$.model", "value"), [[200, part("$.messages", "value")]]);
    expect(last()).toEqual({
      type: "members",
      anchor: "$.model",
      focus: "$.messages",
    });
  });

  it("opens a container once on a double click", () => {
    render(<JsonView value={value} defaultExpandDepth={1} />);
    const el = part("$.metadata", "value");
    fireEvent.click(el, { detail: 1 });
    fireEvent.click(el, { detail: 2 });
    expect(rowOf("$.metadata")?.getAttribute("aria-expanded")).toBe("true");
  });
});

describe("JsonView copy event", () => {
  function fakeExecCommand(times = 1) {
    const events: ClipboardEvent[] = [];
    const exec = vi.fn(() => {
      for (let i = 0; i < times; i++) {
        const event = new ClipboardEvent("copy", {
          bubbles: true,
          cancelable: true,
          clipboardData: new DataTransfer(),
        });
        // As WebKit does with nothing selected: the event lands, and the call says false.
        (document.activeElement ?? document.body).dispatchEvent(event);
        events.push(event);
      }
      return false;
    });
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: exec,
    });
    return events;
  }
  afterEach(() => {
    Reflect.deleteProperty(document, "execCommand");
  });

  it("writes Ctrl+C into the copy event, with no clipboard API", () => {
    renderControlled({ type: "value", path: "$.metadata" });
    tree().focus();
    const events = fakeExecCommand();
    key("c", { ctrlKey: true });
    const [event] = events;
    expect(event?.clipboardData?.getData("text/plain")).toBe(
      JSON.stringify(value.metadata, null, 2),
    );
    expect(event?.defaultPrevented).toBe(true);
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalledWith("Copied the value");
    expect(writeText).not.toHaveBeenCalled();
    key("C", { ctrlKey: true, shiftKey: true });
    expect(events[1]?.clipboardData?.getData("text/plain")).toBe(
      JSON.stringify(value.metadata),
    );
  });

  it("says a copy the browser sent twice once", () => {
    renderControlled({ type: "value", path: "$.model" });
    tree().focus();
    const events = fakeExecCommand(2);
    key("c", { ctrlKey: true });
    expect(events.map((e) => e.clipboardData?.getData("text/plain"))).toEqual([
      "model-large",
      "model-large",
    ]);
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it("falls back to the clipboard API where no copy event comes", async () => {
    renderControlled({ type: "value", path: "$.model" });
    tree().focus();
    key("c", { ctrlKey: true });
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("model-large"));
  });

  it("leaves a copy alone while the focus is elsewhere", () => {
    renderControlled({ type: "value", path: "$.model" });
    const event = new ClipboardEvent("copy", {
      bubbles: true,
      cancelable: true,
      clipboardData: new DataTransfer(),
    });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("copies a number as written, not as the double it parses to", async () => {
    const parsed = parseJson('{"id": 1234567890123456789, "n": 2}');
    if (!parsed.ok) throw new Error();
    render(
      <JsonView
        document={parsed.document}
        defaultSelection={{ type: "value", path: "$.id" }}
      />,
    );
    tree().focus();
    const events = fakeExecCommand();
    key("c", { ctrlKey: true });
    expect(events[0]?.clipboardData?.getData("text/plain")).toBe(
      "1234567890123456789",
    );
    fireEvent.contextMenu(part("$.id", "value"));
    await screen.findByRole("menu");
    fireEvent.click(screen.getByRole("menuitem", { name: "Copy as JSON" }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("1234567890123456789"),
    );
  });
});

describe("JsonView keys", () => {
  it("moves a page with PageDown and extends to the end with Shift+End", () => {
    const changes: (JsonSelection | null)[] = [];
    render(
      <JsonView
        value={items(100)}
        defaultSelection={{ type: "value", path: "$[0]" }}
        onSelectionChange={(s) => changes.push(s)}
      />,
    );
    key("PageDown");
    expect(changes.at(-1)).toEqual({ type: "value", path: "$[26]" });
    key("PageUp");
    expect(changes.at(-1)).toEqual({ type: "value", path: "$[0]" });
    key("End", { shiftKey: true });
    expect(changes.at(-1)).toEqual({
      type: "members",
      anchor: "$[0]",
      focus: "$[99]",
    });
  });

  it("opens the keyboard row's siblings with *, that level only", () => {
    renderControlled({ type: "value", path: "$.messages" });
    key("*");
    expect(paths()).toContain("$.messages[0]");
    expect(paths()).toContain("$.metadata.tier");
    expect(paths()).not.toContain("$.messages[0].role");
  });

  it("goes to the next row a typed key starts, and steps on with the same letter", () => {
    const { last } = renderControlled({ type: "value", path: "$.model" });
    key("m");
    expect(last()).toEqual({ type: "value", path: "$.messages" });
    key("m");
    expect(last()).toEqual({ type: "value", path: "$.metadata" });
    // Within the half second "mmo" is still a search: no key starts with it.
    key("o");
    expect(last()).toEqual({ type: "value", path: "$.metadata" });
  });
});

describe("JsonView for a screen reader", () => {
  it("counts each row among its siblings", () => {
    render(<JsonView value={value} defaultExpandDepth={1} />);
    expect(rowOf("$.messages")?.getAttribute("aria-setsize")).toBe("4");
    expect(rowOf("$.messages")?.getAttribute("aria-posinset")).toBe("3");
  });

  // A browser reads a row's ⋯ into the name of a row named from its content, once the ⋯ is up:
  // on touch, under the mouse, on the keyboard's row and beside a selected key. Testing
  // Library's names leave a button's label out of its row's, so what names the row is checked.
  it("names a row by its content alone, with its ⋯ outside what names it", () => {
    renderControlled({ type: "key", path: "$.model" });
    expect(
      screen.getByRole("button", { name: "Actions for $.model" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("treeitem", { name: 'model : "model-large"' }),
    ).toBe(rowOf("$.model"));
    for (const row of screen.getAllByRole("treeitem")) {
      const naming = row.hasAttribute("aria-label")
        ? []
        : row.hasAttribute("aria-labelledby")
          ? (row.getAttribute("aria-labelledby") as string)
              .split(" ")
              .map((id) => document.getElementById(id) as HTMLElement)
          : [row];
      for (const el of naming) {
        expect(el.querySelector("[data-slot=json-row-menu]")).toBeNull();
      }
    }
  });

  it("says a key alone is selected", () => {
    renderControlled({ type: "key", path: "$.model" });
    const row = rowOf("$.model") as HTMLElement;
    const note = document.getElementById(
      row.getAttribute("aria-describedby") ?? "",
    );
    expect(note?.textContent).toBe("Key selected");
    expect(rowOf("$.stream")?.hasAttribute("aria-describedby")).toBe(false);
  });

  it("reads a member's comments as its description, and hides their rows", () => {
    const parsed = parseJson("// head\n{\n  // about n\n  n: 0x1F, // hex\n}", {
      dialect: "json5",
    });
    if (!parsed.ok) throw new Error();
    render(
      <JsonView
        document={parsed.document}
        defaultSelection={{ type: "value", path: "$.n" }}
      />,
    );
    const row = rowOf("$.n") as HTMLElement;
    const note = document.getElementById(
      row.getAttribute("aria-describedby") ?? "",
    );
    expect(note?.textContent).toBe("Value selected. // about n // hex");
    expect(rowOf("$.n#c0")?.getAttribute("aria-hidden")).toBe("true");
    expect(rowOf("$.n#c0")?.hasAttribute("role")).toBe(false);
    // The hidden root has no row to read its comments.
    expect(rowOf("$#c0")?.getAttribute("role")).toBe("treeitem");
  });

  it("keeps the keyboard's row mounted when it scrolls out of view", async () => {
    render(
      <JsonView
        value={items(200)}
        defaultSelection={{ type: "value", path: "$[0]" }}
      />,
    );
    const first = rowOf("$[0]") as HTMLElement;
    act(() => {
      tree().scrollTop = 4000;
      fireEvent.scroll(tree());
    });
    await waitFor(() => expect(rowOf("$[190]")).not.toBeNull());
    expect(rowOf("$[0]")).not.toBeNull();
    expect(tree().getAttribute("aria-activedescendant")).toBe(first.id);
  });
});

// A view in another window is of that window's realm: this one's `Element`
// names none of its nodes. Its rows stand in this document, under classes
// swapped as `ownRealm` swaps them.
describe("JsonView, its rows of another realm (UI-466)", () => {
  ownRealm();

  it("opens a container with one click on its value", () => {
    render(<JsonView value={value} defaultExpandDepth={1} />);
    pressOn(part("$.metadata", "value"));
    expect(paths()).toContain("$.metadata.user_id");
  });
});
