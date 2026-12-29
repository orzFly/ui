import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineQuerySchema } from "@orz/query";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FilterMenu } from "../src/components/filter-menu.tsx";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";
import { PasswordInput } from "../src/components/password-input.tsx";
import { QueryBox } from "../src/components/query-box.tsx";
import { SearchInput } from "../src/components/search-input.tsx";
import { Textarea } from "../src/components/textarea.tsx";
import { Toolbar, ToolbarSearch } from "../src/components/toolbar.tsx";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
});
afterEach(() => layout.restore());

const schema = defineQuerySchema({ qualifiers: {} });

/** What a field tells the browser about the spelling of what it holds. */
async function spelling(ui: ReactElement) {
  render(ui);
  await act(async () => {});
  const field = screen.getByLabelText("Field");
  const told = [
    field.getAttribute("spellcheck"),
    field.getAttribute("autocorrect"),
    field.getAttribute("autocapitalize"),
  ];
  cleanup();
  return told;
}

// A query or a path is in no dictionary: Chromium draws its wave under it, and a
// screen reader reads "misspelled" at a pause (UI-642). A phone's keyboard begins it with a capital,
// and a label was made as `Area:web` from `area:web` (UI-743).
describe("a field that holds no sentence", () => {
  it.each<[string, ReactElement]>([
    [
      "QueryBox",
      <QueryBox
        key="query"
        schema={schema}
        providers={{}}
        value="isx"
        onValueChange={() => {}}
        onSubmit={() => {}}
        inputProps={{ "aria-label": "Field" }}
      />,
    ],
    [
      "HighlightedInput",
      <HighlightedInput
        key="highlighted"
        aria-label="Field"
        value="src/main.ts"
        onValueChange={() => {}}
        render={(value) => value}
      />,
    ],
    ["SearchInput", <SearchInput key="search" aria-label="Field" />],
    [
      "ToolbarSearch",
      <Toolbar key="toolbar" aria-label="Issues">
        <ToolbarSearch label="Field" />
      </Toolbar>,
    ],
    [
      "FilterMenu",
      <FilterMenu
        key="filter"
        open
        onOpenChange={() => {}}
        query=""
        onQueryChange={() => {}}
        sections={[{ id: "all", rows: [{ id: "bug" }] }]}
        renderRow={(row) => row.id}
        onSelect={() => {}}
        inputLabel="Field"
        empty={() => "None"}
      >
        <button type="button">Labels</button>
      </FilterMenu>,
    ],
    ["PasswordInput", <PasswordInput key="password" aria-label="Field" />],
  ])("%s is neither checked, corrected nor given a capital", async (_, ui) => {
    expect(await spelling(ui)).toEqual(["false", "off", "none"]);
  });

  it("is checked again where the caller asks, and prose always is", async () => {
    expect(
      await spelling(<SearchInput aria-label="Field" spellCheck />),
    ).toEqual(["true", "off", "none"]);
    expect(
      await spelling(
        <SearchInput aria-label="Field" autoCapitalize="sentences" />,
      ),
    ).toEqual(["false", "off", "sentences"]);
    expect(await spelling(<Textarea aria-label="Field" />)).toEqual([
      null,
      null,
      null,
    ]);
  });

  // The two are one decision, in the library and in what is copied from its site.
  it("is given no capital wherever it is not corrected", () => {
    const root = join(import.meta.dirname, "../../..");
    const sources = ["packages", "apps"].flatMap((dir) =>
      globSync(`${dir}/*/src/**/*.tsx`, { cwd: root }),
    );
    expect(sources.length).toBeGreaterThan(300);
    const alone = sources.flatMap((path) => {
      const lines = readFileSync(join(root, path), "utf8").split("\n");
      return lines.flatMap((line, i) =>
        /\bautoCorrect="off"/.test(line) &&
        !/\bautoCapitalize="none"/.test(`${lines[i - 1]}${line}`)
          ? [`${path}:${i + 1}`]
          : [],
      );
    });
    expect(alone).toEqual([]);
  });
});
