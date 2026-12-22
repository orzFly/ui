import { Markdown } from "@orz/ui-markdown";
import { sel } from "@orz/ui-markdown/names";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { escapeMarkdown } from "../src/extensions/escape-markdown.ts";

/**
 * What a reader sees of a `<Markdown breaks>`: each paragraph's text, its
 * breaks as newlines, a blank line between paragraphs. Anything drawn as
 * more than a paragraph, a break or a link fails the test.
 */
function seen(source: string): string {
  const { container, unmount } = render(<Markdown breaks>{source}</Markdown>);
  const body = container.querySelector(sel("orz-markdown"));
  if (body === null) throw new Error("no markdown body");
  const read = (node: Node): string => {
    // A newline in the text is a soft break, which a browser shows as a space.
    if (node.nodeType === node.TEXT_NODE) {
      return (node.textContent ?? "").replaceAll("\n", " ");
    }
    const element = node as Element;
    const tag = element.tagName.toLowerCase();
    if (tag === "br") return "\n";
    if (tag !== "a") {
      throw new Error(`drawn as <${tag}>: ${JSON.stringify(source)}`);
    }
    return [...element.childNodes].map(read).join("");
  };
  const paragraphs = [...body.children].map((p) => {
    if (p.tagName.toLowerCase() !== "p") {
      throw new Error(
        `drawn as <${p.tagName.toLowerCase()}>: ${JSON.stringify(source)}`,
      );
    }
    return [...p.childNodes]
      .map(read)
      .join("")
      .replace(/ *\n */g, "\n")
      .trim();
  });
  unmount();
  return paragraphs.join("\n\n");
}

/**
 * The text as Markdown shows it, whatever the syntax: no indentation, no
 * spaces at a line's end, one blank line between paragraphs.
 */
function shown(text: string): string {
  return text
    .split(/\r\n?|\n/)
    .map((line) => line.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function links(source: string): string[] {
  const { container, unmount } = render(<Markdown breaks>{source}</Markdown>);
  const found = [...container.querySelectorAll("a")].map(
    (a) => a.textContent ?? "",
  );
  unmount();
  return found;
}

describe("escapeMarkdown", () => {
  it.each([
    ["snake_case_name"],
    ["2026-12-15"],
    ["@alice"],
    ["T-12"],
    ["#12 is the card"],
    ["a plain sentence, with commas."],
    ["https://example.com/a_b_c?x=1&y=2"],
    ["alice@example.com"],
    ["[3 12 2026 18:09] alice: 我最近打算做个宏"],
    ["a * b"],
    ["C:\\Users\\alice"],
    ["1+1=2"],
    ["<3 and 2 > 1"],
    ["AT&T"],
  ])("leaves %j as it is", (text) => {
    expect(escapeMarkdown(text)).toBe(text);
  });

  it.each([
    ["2*3*4", "2\\*3\\*4"],
    ["*重要* 和 <b>粗</b>", "\\*重要\\* 和 \\<b>粗\\</b>"],
    ["> Photo", "\\> Photo"],
    ["# Title", "\\# Title"],
    ["- item", "\\- item"],
    ["+ item", "\\+ item"],
    ["* item", "\\* item"],
    ["1. first", "1\\. first"],
    ["2) second", "2\\) second"],
    ["---", "\\---"],
    ["***", "\\***"],
    ["___", "\\___"],
    ["==", "\\=="],
    ["--", "\\--"],
    ["```js", "\\`\\`\\`js"],
    ["~~~", "\\~\\~\\~"],
    ["| a | b |\n| --- | --- |", "| a | b |\n\\| --- | --- |"],
    ["&amp;", "\\&amp;"],
    ["&#169; &#xA9;", "\\&#169; \\&#xA9;"],
    ["`code`", "\\`code\\`"],
    ["_lead", "\\_lead"],
    ["tail_", "tail\\_"],
    ["~~gone~~", "\\~\\~gone\\~\\~"],
    ["[text](https://example.com)", "[text\\](https://example.com)"],
    ["![alt](/a.png)", "![alt\\](/a.png)"],
    ["[a][b]", "[a\\][b]"],
    ["[a]: /url", "[a\\]: /url"],
    ["<https://example.com>", "\\<https://example.com>"],
    ["<!-- note -->", "\\<!-- note -->"],
    ["line\\", "line\\\\"],
    ["\\*", "\\\\\\*"],
  ])("escapes %j as %j", (text, escaped) => {
    expect(escapeMarkdown(text)).toBe(escaped);
  });

  it("escapes a line the editor reads as a command, and no other", () => {
    const command = (line: string) => line.startsWith("/close");
    expect(escapeMarkdown("/close\n/usr/bin", { command })).toBe(
      "\\/close\n/usr/bin",
    );
    expect(escapeMarkdown("/close")).toBe("/close");
  });

  it("drops the indentation that would open a code block", () => {
    expect(escapeMarkdown("    first\n    second\n\n\tthird")).toBe(
      "first\n    second\n\nthird",
    );
  });
});

/** Each one is shown by `<Markdown breaks>`, escaped, as the text it was. */
const SHOWN = [
  "[3 12 2026 18:09] alice: 我最近打算做个宏\n[3 12 2026 18:09] bob in reply to alice:\n> Photo\n就是这个",
  "snake_case_name, 2026-12-15, @alice, T-12",
  "#12\n# heading\n###### six\n####### seven",
  "2*3*4 and *重要* 和 <b>粗</b> and **bold** and __under__",
  "a*b*c _a_ a_b_ _a_b a__b__c",
  "~one~ ~~two~~ ~~~three~~~ a~b~c",
  "- one\n+ two\n* three\n1. four\n2) five\n10. six",
  "-\n+\n*\n1.\n",
  "text\n===\ntext\n---\ntext\n--\ntext\n=",
  "- - -\n* * *\n_ _ _\n***\n___",
  "```\ncode\n```\n~~~ts\ncode\n~~~",
  "`one` ``two`` ` three `",
  "| a | b |\n| --- | :-: |\n| 1 | 2 |",
  "a | b\n--- | ---\n1 | 2",
  "| a |\n|:--|",
  "[text](https://example.com) ![alt](/a.png) [ref][r] [r]\n\n[r]: https://example.com",
  "[^1] note\n\n[^1]: the note",
  "[a [b] c](d) [x\ny](z)",
  "<b>bold</b> <br/> <!-- comment --> <?php ?> <!DOCTYPE html>",
  "<div>\nblock\n</div>",
  "<details>\n<summary>fold</summary>\nbody\n</details>",
  "<https://example.com> <alice@example.com> <1@example.com>",
  "&amp; &lt; &#169; &#xA9; &copy; &nosuch; AT&T",
  "a\\*b \\_ \\\\ \\# C:\\Users\\alice line\\\nnext",
  "trailing\\",
  "    indented\n\n    code\n\n\ttabbed\n  two\n   three",
  "> quote\n> > nested\n>",
  "---\ntitle: a\n---",
  "+++\ntitle = 'a'\n+++",
  "- [ ] task\n- [x] done",
  "line with two spaces  \nnext",
  "😀*emoji* 😀_emoji_ 中文*中文*中文 中文_中文_中文",
  "*https://example.com/a*b* _www.example.com_ ~alice@example.com~",
  "https://example.com/a_b_ and (https://example.com/(x)) and https://example.com.",
  "[see https://example.com] and [https://example.com](https://example.com)",
  "/close\n\\/already",
  // A definition's label running onto the next line, and a footnote's
  // definition, which breaks into a paragraph.
  "[a\nb]: /url",
  "text\n[^1]: note",
  // An address is tried before a `www.` link, as GFM tries them; a domain
  // GFM turns down is no link, and its text no place for a backslash.
  "www.example.coma@b.co?)/:_x_",
  "www.example.com_-x:\\/ and https://a_b.c_d/\\*",
  // A backslash in the punctuation after an address would join it.
  "https://example.com/a_b_.~ and https://example.com/x*. and (https://example.com/y)_",
  "https://example.com\\ and alice@example.com\\* and alice@example.com_",
];

describe("escaped text, drawn by Markdown", () => {
  it.each(SHOWN.map((text) => [text]))("shows %j as written", (text) => {
    expect(seen(escapeMarkdown(text))).toBe(shown(text));
  });

  it("keeps an address a link, its text the address", () => {
    expect(
      links(
        escapeMarkdown(
          "see https://example.com/a_b, www.example.com and alice@example.com.",
        ),
      ),
    ).toEqual([
      "https://example.com/a_b",
      "www.example.com",
      "alice@example.com",
    ]);
  });
});
