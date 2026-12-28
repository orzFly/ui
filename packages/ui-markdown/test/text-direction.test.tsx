import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Markdown } from "../src/index.ts";

// Each block reads by its first word, whichever way the page does (UI-724).

const ARABIC = "مرحبا بالعالم.";

const drawn = (source: string) => {
  const { container } = render(<Markdown>{source}</Markdown>);
  return (selector: string) => {
    const found = [...container.querySelectorAll<HTMLElement>(selector)];
    if (found.length === 0) throw new Error(`nothing matches ${selector}`);
    return found.map((el) => el.getAttribute("dir"));
  };
};

describe("a block of a document", () => {
  it("says the way it reads, by its first word", () => {
    const dirs = drawn(
      `# Notes\n\nIn English.\n\n${ARABIC}\n\n中文的一段。\n\n## ${ARABIC}`,
    );
    expect(dirs("h1")).toEqual(["ltr"]);
    expect(dirs("p")).toEqual(["ltr", "rtl", "ltr"]);
    expect(dirs("h2")).toEqual(["rtl"]);
  });

  it("reads past figures and marks to the word after them, and as the page does with none", () => {
    const dirs = drawn(`3. ${ARABIC}\n\n---\n\n12 — 30`);
    expect(dirs("ol")).toEqual(["rtl"]);
    expect(dirs("p")).toEqual([null]);
  });

  it("is not decided by code or an address at its start", () => {
    const dirs = drawn(
      `\`pnpm test\` ${ARABIC}\n\nhttps://example.com ${ARABIC}\n\n[Docs](https://example.com) ${ARABIC}`,
    );
    expect(dirs("p")).toEqual(["rtl", "rtl", "ltr"]);
  });

  it("is a whole list, quote or table, by the first word in it", () => {
    const dirs = drawn(
      `- ${ARABIC}\n- English\n  - Deeper\n\n> English\n>\n> ${ARABIC}\n\n| ${ARABIC} | b |\n| - | - |\n| c | d |`,
    );
    expect(dirs("ul")).toEqual(["rtl", null]);
    expect(dirs("li")).toEqual([null, null, null]);
    expect(dirs("blockquote")).toEqual(["ltr"]);
    expect(dirs("blockquote p")).toEqual([null, null]);
    expect(dirs("table")).toEqual(["rtl"]);
    expect(dirs("td")).toEqual([null, null]);
  });

  it("is a fold by its summary, and each block inside it by itself", () => {
    const dirs = drawn(
      `<details>\n<summary>${ARABIC}</summary>\n\nEnglish\n\n${ARABIC}\n\n</details>`,
    );
    expect(dirs("details")).toEqual(["rtl"]);
    expect(dirs("details p")).toEqual(["ltr", "rtl"]);
  });

  it("is not decided by a tag that is shown as its source", () => {
    expect(drawn(`<b>${ARABIC}</b>`)("p")).toEqual(["rtl"]);
  });

  it("is a footnote's list as well", () => {
    const dirs = drawn(`English[^1]\n\n[^1]: ${ARABIC}`);
    expect(dirs("section ol")).toEqual(["rtl"]);
  });

  it("says nothing of source text: a code block, the frontmatter", () => {
    const dirs = drawn(
      `---\ntitle: ${ARABIC}\n---\n\n\`\`\`\n${ARABIC}\n\`\`\``,
    );
    expect(dirs("table")).toEqual([null]);
    // Pinned to the left, whatever it holds.
    expect(dirs("pre")).toEqual(["ltr"]);
  });

  it("keeps the way a plugin gave it", () => {
    const plugin = {
      name: "turned",
      rehypePlugins: [
        () => (tree: { children: { type: string; properties?: object }[] }) => {
          for (const node of tree.children)
            if (node.type === "element") node.properties = { dir: "rtl" };
        },
      ],
    };
    const { container } = render(
      <Markdown plugins={[plugin]}>English</Markdown>,
    );
    expect(container.querySelector("p")?.dir).toBe("rtl");
  });

  it("is said by the server too", () => {
    expect(renderToString(<Markdown>{ARABIC}</Markdown>)).toContain(
      '<p dir="rtl">',
    );
  });
});
