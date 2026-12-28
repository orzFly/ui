import { Avatar, AvatarFallback } from "@orz/ui/components/avatar";
import { Badge } from "@orz/ui/components/badge";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
} from "@orz/ui/components/breadcrumb";
import { Button } from "@orz/ui/components/button";
import { EmptyState } from "@orz/ui/components/empty-state";
import { Field } from "@orz/ui/components/field";
import {
  GroupDescription,
  GroupHeading,
} from "@orz/ui/components/group-heading";
import { InlineCode } from "@orz/ui/components/inline-code";
import { Input } from "@orz/ui/components/input";
import {
  LinkCard,
  LinkCardDescription,
  LinkCardTitle,
} from "@orz/ui/components/link-card";
import { LinkChip, LinkChipAction } from "@orz/ui/components/link-chip";
import { List, ListItem, ListLabel } from "@orz/ui/components/list";
import {
  NavList,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "@orz/ui/components/nav-list";
import {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardLink,
  PreviewCardPicture,
  PreviewCardTitle,
} from "@orz/ui/components/preview-card";
import { TabNav, TabNavLink } from "@orz/ui/components/tab-nav";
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
import { cls } from "@orz/ui/names";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
} from "@orz/ui-content";
import {
  AttachmentList,
  AttachmentViewerProvider,
  imageContent,
} from "@orz/ui-content/attachment";
import { MediaCompare } from "@orz/ui-content/compare";
import { cls as clsContent } from "@orz/ui-content/names";
import { render } from "@testing-library/react";
import { Fragment, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { matches, rulesOf } from "../../ui/test/cascade.ts";
import { compiledFile, partCascaded, partOf } from "../../ui/test/part-css.ts";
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
      // The root's own, `:is(:root *)` after it where it is a dark one's.
      !/^\.orz-markdown(:is\(:root \*\))?$/.test(selector) &&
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

/** What parts a block of a document from the next. */
const GAP = ".8125rem";

describe("the blocks' margins", () => {
  const margins = (el: Element) =>
    ["margin-top", "margin-bottom"].map((each) => partCascaded(el, each));

  it("part one block from the next, and none stands at the document's edges", () => {
    const at = drawnIn({}, "# a\n\nb\n\n## c\n\nd");
    expect(margins(at("h1"))).toEqual(["0", ".4375rem"]);
    expect(margins(at("h1 + p"))).toEqual(["0", GAP]);
    // Nearer the text it heads than the text before it.
    expect(margins(at("h2"))).toEqual(["1.25rem", ".4375rem"]);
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
    expect(margins(at("details"))).toEqual(["0", GAP]);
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
    expect(margins(first as Element)).toEqual(["0", GAP]);
    expect(margins(last as Element)).toEqual(["0", "0"]);
  });
});

describe("a document read from the right (UI-718)", () => {
  const from = (dir: string, source: string) => {
    document.body.dir = dir;
    return drawnIn({}, source);
  };
  afterEach(() => {
    document.body.removeAttribute("dir");
  });

  it("points a closed fold's arrow into its words, and an open one's down", () => {
    const folds =
      "<details open>\n<summary>ملف</summary>\n\n<details>\n<summary>ملف</summary>\n\nc\n\n</details>\n\n</details>";
    const fold = (el: Element) => partCascaded(el, "--orz-markdown-fold");
    const at = from("rtl", folds);
    expect(fold(at("details"))).toBe("90deg");
    expect(fold(at("details details"))).toBe("180deg");
  });

  it("points the mark of a link out of the site away from the link", () => {
    const at = from("ltr", "[ملف](https://example.com)");
    const link = at("a");
    link.setAttribute("target", "_blank");
    const mark = () => partCascaded(link, "scale", { pseudo: "::after" });
    expect(mark()).toBe("-1 1");
    // By the text it stands in, whichever way the page reads.
    const plain = from("rtl", "[a](https://example.com)")("a");
    plain.setAttribute("target", "_blank");
    expect(partCascaded(plain, "scale", { pseudo: "::after" })).toBeUndefined();
  });

  it("turns the arrow back from a footnote, but not one with a number after it", () => {
    const at = from("ltr", "a[^1] b[^2] c[^2]\n\n[^1]: ملف\n[^2]: ملف");
    const back = (li: number) => [
      ...at(`li:nth-child(${li})`).querySelectorAll("[data-footnote-backref]"),
    ];
    expect(back(1).map((el) => partCascaded(el, "scale"))).toEqual(["-1 1"]);
    expect(back(2).map((el) => partCascaded(el, "scale"))).toEqual([
      "-1 1",
      undefined,
    ]);
  });
});

describe("a list with tasks among its items (UI-716)", () => {
  /** An item's room before its words and before its marker, and its list's, in em. */
  const room = (item: Element) => {
    const em = (el: Element, property: string) =>
      Number.parseFloat(partCascaded(el, property) ?? "0");
    const list = em(item.parentElement as Element, "padding-left");
    const marker = list + em(item, "margin-left");
    return { marker, words: marker + em(item, "padding-left") };
  };
  /** A task's box and its margin, then the space the text begins with. */
  const TASK = 1.7;
  const SPACE = 0.28;
  const ORDINARY = 1.55;

  it("has an ordinary item's marker where any list has it, and its words in line with a task's", () => {
    const at = drawnIn({}, "- a\n- [ ] b\n  - c\n  - [x] d");
    for (const list of ["ul", "ul ul"]) {
      const plain = room(at(`${list} > li:not(.task-list-item)`));
      const task = room(at(`${list} > li.task-list-item`));
      expect(task).toEqual({ marker: 0, words: TASK });
      expect(plain.marker).toBe(ORDINARY);
      expect(plain.words).toBeCloseTo(TASK + SPACE);
    }
  });

  it("has the boxes in the numbers' room where only some items are numbered", () => {
    const at = drawnIn({}, "1. a\n2. [ ] b");
    expect(room(at("ol > li.task-list-item"))).toEqual({
      marker: 0,
      words: TASK,
    });
    expect(room(at("ol > li:not(.task-list-item)")).marker).toBe(ORDINARY);
  });

  it("leaves a list of tasks alone, and one of none, as they are", () => {
    const at = drawnIn({}, "- [ ] a\n\n1. [ ] b\n\n<!-- -->\n\n- c\n");
    expect(room(at("ul > li.task-list-item"))).toEqual({
      marker: 0,
      words: TASK,
    });
    expect(room(at("ol > li")).marker).toBe(ORDINARY);
    expect(room(at("ul:not(.contains-task-list) > li"))).toEqual({
      marker: ORDINARY,
      words: ORDINARY,
    });
  });

  it("gives every list its room on the side its text begins at", () => {
    const sided = LOOK.filter(
      ({ selector, properties }) =>
        /\b(ul|ol|li|input)\b|task-list/.test(selector) &&
        !selector.includes("::") &&
        properties.some((each) => /^(padding|margin)-(left|right)$/.test(each)),
    );
    expect(sided.map(({ selector }) => selector)).toEqual([]);
  });
});

describe("a fold", () => {
  it("turns its own marker as it opens, and no other's", () => {
    const at = drawnIn(
      {},
      "<details open>\n<summary>a</summary>\n\n<details>\n<summary>b</summary>\n\nc\n\n</details>\n\n</details>",
    );
    const fold = (el: Element) => partCascaded(el, "--orz-markdown-fold");
    expect(fold(at("details"))).toBe("90deg");
    expect(fold(at("details details"))).toBe("0deg");
    expect(
      partCascaded(at("details > summary"), "rotate", { pseudo: "::before" }),
    ).toBe("var(--orz-markdown-fold)");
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

  it("stays off a Button, a Badge, a table row's link and a LinkChip's action", () => {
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
        chip: (
          <LinkChip
            href="/e"
            action={
              <LinkChipAction asChild aria-label="Open in a new tab">
                <a href="/f" target="_blank" rel="noopener">
                  f
                </a>
              </LinkChipAction>
            }
          >
            e
          </LinkChip>
        ),
      },
      "[a](#button) [a](#badge) [a](#row) [a](#chip)",
    );
    expect(line(at('a[href="/f"]'))).toBe("none");
    for (const href of ["/b", "/c", "/d", "/f"]) {
      const link = at(`a[href="${href}"]`);
      expect(arrow(link), href).toBeUndefined();
      // On touch a button's and a row link's is their hit area.
      expect(arrow(link, true) ?? '""', href).toBe('""');
    }
  });
});

const line = (el: Element, looks = {}) =>
  partCascaded(el, "text-decoration-line", looks);

describe("a component in a document", () => {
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
      "3px",
    );
    expect(partCascaded(at("code"), "font-size")).toBe(".875em");
  });

  it("has no line under a chip, as it has none anywhere, inside a link either", () => {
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
    for (const chip of ['a[href="/b"]', 'a[href="/c"]', "button", "#chip"]) {
      expect(line(at(chip)), chip).toBe("none");
      expect(line(at(chip), { hover: true }), chip).toBe("none");
    }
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
    // The text's own is drawn as one: a block a row on a groove, the outer corners the rows' ends.
    expect(
      partCascaded(at("[data-slot=markdown] > table"), "background-color"),
    ).toBe("var(--orz-color-groove)");
    expect(partCascaded(text("td"), "background-color")).toBe(
      "var(--orz-card)",
    );
    const [top, end] = ["--orz-markdown-row-top", "--orz-markdown-row-end"];
    expect(partCascaded(text("tbody tr:first-child"), top)).toBeDefined();
    expect(partCascaded(text("tbody tr:last-child"), end)).toBeDefined();
    // And a Table keeps its own look, whose rows bring their own ground.
    expect(partCascaded(own("td"), "background-color")).toBe(
      "var(--orz-table-row)",
    );
    expect(partCascaded(own("tbody tr:first-child"), top)).toBeUndefined();
    expect(partCascaded(own("tbody tr:last-child"), end)).toBeUndefined();
    expect(partCascaded(own("th"), "background-color")).toBeUndefined();
    expect(partCascaded(own("table"), "display")).toBeUndefined();
    expect(partCascaded(own("table"), "width")).toBe("100%");
  });
});

/** What a document's rules set on a tag, and a component's own look has to answer for. */
const REDRAWN = [
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "list-style-type",
  "text-decoration-line",
  "font-size",
  "font-weight",
  "line-height",
];

/**
 * Each `@orz/ui` component whose markup, or the element its `asChild` is written for, is a tag a
 * document styles. Every link leaves the site, for the arrow. The headings given as `asChild` are
 * an `h2`, which a document draws the most on. A Board, a Tree and a QueryBox draw their rows from
 * data and a layout that is not here, so theirs are the parts on the tags they stand on, as are
 * the messages of a player and of a file it cannot play. `@orz/ui-content`'s come after.
 */
const PICTURE = {
  kind: "file",
  name: "a.png",
  mime: "image/png",
  url: "https://example.com/a.png",
} as const;
const PICTURES = [imageContent()];

const ON_A_TAG: Record<string, ReactNode> = {
  Avatar: (
    <Avatar asChild aria-label="alice">
      <a href="https://example.com/alice" target="_blank" rel="noopener">
        <AvatarFallback>AL</AvatarFallback>
      </a>
    </Avatar>
  ),
  Badge: (
    <Badge asChild>
      <a href="https://example.com/badge" target="_blank" rel="noopener">
        a
      </a>
    </Badge>
  ),
  Board: (
    <div className={cls("orz-board-column")}>
      <h2 className={cls("orz-board-column-title")}>a</h2>
      <ul className={cls("orz-board-cards")}>
        <li className={cls("orz-board-card")}>
          <a
            href="https://example.com/card"
            target="_blank"
            className={cls("orz-board-card-link")}
            rel="noopener"
          >
            b
          </a>
        </li>
        <li className={cls("orz-board-placeholder")} />
        <li className={cls("orz-board-column-empty")}>c</li>
        <li>d</li>
      </ul>
    </div>
  ),
  Breadcrumb: (
    <>
      {[false, true].map((flush) => (
        <Breadcrumb key={String(flush)} flush={flush} aria-label={`${flush}`}>
          <BreadcrumbItem>
            <BreadcrumbLink href="https://example.com/a" target="_blank">
              a
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbItem>
            <BreadcrumbPage asChild>
              <h1>b</h1>
            </BreadcrumbPage>
          </BreadcrumbItem>
        </Breadcrumb>
      ))}
    </>
  ),
  Button: (
    <Button asChild>
      <a href="https://example.com/button" target="_blank" rel="noopener">
        a
      </a>
    </Button>
  ),
  EmptyState: (
    <>
      <EmptyState title="a">b</EmptyState>
      <EmptyState orientation="horizontal" title="c">
        d
      </EmptyState>
    </>
  ),
  Field: (
    <Field label="a" description="b" error="c">
      <Input />
    </Field>
  ),
  GroupHeading: (
    <>
      <GroupHeading asChild>
        <h2>a</h2>
      </GroupHeading>
      <GroupDescription>b</GroupDescription>
    </>
  ),
  InlineCode: <InlineCode>a</InlineCode>,
  LinkCard: (
    <>
      {(["card", "tile", "row"] as const).map((variant) => (
        <LinkCard
          key={variant}
          variant={variant}
          href="https://example.com/card"
          target="_blank"
        >
          <LinkCardTitle>a</LinkCardTitle>
          <LinkCardDescription>b</LinkCardDescription>
        </LinkCard>
      ))}
    </>
  ),
  List: (
    <>
      <ListLabel>a</ListLabel>
      <List variant="collection" asChild>
        <ul>
          <ListItem asChild>
            <li>b</li>
          </ListItem>
          <ListItem asChild>
            <li>c</li>
          </ListItem>
        </ul>
      </List>
      <List variant="listbox">
        <ul>
          <li>
            <ListItem>e</ListItem>
          </li>
          <li>
            <ListItem>f</ListItem>
          </li>
        </ul>
      </List>
      <List variant="menu">
        <ListItem asChild>
          <a href="https://example.com/row" target="_blank" rel="noopener">
            d
          </a>
        </ListItem>
      </List>
    </>
  ),
  NavList: (
    <>
      <NavListHeading asChild>
        <h2>
          <a href="https://example.com/heading" target="_blank" rel="noopener">
            a
          </a>
        </h2>
      </NavListHeading>
      {(["rows", "rail"] as const).map((variant) => (
        <NavList key={variant} variant={variant}>
          <NavListItem>
            <NavListLink href="https://example.com/b" target="_blank">
              b
            </NavListLink>
          </NavListItem>
          <NavListGroup asChild>
            <NavListItem>
              <NavListGroupRow>
                <NavListLink href="https://example.com/c" target="_blank">
                  c
                </NavListLink>
                <NavListGroupToggle />
              </NavListGroupRow>
              <NavListGroupContent>
                <NavList variant={variant}>
                  <NavListItem>
                    <NavListLink href="https://example.com/d" target="_blank">
                      d
                    </NavListLink>
                  </NavListItem>
                </NavList>
              </NavListGroupContent>
            </NavListItem>
          </NavListGroup>
        </NavList>
      ))}
    </>
  ),
  PreviewCard: (
    <PreviewCard>
      <PreviewCardPicture>
        <img src="a.png" alt="" />
      </PreviewCardPicture>
      <PreviewCardTitle asChild>
        <h2>
          <PreviewCardLink href="https://example.com/b" target="_blank">
            b
          </PreviewCardLink>
        </h2>
      </PreviewCardTitle>
      <PreviewCardDescription>c</PreviewCardDescription>
    </PreviewCard>
  ),
  QueryBox: (
    <div className={cls("orz-query-box-panel")}>
      <a
        href="https://example.com/option"
        target="_blank"
        className={cls("orz-query-box-option")}
        rel="noopener"
      >
        a
      </a>
    </div>
  ),
  Reorder: (
    <div className={cls("orz-reorder-group")}>
      <ul>
        <li className={cls("orz-reorder-item")}>a</li>
        <li className={cls("orz-reorder-item")}>b</li>
      </ul>
    </div>
  ),
  Table: (
    <Table variant="prose">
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
          <TableCell>
            <TableRowLink href="https://example.com/c" target="_blank">
              c
            </TableRowLink>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  ),
  TabNav: (
    <TabNav aria-label="a">
      <TabNavLink href="https://example.com/b" target="_blank" current>
        b
      </TabNavLink>
      <TabNavLink href="https://example.com/c" target="_blank">
        c
      </TabNavLink>
    </TabNav>
  ),
  TextLink: <TextLink href="/a">a</TextLink>,
  AttachmentList: (
    <AttachmentList
      thumbnails
      items={[
        { ...PICTURE, key: 1 },
        { ...PICTURE, key: 2, name: "b.zip", mime: "application/zip" },
        { ...PICTURE, key: 3, name: "c.zip", mime: "application/zip" },
      ]}
    />
  ),
  "a picture's link": (
    <ContentRenderers renderers={PICTURES}>
      <AttachmentViewerProvider>
        <Content source={PICTURE} placement="document" />
      </AttachmentViewerProvider>
    </ContentRenderers>
  ),
  "a player's message": (
    <>
      <p className={clsContent("orz-media-error")}>a</p>
      <p className={clsContent("orz-attachment-viewer-unplayable")}>b</p>
    </>
  ),
  "what is said over a page": (
    <p className={clsContent("orz-attachment-viewer-page-note")}>a</p>
  ),
  Tree: (
    <div className={cls("orz-tree-row")}>
      <a
        href="https://example.com/item"
        target="_blank"
        className={cls("orz-tree-item")}
        rel="noopener"
      >
        a
      </a>
    </div>
  ),
};

describe("a component on a tag the document styles", () => {
  /**
   * What the page's reset gives a property nothing else sets on the element: no space and no
   * marker or line of its own, and the type of the text round it.
   */
  const reset = (property: string) =>
    /^(margin|padding)-/.test(property)
      ? "0"
      : /^(list-style-type|text-decoration-line)$/.test(property)
        ? "none"
        : "inherit";

  /** What the cascade gives each of the component's elements, by its place and property. */
  function read(children: ReactNode, inside: boolean) {
    const plugin: MarkdownPlugin = {
      name: "component",
      components: { p: () => children },
    };
    // In a quote rather than at the document's edges, where the margins are cleared.
    const { container, unmount } = render(
      inside ? <Markdown plugins={[plugin]}>{"> x"}</Markdown> : children,
    );
    const root = inside ? container.querySelector("blockquote") : container;
    const found = [...(root as Element).querySelectorAll("*")].map((el, i) => {
      // Outside a document nothing but the reset draws what stands in no part.
      const drawnBy = (name: string, pseudo?: "::after") =>
        partOf(el) === null ? undefined : partCascaded(el, name, { pseudo });
      const values = REDRAWN.map((name) => [
        name,
        drawnBy(name) ?? reset(name),
      ]);
      return [
        `${i} ${el.localName}.${el.classList[0] ?? ""}`,
        {
          ...Object.fromEntries(values),
          "::after content": drawnBy("content", "::after"),
        },
      ];
    });
    unmount();
    return Object.fromEntries(found);
  }

  it.each(Object.entries(ON_A_TAG))(
    "%s draws as it does outside one",
    (name, component) => {
      const outside = read(component, false);
      expect(Object.keys(outside)).not.toEqual([]);
      const inside = read(component, true);
      // A plugin draws the document's own tables with it, so the gap to the next block is the
      // document's, as under a table the text writes.
      if (name === "Table") {
        const table = Object.keys(inside).find((key) =>
          key.includes(" table."),
        );
        const own = inside[table ?? ""];
        expect(own?.["margin-bottom"]).toBe(GAP);
        if (own) own["margin-bottom"] = "0";
      }
      expect(inside).toEqual(outside);
    },
  );

  // A document holds a picture to its column and to its own shape; a comparison draws both of its
  // own at one scale.
  it("fills a comparison's boxes with its pictures, as outside one", () => {
    const side = (label: string) => ({
      label,
      size: { width: 720, height: 400 },
      content: <img src={`/${label}.png`} alt={label} />,
    });
    const compare = (mode: "2up" | "swipe") => (
      <MediaCompare before={side("a")} after={side("b")} mode={mode} />
    );
    const at = drawnIn(
      { sides: compare("2up"), stage: compare("swipe") },
      "[a](#sides) [a](#stage) ![c](/c.png)",
    );
    expect(partCascaded(at('img[alt="c"]'), "max-width")).toBe("100%");
    for (const box of ["box", "picture"]) {
      const img = at(`[data-slot=compare-${box}] > img`);
      expect(partCascaded(img, "width"), box).toBe("100%");
      expect(partCascaded(img, "max-width"), box).toBe("none");
      expect(partCascaded(img, "height"), box).toBe(
        "var(--orz-compare-picture-height)",
      );
    }
  });

  // The offset is a document's too, and shows only once a line is drawn.
  it("draws its own underline under the pointer, no nearer the words than elsewhere", () => {
    const at = drawnIn(
      {
        tile: (
          <LinkCard variant="tile" href="/a">
            <LinkCardTitle>a</LinkCardTitle>
          </LinkCard>
        ),
        preview: (
          <PreviewCard>
            <PreviewCardLink href="/b">b</PreviewCardLink>
          </PreviewCard>
        ),
        card: (
          <span className={cls("orz-board-card")}>
            <a href="/c" className={cls("orz-board-card-link")}>
              c
            </a>
          </span>
        ),
      },
      "[a](#tile) [a](#preview) [a](#card)",
    );
    const underlined = [
      ["/a", at('a[href="/a"] > span'), "auto"],
      ["/b", at('a[href="/b"]'), "3px"],
      ["/c", at('a[href="/c"]'), "3px"],
    ] as const;
    for (const [href, el, offset] of underlined) {
      expect(line(el) ?? "none", href).toBe("none");
      expect(line(el, { hover: true }), href).toBe("underline");
      expect(
        partCascaded(at(`a[href="${href}"]`), "text-underline-offset"),
        href,
      ).toBe(offset);
    }
  });

  // Read apart from the rest: the document sets it as a shorthand, `border-bottom`.
  it("draws no rule of the document's under its heading", () => {
    const plugin: MarkdownPlugin = {
      name: "components",
      components: {
        p: () =>
          Object.entries(ON_A_TAG).map(([name, component]) => (
            <Fragment key={name}>{component}</Fragment>
          )),
      },
    };
    const { container } = render(<Markdown plugins={[plugin]}>x</Markdown>);
    const headings = [...container.querySelectorAll("h1, h2")];
    expect(headings.length).toBeGreaterThan(5);
    for (const heading of headings)
      expect(
        partCascaded(heading, "border-bottom-width"),
        heading.className,
      ).toBe("0");
  });
});
