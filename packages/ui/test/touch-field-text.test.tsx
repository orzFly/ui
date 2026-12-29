import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { builtinThemes, type CustomTheme, type Tokens } from "@orz/themes";
import { render } from "@testing-library/react";
import { type ReactNode, useEffect, useRef } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { todouSchema } from "../../query/test/fixtures/todou-schema.ts";
import { ColorPicker } from "../src/components/color-picker.tsx";
import { FilterBox } from "../src/components/dropdown-menu/filter-box.tsx";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";
import { Input } from "../src/components/input.tsx";
import { NumberInput } from "../src/components/number-input.tsx";
import { PasswordInput } from "../src/components/password-input.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import { SearchInput } from "../src/components/search-input.tsx";
import { Textarea } from "../src/components/textarea.tsx";
import { ExportPanel } from "../src/components/theme-editor/export-panel.tsx";
import { ImportPanel } from "../src/components/theme-editor/import-panel.tsx";
import { TokenList } from "../src/components/theme-editor/token-list.tsx";
import { Toolbar, ToolbarSearch } from "../src/components/toolbar.tsx";
import {
  Tree,
  type TreeHandle,
  TreeItem,
  TreeLabel,
} from "../src/components/tree.tsx";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";
import { TYPED, touchTextPx } from "./touch-text.ts";

// iOS Safari zooms the page into a focused field whose text is under 16px and
// leaves it zoomed, so under a finger every field draws 16px text at every
// width, a tablet's included, where `md:` sizes apply. A field sets that
// itself: each one here is drawn inside small text, which a field that
// inherits its size would take.

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const solarized = builtinThemes.find((t) => t.id === "solarized");
const based: CustomTheme = {
  id: "custom-sample",
  label: "Sample",
  light: { base: { theme: "solarized" } },
};

/** A tree with its one row's rename field open. */
function RenamingTree() {
  const handle = useRef<TreeHandle>(null);
  useEffect(() => {
    handle.current?.rename("readme");
  }, []);
  return (
    <Tree
      aria-label="Files"
      items={[{ id: "readme" }]}
      handle={handle}
      onRename={() => {}}
    >
      {() => (
        <TreeItem href="#readme">
          <TreeLabel>readme</TreeLabel>
        </TreeItem>
      )}
    </Tree>
  );
}

const FIELDS: [string, () => ReactNode][] = [
  ["Input", () => <Input aria-label="Name" />],
  ["Textarea", () => <Textarea aria-label="Body" />],
  [
    "HighlightedInput",
    () => (
      <HighlightedInput
        aria-label="Query"
        value="is:open"
        onValueChange={() => {}}
        render={(value) => <span>{value}</span>}
      />
    ),
  ],
  ["NumberInput", () => <NumberInput aria-label="Count" defaultValue={1} />],
  ["PasswordInput", () => <PasswordInput aria-label="Password" />],
  ["SearchInput", () => <SearchInput aria-label="Search" defaultValue="bug" />],
  ["FilterBox", () => <FilterBox aria-label="Filter" expanded={false} />],
  [
    "QueryBox",
    () => (
      <QueryBox
        schema={todouSchema}
        providers={{}}
        value=""
        onValueChange={() => {}}
        onSubmit={() => {}}
        inputProps={{ "aria-label": "Search" }}
      />
    ),
  ],
  [
    "ColorPicker",
    () => <ColorPicker value="#3366cc" onValueChange={() => {}} />,
  ],
  // The rename field, drawn at the UI's size over a row's name.
  ["Tree's rename field", () => <RenamingTree />],
  // The theme editor's file fields and its colour finder.
  [
    "ImportPanel",
    () => (
      <ImportPanel
        themes={builtinThemes}
        labels={[]}
        slots={{ ui: true, terminal: false }}
        onImport={() => {}}
        error={null}
        onBack={() => {}}
      />
    ),
  ],
  [
    "ExportPanel",
    () => (
      <ExportPanel
        title="Sample"
        text="{}"
        fileName="sample.orz-themes.json"
        onBack={() => {}}
      />
    ),
  ],
  [
    "TokenList",
    () => (
      <TokenList
        kind="ui"
        draft={based}
        dispatch={() => {}}
        scheme="light"
        values={solarized?.light?.tokens as Tokens}
      />
    ),
  ],
  ...(["xs", "sm", "default"] as const).map(
    (size): [string, () => ReactNode] => [
      `ToolbarSearch in a ${size} bar`,
      () => (
        <Toolbar aria-label="Bar" size={size}>
          <ToolbarSearch label="Search" defaultValue="bug" />
        </Toolbar>
      ),
    ],
  ),
];

describe("a field's text on touch", () => {
  it.each(FIELDS)("%s draws 16px text at every width", (_name, field) => {
    const { container } = render(
      <div className="text-ui-sm md:text-ui-xs">{field()}</div>,
    );
    const typed = [...container.querySelectorAll(TYPED)];
    expect(typed.length).toBeGreaterThan(0);
    for (const el of typed) {
      expect(touchTextPx(el, { wide: true })).toBeGreaterThanOrEqual(16);
      expect(touchTextPx(el, { wide: false })).toBeGreaterThanOrEqual(16);
    }
  });

  it("reads a size a field inherits, and the touch one over md's", () => {
    const { container } = render(
      <div className="text-ui-sm">
        <input aria-label="Inherits" />
        <input aria-label="Own" className="text-base md:text-ui" />
        <input
          aria-label="Touch"
          className="text-base md:text-ui touch:text-base"
        />
      </div>,
    );
    const [inherits, own, touch] = [...container.querySelectorAll("input")];
    expect(touchTextPx(inherits as Element)).toBe(12);
    expect(touchTextPx(own as Element, { wide: false })).toBe(16);
    expect(touchTextPx(own as Element, { wide: true })).toBe(13);
    expect(touchTextPx(touch as Element, { wide: true })).toBe(16);
  });
});

// Where a package draws a field of its own, rather than through one of the
// parts above, the test that holds its text to 16px on touch.
const PACKAGES = join(import.meta.dirname, "../..");
const DRAWN: Record<string, string> = {
  "ui/src/components/input.tsx": "this file",
  "ui/src/components/textarea.tsx": "this file",
  "ui/src/components/highlighted-input.tsx": "this file",
  "ui/src/components/number-input.tsx": "this file",
  "ui/src/components/password-input.tsx": "this file",
  "ui/src/components/search-input.tsx": "this file",
  "ui/src/components/dropdown-menu/filter-box.tsx": "this file",
  "ui-ansi/src/view/toolbar.tsx": "ui-ansi/test/view/log-view.test.tsx",
  "ui-codemirror/src/components/code-editor.tsx":
    "ui-codemirror/test/code-editor.test.tsx",
};

const NOT_TYPED = new Set([
  "checkbox",
  "radio",
  "range",
  "file",
  "hidden",
  "color",
  "button",
  "submit",
  "reset",
  "image",
]);

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((entry) => {
    const src = join(PACKAGES, entry.name, "src");
    try {
      return sources(src);
    } catch {
      return [];
    }
  });

// A part whose look is its own CSS writes its classes there, in `@apply`.
const looks = readdirSync(PACKAGES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap((entry) => {
    const css = join(PACKAGES, entry.name, "src/css");
    try {
      return readdirSync(css)
        .filter((name) => name.endsWith(".css"))
        .map((name) => join(css, name));
    } catch {
      return [];
    }
  });

/** Whether a source draws a field that takes typing itself; what its comments name does not count. */
function drawsField(text: string): boolean {
  const source = text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  for (const [tag] of source.matchAll(/<input\b[\s\S]*?\/>/g)) {
    const type = /\btype="(\w+)"/.exec(tag)?.[1];
    if (type === undefined || !NOT_TYPED.has(type)) return true;
  }
  return (
    /<textarea\b/.test(source) ||
    /\bcontentEditable\b/.test(source) ||
    /\bnew (?:Editor|ScrolledTo)View\(/.test(source)
  );
}

describe("the fields the packages draw", () => {
  it("are each held to 16px text on touch by a test", () => {
    const found = files
      .filter((path) => drawsField(readFileSync(path, "utf8")))
      .map((path) => relative(PACKAGES, path))
      .sort();
    expect(found).toEqual(Object.keys(DRAWN).sort());
  });

  it("set no text under 16px for touch", () => {
    expect(looks.map((path) => relative(PACKAGES, path))).toEqual(
      expect.arrayContaining([
        "ui/src/css/input.css",
        "ui/src/css/search-input.css",
      ]),
    );
    const small: string[] = [];
    for (const path of [...files, ...looks]) {
      for (const [utility, step] of readFileSync(path, "utf8").matchAll(
        /\btouch:text-(ui[\w-]*|xs|sm|data|\[[\d.]+(?:px|rem)\])/g,
      )) {
        if (step) small.push(`${relative(PACKAGES, path)}: ${utility}`);
      }
    }
    expect(small).toEqual([]);
  });
});
