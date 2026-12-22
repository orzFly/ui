import { Badge } from "@orz/ui/components/badge";
import { Button } from "@orz/ui/components/button";
import { InlineCode } from "@orz/ui/components/inline-code";
import { LinkChip } from "@orz/ui/components/link-chip";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowLink,
} from "@orz/ui/components/table";
import { TextLink } from "@orz/ui/components/text-link";
import { type ContentRenderer, ContentRenderers } from "@orz/ui-content";
import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { matches, rulesOf } from "../../ui/test/cascade.ts";
import { compiledFile, partCascaded } from "../../ui/test/part-css.ts";
import {
  argumentsOf,
  compareWeights,
  type Weight,
  weigh,
} from "../../ui/test/specificity.ts";
import {
  externalLinks,
  Markdown,
  type MarkdownPlugin,
  markdownEmbeds,
} from "../src/index.ts";

const A_CLASS: Weight = [0, 1, 0];

interface Rule {
  layer: string;
  selector: string;
  weight: Weight;
  properties: string[];
}

/** A compiled file's rules, one for each selector of a list. */
function rulesIn(file: string): Rule[] {
  const css = compiledFile(file).replace(/@layer[^{};]*;/g, "");
  return rulesOf(css).flatMap(({ conditions, selector, declarations }) =>
    argumentsOf(selector).map((one) => ({
      layer: conditions.find((c) => c.startsWith("@layer"))?.slice(7) ?? "",
      selector: one.trim(),
      // The optimizer writes a pseudo-element with one colon, which weighs a tag all the same.
      weight: weigh(one.trim().replace(/(?<!:):(before|after)$/, "::$1")),
      properties: Object.keys(declarations),
    })),
  );
}

const BASE = rulesIn("markdown.base.css");
const LOOK = rulesIn("markdown.css");
/**
 * The rules for whatever a tag in a document names, wherever it came from: all but the root's own,
 * a smaller part's, and those in `orz.context`, which name another package's part.
 */
const forTags = (rules: Rule[]) =>
  rules.filter(
    ({ layer, selector }) =>
      layer !== "orz.context" &&
      selector !== ".orz-markdown" &&
      !selector.startsWith(".orz-markdown-"),
  );

/** What a document draws where `[words](#name)` stands for `pieces[name]`. */
function drawnIn(pieces: Record<string, ReactNode>, source: string) {
  const plugin: MarkdownPlugin = {
    name: "pieces",
    components: {
      a: ({ Next, ...props }) =>
        pieces[props.href?.slice(1) ?? ""] ?? <Next {...props} />,
    },
  };
  const { container } = render(
    <Markdown plugins={[plugin]}>{source}</Markdown>,
  );
  return (selector: string) => {
    const found = container.querySelector(selector);
    if (found === null) throw new Error(`nothing matches ${selector}`);
    return found;
  };
}

describe("a rule for a tag", () => {
  it("weighs less than a class, in the first layer a component writes in", () => {
    const rules = forTags([...BASE, ...LOOK]);
    expect(rules.length).toBeGreaterThan(40);
    const wrong = rules
      .filter(
        ({ layer, weight }) =>
          layer !== "orz.base" || compareWeights(weight, A_CLASS) >= 0,
      )
      .map(({ layer, selector }) => `${layer}: ${selector}`);
    expect(wrong).toEqual([]);
  });

  it("settles in its own file what another settles with it", () => {
    const { container } = render(
      <Markdown>
        {
          "# a\n\n`b`\n\n```\nc\n```\n\n- [x] d\n  - e\n\n1. f\n\n> g\n\n---\n\n| h |\n| - |\n| i |\n| j |\n\n<details open>\n<summary>k</summary>\n\n![l](m.png)\n\n</details>"
        }
      </Markdown>,
    );
    const ties: string[] = [];
    for (const el of container.querySelectorAll("*"))
      for (const base of forTags(BASE))
        for (const look of forTags(LOOK))
          if (
            compareWeights(base.weight, look.weight) === 0 &&
            base.properties.some((each) => look.properties.includes(each)) &&
            matches(el, base.selector) &&
            matches(el, look.selector)
          )
            ties.push(`${base.selector} and ${look.selector}`);
    expect([...new Set(ties)]).toEqual([]);
  });
});

describe("the blocks' margins", () => {
  const margins = (el: Element) =>
    ["margin-top", "margin-bottom"].map((each) => partCascaded(el, each));

  it("part one block from the next, and none stands at the document's edges", () => {
    const at = drawnIn({}, "# a\n\nb\n\n## c\n\nd");
    expect(margins(at("h1"))).toEqual(["0", "1rem"]);
    expect(margins(at("h1 + p"))).toEqual(["0", "1rem"]);
    expect(margins(at("h2"))).toEqual(["1.5rem", "1rem"]);
    expect(margins(at("p:last-child"))).toEqual(["0", "0"]);
  });

  it("sit a nested list tight under its item, and a fold's last block at its foot", () => {
    const at = drawnIn(
      {},
      "- a\n  - b\n- c\n\n<details>\n<summary>d</summary>\n\ne\n\n</details>\n\nf",
    );
    expect(margins(at("ul ul"))).toEqual([".25em", "0"]);
    expect(margins(at("ul > li + li"))[0]).toBe(".25em");
    expect(margins(at("details > p"))).toEqual(["0", "0"]);
    expect(margins(at("details"))).toEqual(["0", "1rem"]);
  });

  it("carry none out of a document that ends on an embed", () => {
    const box: ContentRenderer = {
      name: "box",
      accepts: (source) => source.kind === "file",
      Component: () => <div>box</div>,
    };
    const plugins = [
      markdownEmbeds({
        resolve: (href) => ({ kind: "file", name: href, url: href }),
      }),
    ];
    const { container } = render(
      <ContentRenderers renderers={[box]}>
        <Markdown plugins={plugins}>{"![](a.md)\n\n![](b.md)"}</Markdown>
      </ContentRenderers>,
    );
    const [first, last] = container.querySelectorAll(
      "[data-slot=markdown-embed]",
    );
    expect(margins(first as Element)).toEqual(["0", "1rem"]);
    expect(margins(last as Element)).toEqual(["0", "0"]);
  });
});

describe("a fold", () => {
  it("turns its own marker as it opens, and no other's", () => {
    const at = drawnIn(
      {},
      "<details open>\n<summary>a</summary>\n\n<details>\n<summary>b</summary>\n\nc\n\n</details>\n\n</details>",
    );
    const fold = (el: Element) => partCascaded(el, "--markdown-fold");
    expect(fold(at("details"))).toBe("90deg");
    expect(fold(at("details details"))).toBe("0deg");
    expect(
      partCascaded(at("details > summary"), "rotate", { pseudo: "::before" }),
    ).toBe("var(--markdown-fold)");
  });
});

describe("the arrow on an external link", () => {
  const arrow = (el: Element, touch = false) =>
    partCascaded(el, "content", { pseudo: "::after", touch });

  it("follows a link to another site, and no other link nor a picture's", () => {
    const { container } = render(
      <Markdown plugins={[externalLinks({ origin: "https://app.example" })]}>
        {
          "[out](https://example.com/a) [in](/b) [![c](d.png)](https://example.com/e)"
        }
      </Markdown>,
    );
    const [out, inside, picture] = container.querySelectorAll("a");
    expect(arrow(out as Element)).toBe('"↗" / ""');
    expect(arrow(inside as Element)).toBeUndefined();
    expect(picture?.target).toBe("_blank");
    expect(arrow(picture as Element)).toBeUndefined();
  });

  it("stays off a Button, a Badge and a table row's link", () => {
    const at = drawnIn(
      {
        button: (
          <Button asChild>
            <a href="/b" target="_blank" rel="noopener">
              b
            </a>
          </Button>
        ),
        badge: (
          <Badge asChild>
            <a href="/c" target="_blank" rel="noopener">
              c
            </a>
          </Badge>
        ),
        row: (
          <TableRowLink href="/d" target="_blank">
            d
          </TableRowLink>
        ),
      },
      "[a](#button) [a](#badge) [a](#row)",
    );
    for (const href of ["/b", "/c", "/d"]) {
      const link = at(`a[href="${href}"]`);
      expect(arrow(link), href).toBeUndefined();
      // On touch a button's and a row link's is their hit area.
      expect(arrow(link, true) ?? '""', href).toBe('""');
    }
  });
});

describe("a component in a document", () => {
  const line = (el: Element, looks = {}) =>
    partCascaded(el, "text-decoration-line", looks) ??
    partCascaded(el, "text-decoration", looks);

  it("is a link's own look on a Button, a Badge, a TextLink and InlineCode", () => {
    const at = drawnIn(
      {
        button: (
          <Button asChild>
            <a href="/b">b</a>
          </Button>
        ),
        badge: (
          <Badge asChild>
            <a href="/c">c</a>
          </Badge>
        ),
        link: <TextLink href="/d">d</TextLink>,
        code: <InlineCode>e</InlineCode>,
      },
      "[a](/a) [a](#button) [a](#badge) [a](#link) [a](#code)",
    );
    expect(line(at('a[href="/a"]'))).toBe("underline");
    expect(line(at('a[href="/b"]'))).toBeUndefined();
    expect(line(at('a[href="/c"]'))).toBeUndefined();
    expect(partCascaded(at('a[href="/d"]'), "text-underline-offset")).toBe(
      "4px",
    );
    expect(partCascaded(at("code"), "font-size")).toBe(".875em");
  });

  it("underlines a chip that is a link or a button, but not one framed or inside a link", () => {
    const at = drawnIn(
      {
        link: <LinkChip href="/b">b</LinkChip>,
        framed: (
          <LinkChip href="/c" boxed>
            c
          </LinkChip>
        ),
        button: (
          <LinkChip asChild>
            <button type="button">d</button>
          </LinkChip>
        ),
        inside: (
          <a href="/e">
            <LinkChip asChild>
              <span id="chip">e</span>
            </LinkChip>
          </a>
        ),
      },
      "[a](#link) [a](#framed) [a](#button) [a](#inside)",
    );
    expect(line(at('a[href="/b"]'))).toBe("underline");
    expect(line(at("button"))).toBe("underline");
    expect(line(at("button"), { hover: true })).toBe("underline");
    expect(line(at('a[href="/c"]'))).toBe("none");
    expect(line(at("#chip"))).toBeUndefined();
  });

  it("is a Table as it is anywhere, beside a table the text writes", () => {
    const at = drawnIn(
      {
        table: (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>a</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow>
                <TableCell>b</TableCell>
              </TableRow>
              <TableRow>
                <TableCell>c</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        ),
      },
      "- [a](#table)\n\n| d |\n| - |\n| e |\n| f |",
    );
    const own = (selector: string) => at(`li ${selector}`);
    const text = (selector: string) =>
      at(`[data-slot=markdown] > table ${selector}`);
    const stripe = "tbody tr:nth-child(2)";
    expect(partCascaded(text("td"), "border")).toBe("1px solid var(--border)");
    expect(partCascaded(text(stripe), "background-color")).toBeDefined();
    expect(partCascaded(own("td"), "border")).toBeUndefined();
    expect(partCascaded(own("th"), "border")).toBeUndefined();
    expect(partCascaded(own(stripe), "background-color")).toBeUndefined();
    expect(partCascaded(own("table"), "display")).toBeUndefined();
    expect(partCascaded(own("table"), "width")).toBe("100%");
  });
});
