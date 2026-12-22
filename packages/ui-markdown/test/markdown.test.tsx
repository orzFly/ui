import { type ContentRenderer, ContentRenderers } from "@orz/ui-content";
import { act, render } from "@testing-library/react";
import type { Root as HastRoot } from "hast";
import type { Root as MdastRoot } from "mdast";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Markdown, type MarkdownPlugin } from "../src/index.ts";
import { rehypeSourceLines } from "../src/lib/rehype-source-lines.ts";
import { cls, sel } from "../src/names.ts";

const BODY = sel("orz-markdown");
const FENCE = sel("orz-markdown-fence");

const lines: MarkdownPlugin = {
  name: "lines",
  rehypePlugins: [rehypeSourceLines],
};
const LINES = [lines];

function wrapH2(name: string): MarkdownPlugin {
  return {
    name,
    components: {
      h2: ({ Next, ...props }) => (
        <section data-wrap={name}>
          <Next {...props} />
        </section>
      ),
    },
  };
}

function wrapFence(name: string): MarkdownPlugin {
  return {
    name,
    fence: ({ Next, ...props }) => (
      <div data-fence={name} data-lang={props.lang ?? ""}>
        <Next {...props} />
      </div>
    ),
  };
}

describe("plugin order", () => {
  it("makes the first plugin's element wrapper outermost", () => {
    const plugins = [wrapH2("a"), wrapH2("b")];
    const { container } = render(
      <Markdown plugins={plugins}>{"## Title"}</Markdown>,
    );
    const outer = container.querySelector(`${BODY} > section`);
    expect(outer?.getAttribute("data-wrap")).toBe("a");
    expect(
      outer?.querySelector(":scope > section")?.getAttribute("data-wrap"),
    ).toBe("b");
    expect(outer?.querySelector(":scope > section > h2")?.textContent).toBe(
      "Title",
    );
  });

  it("strips node off the plain element at the bottom of the chain", () => {
    const plugins = [wrapH2("a")];
    const { container } = render(
      <Markdown plugins={plugins}>{"## Title"}</Markdown>,
    );
    expect(container.querySelector("h2")?.hasAttribute("node")).toBe(false);
  });

  it("makes the first plugin's fence wrapper outermost, the registry innermost", () => {
    const plugins = [wrapFence("a"), wrapFence("b")];
    const { container } = render(
      <Markdown plugins={plugins}>{"```ts\nlet a = 1;\n```"}</Markdown>,
    );
    const outer = container.querySelector(`${FENCE} > [data-fence]`);
    expect(outer?.getAttribute("data-fence")).toBe("a");
    expect(outer?.getAttribute("data-lang")).toBe("ts");
    const inner = outer?.querySelector(":scope > [data-fence]");
    expect(inner?.getAttribute("data-fence")).toBe("b");
    expect(inner?.querySelector(":scope > pre > code")?.textContent).toBe(
      "let a = 1;",
    );
  });

  it("hands a plugin's element wrapper the hast node", () => {
    const seen: string[] = [];
    const plugins: MarkdownPlugin[] = [
      {
        name: "probe",
        components: {
          a: ({ Next, node, ...props }) => {
            seen.push(node?.tagName ?? "none");
            return <Next {...props} />;
          },
        },
      },
    ];
    render(<Markdown plugins={plugins}>{"[x](https://example.com)"}</Markdown>);
    expect(seen).toContain("a");
  });
});

describe("plugin passes", () => {
  it("runs a remark pass after the frontmatter table is built", () => {
    const types: string[] = [];
    const plugins: MarkdownPlugin[] = [
      {
        name: "probe",
        remarkPlugins: [
          () => (tree: MdastRoot) => {
            for (const child of tree.children) types.push(child.type);
          },
        ],
      },
    ];
    render(
      <Markdown plugins={plugins}>{"---\ntitle: A\n---\n\nBody."}</Markdown>,
    );
    expect(types).toContain("frontmatter");
  });

  it("runs a rehype pass after the folds are built", () => {
    const tags: string[] = [];
    const plugins: MarkdownPlugin[] = [
      {
        name: "probe",
        rehypePlugins: [
          () => (tree: HastRoot) => {
            for (const child of tree.children) {
              if (child.type === "element") tags.push(child.tagName);
            }
          },
        ],
      },
    ];
    render(
      <Markdown plugins={plugins}>
        {"<details>\n<summary>More</summary>\n\nInside.\n\n</details>"}
      </Markdown>,
    );
    expect(tags).toContain("details");
  });

  it("runs a rehype pass after the headings have moved to headingLevel", () => {
    const tags: string[] = [];
    const plugins: MarkdownPlugin[] = [
      {
        name: "probe",
        rehypePlugins: [
          () => (tree: HastRoot) => {
            for (const child of tree.children) {
              if (child.type === "element") tags.push(child.tagName);
            }
          },
        ],
      },
    ];
    render(
      <Markdown plugins={plugins} headingLevel={2}>
        {"# Title"}
      </Markdown>,
    );
    expect(tags).toEqual(["h2"]);
  });

  it("runs the final passes after every plugin's own, each in list order", () => {
    const ran: string[] = [];
    const pass = (name: string) => () => () => {
      ran.push(name);
    };
    const plugins: MarkdownPlugin[] = [
      {
        name: "a",
        rehypePlugins: [pass("a")],
        finalRehypePlugins: [pass("a final")],
      },
      {
        name: "b",
        rehypePlugins: [pass("b")],
        finalRehypePlugins: [pass("b final")],
      },
    ];
    render(<Markdown plugins={plugins}>{"Body."}</Markdown>);
    expect(ran).toEqual(["a", "b", "a final", "b final"]);
  });
});

describe("heading levels", () => {
  const ALL = "# 1\n\n## 2\n\n### 3\n\n#### 4\n\n##### 5\n\n###### 6";
  const levels = (container: HTMLElement) =>
    [...container.querySelectorAll("h1, h2, h3, h4, h5, h6")].map(
      (heading) => `${heading.tagName.toLowerCase()} ${heading.textContent}`,
    );

  it("draws each heading at the level it is written at by default", () => {
    const { container } = render(<Markdown>{ALL}</Markdown>);
    expect(levels(container)).toEqual([
      "h1 1",
      "h2 2",
      "h3 3",
      "h4 4",
      "h5 5",
      "h6 6",
    ]);
  });

  it("draws # at headingLevel and the rest after it, stopping at h6", () => {
    const { container } = render(<Markdown headingLevel={3}>{ALL}</Markdown>);
    expect(levels(container)).toEqual([
      "h3 1",
      "h4 2",
      "h5 3",
      "h6 4",
      "h6 5",
      "h6 6",
    ]);
  });

  it("holds a headingLevel outside 1 to 6 to the nearest end", () => {
    const low = render(<Markdown headingLevel={0}>{"# a"}</Markdown>);
    expect(levels(low.container)).toEqual(["h1 a"]);
    const high = render(<Markdown headingLevel={9}>{"# b"}</Markdown>);
    expect(levels(high.container)).toEqual(["h6 b"]);
    const none = render(<Markdown headingLevel={Number.NaN}>{"# c"}</Markdown>);
    expect(levels(none.container)).toEqual(["h1 c"]);
  });

  it("starts a <Markdown> inside another a level below it", () => {
    const nest: MarkdownPlugin = {
      name: "nest",
      components: {
        blockquote: () => <Markdown>{"# Inner\n\n## Inner part"}</Markdown>,
      },
    };
    const { container } = render(
      <Markdown plugins={[nest]} headingLevel={2}>
        {"# Outer\n\n> quoted"}
      </Markdown>,
    );
    expect(levels(container)).toEqual([
      "h2 Outer",
      "h3 Inner",
      "h4 Inner part",
    ]);
  });

  it("hands a heading to the plugin wrapping the level it is drawn at", () => {
    const { container } = render(
      <Markdown plugins={[wrapH2("outer")]} headingLevel={2}>
        {"# Title"}
      </Markdown>,
    );
    expect(
      container.querySelector("[data-wrap='outer'] > h2")?.textContent,
    ).toBe("Title");
  });
});

describe("fences", () => {
  const fenceOf = (container: HTMLElement) => container.querySelector(FENCE);

  it("stamps a fenced block from its opening marker, contents one line in", () => {
    const { container } = render(
      <Markdown plugins={LINES}>{"Intro.\n\n```ts\na\nb\n```"}</Markdown>,
    );
    const fence = fenceOf(container);
    expect(fence?.getAttribute("data-loc")).toBe("3-6");
    expect(fence?.getAttribute("data-loc-content-start")).toBe("4");
  });

  it("stamps an indented block with its contents on its first line", () => {
    const { container } = render(
      <Markdown plugins={LINES}>{"Intro.\n\n    a\n    b"}</Markdown>,
    );
    const fence = fenceOf(container);
    expect(fence?.getAttribute("data-loc")).toBe("3-4");
    expect(fence?.getAttribute("data-loc-content-start")).toBe("3");
  });

  it("stamps a fence inside a blockquote from the line count", () => {
    const { container } = render(
      <Markdown plugins={LINES}>{"> ```ts\n> a\n> ```"}</Markdown>,
    );
    const fence = fenceOf(container);
    expect(fence?.getAttribute("data-loc")).toBe("1-3");
    expect(fence?.getAttribute("data-loc-content-start")).toBe("2");
  });

  it("carries the <pre>'s classes over to the wrapper", () => {
    const plugins: MarkdownPlugin[] = [
      {
        name: "mark",
        rehypePlugins: [
          () => (tree: HastRoot) => {
            for (const child of tree.children) {
              if (child.type === "element" && child.tagName === "pre") {
                child.properties.className = ["changed"];
              }
            }
          },
        ],
      },
    ];
    const { container } = render(
      <Markdown plugins={plugins}>{"```\nx\n```"}</Markdown>,
    );
    expect(fenceOf(container)?.className).toBe(
      `${cls("orz-markdown-fence")} changed`,
    );
  });

  it("falls back to <pre><code> with no renderer registered", () => {
    const { container } = render(
      <Markdown>{"```ts\nlet a = 1;\n```"}</Markdown>,
    );
    const code = container.querySelector(`${FENCE} > pre > code`);
    expect(code?.textContent).toBe("let a = 1;");
    expect(code?.className).toBe("language-ts");
  });

  it("hands a fence to a registered renderer, language and all", () => {
    const echo: ContentRenderer = {
      name: "echo",
      accepts: (source) => source.kind === "inline",
      Component: ({ source }) =>
        source.kind === "inline" ? (
          <output data-lang={source.lang ?? ""}>{source.text}</output>
        ) : null,
    };
    const renderers = [echo];
    const { container } = render(
      <ContentRenderers renderers={renderers}>
        <Markdown>{"```Mermaid\ngraph\n```\n\n    indented"}</Markdown>
      </ContentRenderers>,
    );
    const drawn = [...container.querySelectorAll(`${FENCE} > output`)];
    expect(drawn.map((el) => el.getAttribute("data-lang"))).toEqual([
      "Mermaid",
      "",
    ]);
    expect(drawn.map((el) => el.textContent)).toEqual(["graph", "indented"]);
  });

  describe("a fence's info string and collapsing", () => {
    const echo: ContentRenderer = {
      name: "echo",
      accepts: (source) => source.kind === "inline",
      Component: ({ source }) =>
        source.kind === "inline" ? (
          <output
            data-title={source.title ?? ""}
            data-collapse={String(source.collapse)}
          >
            {source.text}
          </output>
        ) : null,
    };
    const renderers = [echo];
    const drawn = (container: HTMLElement) => [
      ...container.querySelectorAll<HTMLElement>(`${FENCE} output`),
    ];

    it.each([
      ["```yaml compose.yaml", "compose.yaml"],
      ['```yaml title="compose.yaml" {1,3}', "compose.yaml"],
      ["```yaml {1,3}", ""],
      ["```yaml", ""],
    ])("names %s as %j", (opening, title) => {
      const { container } = render(
        <ContentRenderers renderers={renderers}>
          <Markdown>{`${opening}\na: 1\n\`\`\``}</Markdown>
        </ContentRenderers>,
      );
      expect(drawn(container)[0]?.dataset.title).toBe(title);
    });

    it("hands a plugin the info string after the language", () => {
      const seen: (string | undefined)[] = [];
      const plugins: MarkdownPlugin[] = [
        {
          name: "meta",
          fence: ({ Next, ...props }) => {
            seen.push(props.meta);
            return <Next {...props} />;
          },
        },
      ];
      render(
        <Markdown plugins={plugins}>
          {'```ts title="x.ts" {1}\na\n```\n\n```ts\nb\n```'}
        </Markdown>,
      );
      expect(seen).toEqual(['title="x.ts" {1}', undefined]);
    });

    it("lets a long fence collapse unless told not to, and an embed follows its host", () => {
      function Embed() {
        return <Markdown>{"```\ninner\n```"}</Markdown>;
      }
      const host: MarkdownPlugin = {
        name: "embed",
        components: {
          p: ({ Next, ...props }) =>
            props.children === "embed" ? <Embed /> : <Next {...props} />,
        },
      };
      const plugins = [host];
      const { container, rerender } = render(
        <ContentRenderers renderers={renderers}>
          <Markdown plugins={plugins}>{"```\nouter\n```\n\nembed"}</Markdown>
        </ContentRenderers>,
      );
      expect(drawn(container).map((el) => el.dataset.collapse)).toEqual([
        "true",
        "true",
      ]);
      rerender(
        <ContentRenderers renderers={renderers}>
          <Markdown plugins={plugins} collapseLongFences={false}>
            {"```\nouter\n```\n\nembed"}
          </Markdown>
        </ContentRenderers>,
      );
      expect(drawn(container).map((el) => el.dataset.collapse)).toEqual([
        "false",
        "false",
      ]);
    });
  });

  it("leaves a <pre> that is not a plain fence as it is", () => {
    const plugins: MarkdownPlugin[] = [
      {
        name: "bare-pre",
        rehypePlugins: [
          () => (tree: HastRoot) => {
            tree.children.push({
              type: "element",
              tagName: "pre",
              properties: {},
              children: [{ type: "text", value: "bare" }],
            });
          },
        ],
      },
    ];
    const { container } = render(<Markdown plugins={plugins}>{"x"}</Markdown>);
    expect(container.querySelector(FENCE)).toBeNull();
    expect(container.querySelector(`${BODY} > pre`)?.textContent).toBe("bare");
  });
});

describe("breaks (UI-233)", () => {
  it("draws a single newline as a space, and as a line break under breaks", () => {
    const plain = render(<Markdown>{"a\nb"}</Markdown>).container;
    expect(plain.querySelector("p br")).toBeNull();
    expect(plain.querySelector("p")?.textContent).toBe("a\nb");
    const broken = render(<Markdown breaks>{"a\nb"}</Markdown>).container;
    expect(broken.querySelectorAll("p br")).toHaveLength(1);
  });

  it.each([false, true])(
    "keeps a hard break one break (breaks %s)",
    (breaks) => {
      const { container } = render(
        <Markdown breaks={breaks}>{"a  \nb\\\nc"}</Markdown>,
      );
      expect(container.querySelectorAll("p br")).toHaveLength(2);
    },
  );

  it("leaves code alone", () => {
    const { container } = render(
      <Markdown breaks>{"`a\nb`\n\n```\nc\nd\n```"}</Markdown>,
    );
    expect(container.querySelector("br")).toBeNull();
  });

  it("does not reach a <Markdown> inside it", () => {
    const nested: MarkdownPlugin = {
      name: "nested",
      components: {
        p: ({ Next, ...props }) =>
          props.children === "nest" ? (
            <Markdown>{"c\nd"}</Markdown>
          ) : (
            <Next {...props} />
          ),
      },
    };
    const { container } = render(
      <Markdown plugins={[nested]} breaks>
        {"a\nb\n\nnest"}
      </Markdown>,
    );
    const [outer, inner] = container.querySelectorAll("p");
    expect(outer?.querySelectorAll("br")).toHaveLength(1);
    expect(inner?.textContent).toBe("c\nd");
  });
});

describe("the root", () => {
  it("adds className to .orz-markdown and forwards ref", () => {
    let node: HTMLDivElement | null = null;
    const { container } = render(
      <Markdown
        className="prose-tight"
        ref={(el) => {
          node = el;
        }}
      >
        {"x"}
      </Markdown>,
    );
    const root = container.querySelector(BODY);
    expect(root?.className).toBe(`${cls("orz-markdown")} prose-tight`);
    expect(node).toBe(root);
  });
});

describe("identity (T-60)", () => {
  it("keeps the same text node when the parent re-renders with the same plugins", () => {
    const plugins = [wrapH2("a"), wrapFence("f")];
    const tree = (label: string) => (
      <div>
        <span>{label}</span>
        <Markdown plugins={plugins}>
          {"## Title\n\nSome *text*.\n\n```\ncode\n```"}
        </Markdown>
      </div>
    );
    const { container, rerender } = render(tree("one"));
    const textOf = () => ({
      heading: container.querySelector("h2")?.firstChild,
      paragraph: container.querySelector("p")?.firstChild,
      fence: container.querySelector(`${FENCE} code`)?.firstChild,
    });
    const before = textOf();
    expect(before.heading?.nodeType).toBe(Node.TEXT_NODE);
    rerender(tree("two"));
    const after = textOf();
    expect(after.heading).toBe(before.heading);
    expect(after.paragraph).toBe(before.paragraph);
    expect(after.fence).toBe(before.fence);
  });

  describe("a plugin rebuilt around the same wrappers (UI-236)", () => {
    const h2: NonNullable<MarkdownPlugin["components"]>["h2"] = ({
      Next,
      ...props
    }) => (
      <section>
        <Next {...props} />
      </section>
    );
    const p: NonNullable<MarkdownPlugin["components"]>["p"] = ({
      Next,
      ...props
    }) => <Next {...props} />;
    const fence: MarkdownPlugin["fence"] = ({ Next, ...props }) => (
      <Next {...props} />
    );
    /** The plugin a host rebuilds as its data changes: new passes, the same wrappers. */
    const pass = (value: string): MarkdownPlugin => ({
      name: "pass",
      rehypePlugins: [
        () => (tree: HastRoot) => {
          for (const child of tree.children) {
            if (child.type === "element" && child.tagName === "p") {
              child.properties.dataPass = value;
            }
          }
        },
      ],
      components: { h2, p },
      fence,
    });
    const SOURCE = "## Title\n\nSome *text*.\n\n```\ncode\n```";
    const nodesOf = (container: HTMLElement) => ({
      heading: container.querySelector("h2")?.firstChild,
      paragraph: container.querySelector("p"),
      fence: container.querySelector(`${FENCE} code`)?.firstChild,
    });

    it("keeps every element mounted and runs the new passes", () => {
      const { container, rerender } = render(
        <Markdown plugins={[pass("one"), wrapH2("a")]}>{SOURCE}</Markdown>,
      );
      const before = nodesOf(container);
      expect(before.paragraph?.dataset.pass).toBe("one");
      rerender(
        <Markdown plugins={[pass("two"), wrapH2("a")]}>{SOURCE}</Markdown>,
      );
      const after = nodesOf(container);
      expect(after.paragraph).toBe(before.paragraph);
      expect(after.paragraph?.dataset.pass).toBe("two");
      expect(after.fence).toBe(before.fence);
      // wrapH2 builds a new wrapper on every call, so the headings remount.
      expect(after.heading).not.toBe(before.heading);
    });
  });
});

describe("re-rendering", () => {
  it("does not parse again when nothing it was handed changed", () => {
    let parses = 0;
    const counting: MarkdownPlugin = {
      name: "counting",
      remarkPlugins: [
        () => () => {
          parses++;
        },
      ],
    };
    const plugins = [counting];
    let rerender!: () => void;
    let retext!: () => void;
    function Host() {
      const [, setTick] = useState(0);
      const [text, setText] = useState("# One");
      rerender = () => setTick((tick) => tick + 1);
      retext = () => setText("# Two");
      return <Markdown plugins={plugins}>{text}</Markdown>;
    }
    const { container } = render(<Host />);
    expect(parses).toBe(1);
    act(() => rerender());
    expect(parses).toBe(1);
    act(() => retext());
    expect(parses).toBe(2);
    expect(container.textContent).toBe("Two");
  });
});
