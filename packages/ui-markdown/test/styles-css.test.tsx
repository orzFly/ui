import { InlineCode } from "@orz/ui/components/inline-code";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { compiledFile, partCascaded } from "../../ui/test/part-css.ts";
import { Markdown } from "../src/index.ts";

const LOOK = compiledFile("markdown.css");
const BASE = compiledFile("markdown.base.css");

describe("the look", () => {
  it("styles the markdown body", () => {
    expect(LOOK).toContain(":where(.orz-markdown)");
    expect(BASE).toContain(":where(.orz-markdown)");
  });

  // These rules came out of an app whose review and diagram surfaces this
  // package does not ship; a leftover selector would be dead weight at best.
  it("carries no app-only spec or mermaid rules", () => {
    expect(LOOK + BASE).not.toMatch(/spec-/);
    expect(LOOK + BASE).not.toMatch(/mermaid/);
  });

  it("draws inline code with @orz/ui's code tokens", () => {
    const { container } = render(
      <>
        <Markdown>{"`a`\n\n```\nb\n```"}</Markdown>
        <InlineCode>c</InlineCode>
      </>,
    );
    const code = container.querySelector("p > code") as Element;
    const chip = container.querySelector("[data-slot=inline-code]") as Element;
    for (const property of ["background-color", "color"])
      expect(partCascaded(code, property), property).toBe(
        partCascaded(chip, property),
      );
    expect(partCascaded(code, "padding-left")).toBe(".4em");
    // In a block the code takes the block's box and words, and no chip of its own.
    const fenced = container.querySelector("pre > code") as Element;
    expect(partCascaded(fenced, "color")).toBe("inherit");
    expect(partCascaded(fenced, "padding-left")).toBe("0");
  });
});
