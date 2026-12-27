import { defineQuerySchema } from "@orz/query";
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { HighlightedInput } from "../src/components/highlighted-input.tsx";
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
  ];
  cleanup();
  return told;
}

// A query or a path is in no dictionary: Chromium draws its wave under it, and a
// screen reader reads "misspelled" at a pause (UI-642).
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
  ])("%s is neither checked nor corrected", async (_, ui) => {
    expect(await spelling(ui)).toEqual(["false", "off"]);
  });

  it("is checked again where the caller asks, and prose always is", async () => {
    expect(
      await spelling(<SearchInput aria-label="Field" spellCheck />),
    ).toEqual(["true", "off"]);
    expect(await spelling(<Textarea aria-label="Field" />)).toEqual([
      null,
      null,
    ]);
  });
});
