import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
} from "@orz/ui-content";
import {
  AttachmentLinkDownload,
  AttachmentViewerProvider,
  imageContent,
} from "@orz/ui-content/attachment";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  Markdown,
  type MarkdownPlugin,
  markdownContent,
  markdownEmbeds,
} from "../src/index.ts";
import { sel } from "../src/names.ts";

const BODY = sel("orz-markdown");
const PARAGRAPH = sel("orz-markdown-paragraph");
const EMBED = sel("orz-markdown-embed");

/** In-memory documents, addressed as `files/<name>`: react-markdown refuses a `file:` URL. */
const FILES: Record<string, string> = {
  "outer.md": "Outer body.\n\n![inner](files/inner.md)",
  "inner.md": "Inner body.\n\n![deepest](files/deepest.md)",
  "deepest.md": "Deepest body.",
  "titled.md": "# Embedded\n\n## Embedded part",
  "lines.md": "First line\nsecond line",
};

const loaders = new Map(
  Object.entries(FILES).map(([name, text]) => [name, async () => text]),
);

function resolve(href: string): ContentSource | null {
  if (!href.startsWith("files/")) return null;
  const name = href.slice("files/".length);
  return { kind: "file", name, url: `/files/${name}`, load: loaders.get(name) };
}

/** Marks every paragraph, so a test can tell the host's plugins reached a nested document. */
const marker: MarkdownPlugin = {
  name: "marker",
  components: {
    p: ({ Next, ...props }) => <Next {...props} data-marked="" />,
  },
};

const PLUGINS = [markdownEmbeds({ resolve }), marker];
const RENDERERS = [markdownContent()];

/** Lets every pending load settle. */
const settle = () => act(async () => {});

describe("an embedded markdown file", () => {
  it("renders as a nested .orz-markdown with the host's plugins", async () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS}>{"![outer](files/outer.md)"}</Markdown>
      </ContentRenderers>,
    );
    await settle();
    const nested = container.querySelector(`${BODY} ${BODY}`);
    expect(nested?.textContent).toContain("Outer body.");
    expect(nested?.querySelector("p[data-marked]")?.textContent).toBe(
      "Outer body.",
    );
  });

  it("is drawn without the host's plugins marked inherited: false (UI-236)", async () => {
    const own: MarkdownPlugin = {
      name: "own",
      inherited: false,
      components: {
        p: ({ Next, ...props }) => <Next {...props} data-own="" />,
      },
    };
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={[...PLUGINS, own]}>
          {"Host body.\n\n![outer](files/outer.md)"}
        </Markdown>
      </ContentRenderers>,
    );
    await settle();
    expect(
      [...container.querySelectorAll("p[data-own]")].map((p) => p.textContent),
    ).toEqual(["Host body."]);
    const nested = container.querySelector(`${BODY} ${BODY}`);
    expect(nested?.querySelector("p[data-marked]")?.textContent).toBe(
      "Outer body.",
    );
  });

  it("is not drawn again when only the host's own plugins change (UI-236)", async () => {
    let parses = 0;
    const counting: MarkdownPlugin = {
      name: "counting",
      remarkPlugins: [
        () => (_tree: unknown, file: { value: unknown }) => {
          if (file.value === FILES["outer.md"]) parses++;
        },
      ],
    };
    const own = (): MarkdownPlugin => ({ name: "own", inherited: false });
    const tree = (plugins: MarkdownPlugin[]) => (
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={plugins}>{"![outer](files/outer.md)"}</Markdown>
      </ContentRenderers>
    );
    const { container, rerender } = render(tree([...PLUGINS, counting, own()]));
    await settle();
    const text = () => container.querySelector(`${BODY} ${BODY} p`)?.firstChild;
    const before = text();
    expect(parses).toBe(1);
    rerender(tree([...PLUGINS, counting, own()]));
    await settle();
    expect(parses).toBe(1);
    expect(text()).toBe(before);
  });

  it("starts its headings a level below its host's (UI-256)", async () => {
    render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS}>
          {"# Host\n\n![titled](files/titled.md)"}
        </Markdown>
      </ContentRenderers>,
    );
    await settle();
    expect(screen.getByRole("heading", { name: "Host" }).tagName).toBe("H1");
    expect(screen.getByRole("heading", { name: "Embedded" }).tagName).toBe(
      "H2",
    );
    expect(screen.getByRole("heading", { name: "Embedded part" }).tagName).toBe(
      "H3",
    );
  });

  it("counts its headings from the host's headingLevel", async () => {
    render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS} headingLevel={2}>
          {"# Host\n\n![titled](files/titled.md)"}
        </Markdown>
      </ContentRenderers>,
    );
    await settle();
    expect(screen.getByRole("heading", { name: "Host" }).tagName).toBe("H2");
    expect(screen.getByRole("heading", { name: "Embedded" }).tagName).toBe(
      "H3",
    );
  });

  it("is a link one level deeper", async () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS}>{"![outer](files/outer.md)"}</Markdown>
      </ContentRenderers>,
    );
    await settle();
    expect(container.querySelectorAll(BODY)).toHaveLength(2);
    expect(container.textContent).not.toContain("Inner body.");
    const link = container.querySelector("a[href='/files/inner.md']");
    expect(link?.textContent).toBe("inner.md");
  });

  it("is never limited in viewer placement", async () => {
    const source = resolve("files/inner.md");
    if (source === null) throw new Error("unresolved");
    const { container } = render(
      <ContentRenderers renderers={[markdownContent({ plugins: PLUGINS })]}>
        <ContentRenderers renderers={[]}>
          <Content source={source} placement="viewer" />
        </ContentRenderers>
      </ContentRenderers>,
    );
    await settle();
    expect(container.textContent).toContain("Inner body.");
    // The viewer's own document counts as the first level, so what it embeds is a link.
    expect(
      container.querySelector("a[href='/files/deepest.md']"),
    ).not.toBeNull();
  });

  it("keeps # an h1 in viewer placement, outside any <Markdown>", async () => {
    const source = resolve("files/titled.md");
    if (source === null) throw new Error("unresolved");
    render(
      <ContentRenderers renderers={RENDERERS}>
        <Content source={source} placement="viewer" />
      </ContentRenderers>,
    );
    await settle();
    expect(screen.getByRole("heading", { name: "Embedded" }).tagName).toBe(
      "H1",
    );
  });

  it("renders even at depth in viewer placement", async () => {
    const source = resolve("files/deepest.md");
    if (source === null) throw new Error("unresolved");
    function Deep() {
      return <Content source={source as ContentSource} placement="viewer" />;
    }
    const frames: ContentRenderer = {
      name: "frames",
      accepts: (s) => s.kind === "file" && s.name === "frame.bin",
      Component: () => <Deep />,
    };
    const { container } = render(
      <ContentRenderers renderers={[frames, markdownContent()]}>
        <Content
          source={{ kind: "file", name: "frame.bin" }}
          placement="document"
        />
      </ContentRenderers>,
    );
    await settle();
    expect(container.textContent).toContain("Deepest body.");
  });

  it("reads maxDepth from options before the provider", async () => {
    const { container } = render(
      <ContentRenderers
        renderers={[markdownContent({ maxDepth: 2 })]}
        maxDepth={1}
      >
        <Markdown plugins={PLUGINS}>{"![outer](files/outer.md)"}</Markdown>
      </ContentRenderers>,
    );
    await settle();
    expect(container.textContent).toContain("Inner body.");
    expect(container.textContent).not.toContain("Deepest body.");
  });
});

describe("paragraphs carrying embeds", () => {
  const chip: ContentRenderer = {
    name: "chip",
    accepts: (s) => s.kind === "file" && s.name.endsWith(".chip"),
    display: "inline",
    Component: ({ source, className }) => (
      <span data-chip="" className={className}>
        {source.kind === "file" ? source.name : ""}
      </span>
    ),
  };

  it("turns a paragraph with a block embed into div.orz-markdown-paragraph", () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS}>{"See ![outer](files/outer.md)"}</Markdown>
      </ContentRenderers>,
    );
    const host = container.querySelector(BODY);
    expect(host?.querySelector(`:scope > div${PARAGRAPH}`)).not.toBeNull();
    expect(host?.querySelector(":scope > p")).toBeNull();
  });

  it("spaces a block embed as a fence, in a box of the document's", async () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS}>{"See ![outer](files/outer.md)"}</Markdown>
      </ContentRenderers>,
    );
    await settle();
    const box = container.querySelector(`${PARAGRAPH} > div${EMBED}`);
    expect(box?.querySelector(`:scope > ${BODY}`)?.textContent).toContain(
      "Outer body.",
    );
  });

  it("keeps a <p> around an inline embed", () => {
    const { container } = render(
      <ContentRenderers renderers={[chip]}>
        <Markdown plugins={PLUGINS}>{"See ![a](files/a.chip) here"}</Markdown>
      </ContentRenderers>,
    );
    expect(container.querySelector("p > span[data-chip]")?.textContent).toBe(
      "a.chip",
    );
    expect(container.querySelector(PARAGRAPH)).toBeNull();
    expect(container.querySelector(EMBED)).toBeNull();
  });

  it("draws a deleted file as the deleted mark, inside a <p>", () => {
    const deleted = markdownEmbeds({
      resolve: (href) => {
        const file = resolve(href);
        return file === null ? null : { ...file, deleted: true };
      },
    });
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={[deleted]}>
          {"See ![outer](files/outer.md)"}
        </Markdown>
      </ContentRenderers>,
    );
    const mark = container.querySelector("p > [data-attachment-deleted]");
    expect(mark?.textContent).toBe("outer.mddeleted");
    expect(container.querySelector(PARAGRAPH)).toBeNull();
  });

  it("keeps a <p> when nothing registered accepts the embed, and links the file (UI-298)", () => {
    const { container } = render(
      <Markdown plugins={PLUGINS}>{"See ![outer](files/outer.md)"}</Markdown>,
    );
    expect(container.querySelector("img")).toBeNull();
    const link = container.querySelector("p > a");
    expect(link?.getAttribute("href")).toBe("/files/outer.md");
    expect(link?.textContent).toBe("outer.md");
  });

  it("puts `action` at the end of a file's link, and none on one inside a link", () => {
    const plugins = [
      markdownEmbeds({
        resolve,
        action: (file) => <AttachmentLinkDownload file={file} />,
      }),
    ];
    render(
      <Markdown plugins={plugins}>
        {
          "See ![outer](files/outer.md) and [![inner](files/inner.md)](https://example.com/)"
        }
      </Markdown>,
    );
    expect(
      screen
        .getByRole("link", { name: "Download outer.md" })
        .getAttribute("href"),
    ).toBe("/files/outer.md");
    expect(
      screen.queryByRole("link", { name: /inner\.md$/ })?.children,
    ).toHaveLength(1);
    expect(
      screen.queryByRole("link", { name: "Download inner.md" }),
    ).toBeNull();
  });

  it("keeps an image nothing registered accepts the markdown's own <img>", () => {
    const { container } = render(
      <Markdown plugins={PLUGINS}>{"See ![shot](files/shot.png)"}</Markdown>,
    );
    const img = container.querySelector("p > img");
    expect(img?.getAttribute("src")).toBe("files/shot.png");
    expect(img?.hasAttribute("data-embed-room")).toBe(false);
  });
});

describe("a block embed with no room for a block", () => {
  const draw = (markdown: string) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { container } = render(
        <ContentRenderers renderers={RENDERERS}>
          <Markdown plugins={PLUGINS}>{markdown}</Markdown>
        </ContentRenderers>,
      );
      const nesting = error.mock.calls.filter((call) =>
        /cannot (be a descendant|contain a nested|be a child)/.test(
          String(call[0]),
        ),
      );
      expect(nesting).toEqual([]);
      return container;
    } finally {
      error.mockRestore();
    }
  };

  it.each([
    ["emphasis", "*![outer](files/outer.md)*", "p > em > a"],
    ["a heading", "# ![outer](files/outer.md)", "h1 > a"],
    [
      "emphasis in a tight list item",
      "- *![outer](files/outer.md)*",
      "li > em > a",
    ],
  ])("is a link to the file in %s", (_, markdown, selector) => {
    const container = draw(markdown);
    const link = container.querySelector(selector);
    expect(link?.getAttribute("href")).toBe("/files/outer.md");
    expect(link?.textContent).toBe("outer.md");
    expect(container.querySelector(EMBED)).toBeNull();
    expect(container.querySelector(PARAGRAPH)).toBeNull();
  });

  it("is the chip with no link of its own inside a link", () => {
    const container = draw("[![outer](files/outer.md)](https://example.com/)");
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]?.getAttribute("href")).toBe("https://example.com/");
    expect(links[0]?.querySelector("span")?.textContent).toBe("outer.md");
    expect(container.querySelector(EMBED)).toBeNull();
    expect(container.querySelector("p div")).toBeNull();
  });

  it("still embeds in a table cell, which may hold a block", async () => {
    const container = draw("| a |\n| - |\n| ![outer](files/outer.md) |");
    await settle();
    const box = container.querySelector(`td > div${EMBED}`);
    expect(box?.textContent).toContain("Outer body.");
  });
});

describe("a block embed a later plugin's pass puts in (UI-437)", () => {
  type Parent = import("hast").Root | import("hast").Element;
  /** A pass in a plugin listed after the embeds', as an app's own: what each pass below does. */
  const later = (
    pass: (tree: import("hast").Root) => void,
  ): MarkdownPlugin => ({
    name: "later",
    rehypePlugins: [() => pass],
  });
  const embed = (): import("hast").Element => ({
    type: "element",
    tagName: "img",
    properties: { src: "files/outer.md", alt: "old" },
    children: [],
  });
  /** Puts an embed where the text says `@@`, in whatever holds that text. */
  const inserts = later((tree) => {
    const visit = (node: Parent) => {
      node.children = node.children.flatMap((child) => {
        if (child.type === "element") visit(child);
        if (child.type !== "text" || !child.value.includes("@@"))
          return [child];
        const [before = "", after = ""] = child.value.split("@@");
        return [
          { type: "text" as const, value: before },
          embed(),
          { type: "text" as const, value: after },
        ];
      }) as typeof node.children;
    };
    visit(tree);
  });
  /** Wraps each image the markdown wrote in emphasis, which holds text alone. */
  const emphasises = later((tree) => {
    const visit = (node: Parent) => {
      node.children = node.children.map((child) => {
        if (child.type !== "element") return child;
        if (child.tagName !== "img") {
          visit(child);
          return child;
        }
        return {
          type: "element",
          tagName: "em",
          properties: {},
          children: [child],
        };
      }) as typeof node.children;
    };
    visit(tree);
  });

  const draw = (markdown: string, plugin: MarkdownPlugin) => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { container } = render(
        <ContentRenderers renderers={RENDERERS}>
          <Markdown plugins={[markdownEmbeds({ resolve }), plugin]}>
            {markdown}
          </Markdown>
        </ContentRenderers>,
      );
      const nesting = error.mock.calls.filter((call) =>
        /cannot (be a descendant|contain a nested|be a child)/.test(
          String(call[0]),
        ),
      );
      expect(nesting).toEqual([]);
      return container;
    } finally {
      error.mockRestore();
    }
  };

  it.each([
    ["a paragraph", "Read @@ here.", `div${PARAGRAPH} > ${EMBED}`],
    ["a tight list item", "- Read @@ here", `li > ${EMBED}`],
    ["a table cell", "| a |\n| - |\n| Read @@ |", `td > ${EMBED}`],
    ["a table's heading cell", "| Read @@ |\n| - |\n| a |", `th > ${EMBED}`],
  ])("is drawn as a block in %s", async (_, markdown, selector) => {
    const container = draw(markdown, inserts);
    await settle();
    expect(container.querySelector(selector)?.textContent).toContain(
      "Outer body.",
    );
    expect(container.querySelector("[data-slot=link-chip]")).toBeNull();
  });

  it("is a link to the file in emphasis", () => {
    const container = draw("*Read @@ here*", inserts);
    expect(container.querySelector("em > a")?.getAttribute("href")).toBe(
      "/files/outer.md",
    );
    expect(container.querySelector(EMBED)).toBeNull();
  });

  it("is the chip with no link of its own inside a link", () => {
    const container = draw("[Read @@ here](https://example.com/)", inserts);
    const links = container.querySelectorAll("a");
    expect(links).toHaveLength(1);
    expect(links[0]?.querySelector("span")?.textContent).toBe("outer.md");
    expect(container.querySelector(EMBED)).toBeNull();
  });

  it("is a link to the file once a pass moves it out of its paragraph", () => {
    const container = draw("Read ![old](files/outer.md) here.", emphasises);
    expect(container.querySelector("p > em > a")?.getAttribute("href")).toBe(
      "/files/outer.md",
    );
    expect(container.querySelector(EMBED)).toBeNull();
  });
});

describe("a block embed under breaks (UI-233)", () => {
  const chip: ContentRenderer = {
    name: "chip",
    accepts: (s) => s.kind === "file" && s.name.endsWith(".chip"),
    display: "inline",
    Component: ({ source }) => (
      <span data-chip="">{source.kind === "file" ? source.name : ""}</span>
    ),
  };
  const draw = (text: string, renderers = RENDERERS) =>
    render(
      <ContentRenderers renderers={renderers}>
        <Markdown plugins={PLUGINS} breaks>
          {text}
        </Markdown>
      </ContentRenderers>,
    ).container;
  /** Breaks in the element itself, not in a document it embeds. */
  const ownBreaks = (container: HTMLElement, selector: string) =>
    container.querySelectorAll(`${BODY} > ${selector} > br`).length;

  it("leaves no break between two embeds on consecutive lines", () => {
    const container = draw(
      "![outer](files/outer.md)\n![inner](files/inner.md)",
    );
    expect(ownBreaks(container, PARAGRAPH)).toBe(0);
  });

  it("leaves no break between an embed and the text under it", () => {
    const container = draw("![outer](files/outer.md)\nafter");
    expect(ownBreaks(container, PARAGRAPH)).toBe(0);
    expect(container.textContent).toContain("after");
  });

  it("keeps the break between text and the embed under it", () => {
    const container = draw("before\n![outer](files/outer.md)");
    expect(ownBreaks(container, PARAGRAPH)).toBe(1);
  });

  it("keeps a hard break the author wrote after an embed", () => {
    const container = draw("![outer](files/outer.md)  \nafter");
    expect(ownBreaks(container, PARAGRAPH)).toBe(1);
  });

  it("does the same in a tight list item", () => {
    const container = draw(
      "- before\n  ![outer](files/outer.md)\n  after\n- next",
    );
    expect(ownBreaks(container, "ul > li")).toBe(1);
  });

  it("keeps the break between two inline embeds", () => {
    const container = draw("![a](files/a.chip)\n![b](files/b.chip)", [chip]);
    expect(ownBreaks(container, "p")).toBe(1);
  });

  it("draws an embedded document's own newlines as spaces", async () => {
    const container = draw("before\nafter\n\n![lines](files/lines.md)");
    await settle();
    expect(ownBreaks(container, "p")).toBe(1);
    const nested = container.querySelector(`${BODY} ${BODY} p`);
    expect(nested?.textContent).toBe(FILES["lines.md"]);
    expect(nested?.querySelector("br")).toBeNull();
  });
});

describe("images that do not resolve", () => {
  it("stay an <img>", () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={PLUGINS}>
          {"![logo](https://example.com/logo.png)"}
        </Markdown>
      </ContentRenderers>,
    );
    const img = container.querySelector("p > img");
    expect(img?.getAttribute("src")).toBe("https://example.com/logo.png");
    expect(img?.getAttribute("alt")).toBe("logo");
  });

  it("pass an <img>'s class on to the renderer", async () => {
    const markImages: MarkdownPlugin = {
      name: "mark-images",
      rehypePlugins: [
        () => (tree: import("hast").Root) => {
          const visit = (
            node: import("hast").Root | import("hast").Element,
          ) => {
            for (const child of node.children) {
              if (child.type !== "element") continue;
              if (child.tagName === "img")
                child.properties.className = ["added"];
              visit(child);
            }
          };
          visit(tree);
        },
      ],
    };
    const plugins = [markdownEmbeds({ resolve }), markImages];
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Markdown plugins={plugins}>{"![deepest](files/deepest.md)"}</Markdown>
      </ContentRenderers>,
    );
    await settle();
    expect(
      container.querySelector(`${BODY} ${BODY}.added`)?.textContent,
    ).toContain("Deepest body.");
  });
});

describe("loading", () => {
  it("draws the wait while loading, then the document", async () => {
    let settle: (text: string) => void = () => {};
    const slow: ContentSource = {
      kind: "file",
      name: "slow.md",
      url: "/files/slow.md",
      load: () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    };
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Content source={slow} placement="viewer" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(container.querySelector("a")).toBeNull();
    await act(async () => settle("Arrived."));
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
    expect(container.querySelector(BODY)?.textContent).toBe("Arrived.");
  });

  it("offers Retry after a failed load, and renders once it succeeds", async () => {
    let fail = true;
    const flaky: ContentSource = {
      kind: "file",
      name: "flaky.md",
      load: async () => {
        if (fail) throw new Error("offline");
        return "Recovered.";
      },
    };
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Content source={flaky} placement="viewer" />
      </ContentRenderers>,
    );
    await settle();
    expect(container.textContent).toContain("offline");
    fail = false;
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Retry" })),
    );
    expect(container.querySelector(BODY)?.textContent).toBe("Recovered.");
  });
});

describe("an embedded image", () => {
  const shots = (href: string): ContentSource | null =>
    href.startsWith("shots/")
      ? { kind: "file", name: href.slice(6), url: `/files/${href.slice(6)}` }
      : null;

  const draw = (markdown: string) =>
    render(
      <ContentRenderers renderers={[imageContent()]}>
        <AttachmentViewerProvider>
          <Markdown plugins={[markdownEmbeds({ resolve: shots })]}>
            {markdown}
          </Markdown>
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );

  it("is a link to the file that opens the viewer", () => {
    draw("![shot](shots/a.png)");
    const link = screen.getByRole("link", { name: "shot" });
    expect(link.getAttribute("href")).toBe("/files/a.png");
    expect(fireEvent.click(link)).toBe(false);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("keeps the author's alt, and names its link by the file where the alt is empty (UI-299)", () => {
    const { container } = draw("![after](shots/a.png) ![](shots/b.png)");
    const [after, plain] = container.querySelectorAll("img");
    expect(after?.getAttribute("alt")).toBe("after");
    expect(plain?.getAttribute("alt")).toBe("b.png");
    expect(screen.getByRole("link", { name: "b.png" })).toBeTruthy();
  });

  it("keeps an empty alt empty outside a viewer", () => {
    const { container } = render(
      <ContentRenderers renderers={[imageContent()]}>
        <Markdown plugins={[markdownEmbeds({ resolve: shots })]}>
          {"![after](shots/a.png) ![](shots/b.png)"}
        </Markdown>
      </ContentRenderers>,
    );
    const alts = [...container.querySelectorAll("img")].map((img) =>
      img.getAttribute("alt"),
    );
    expect(alts).toEqual(["after", ""]);
  });

  it.each([
    ["is all the link holds, names the link by the file", "", "a.png"],
    ["sits beside the link's text, stays empty", " Docs", ""],
  ])("inside a link, an empty alt that %s", (_, beside, alt) => {
    const { container } = draw(
      `[![](shots/a.png)${beside}](https://example.com/)`,
    );
    expect(container.querySelector("img")?.getAttribute("alt")).toBe(alt);
  });

  it("inside a link stays a plain image, the link's to click (UI-249)", () => {
    const { container } = draw("[![shot](shots/a.png)](https://example.com/)");
    const img = container.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/files/a.png");
    expect(img.getAttribute("alt")).toBe("shot");
    expect(img.hasAttribute("data-linked-image")).toBe(false);
    expect(img.hasAttribute("data-embed-room")).toBe(false);
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(img.closest("a")?.getAttribute("href")).toBe("https://example.com/");
    expect(fireEvent.click(img)).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  describe("whose source has dimensions", () => {
    const sized = (href: string): ContentSource | null => {
      const source = shots(href);
      return source?.kind === "file"
        ? { ...source, dimensions: { width: 640, height: 360 } }
        : source;
    };
    const held = (img: HTMLImageElement | null) =>
      ["width", "height", "loading"].map((name) => img?.getAttribute(name));

    it.each([
      ["alone", "![shot](shots/a.png)", [imageContent()]],
      ["in a link", "[![shot](shots/a.png)](/there)", [imageContent()]],
      ["with nothing registered to draw it", "![shot](shots/a.png)", []],
    ])("holds its place until it arrives, %s", (_, markdown, renderers) => {
      const { container } = render(
        <ContentRenderers renderers={renderers}>
          <Markdown plugins={[markdownEmbeds({ resolve: sized })]}>
            {markdown}
          </Markdown>
        </ContentRenderers>,
      );
      const img = container.querySelector("img") as HTMLImageElement;
      expect(held(img)).toEqual(["640", "360", "lazy"]);
      fireEvent.load(img);
      expect(held(container.querySelector("img"))).toEqual([null, null, null]);
    });

    it("holds it in a link while the lookup runs, naming the picture", () => {
      const { container } = render(
        <ContentRenderers renderers={[imageContent()]}>
          <Markdown
            plugins={[
              markdownEmbeds({ resolve: sized, useSource: () => undefined }),
            ]}
          >
            {"[![shot](shots/a.png)](/there)"}
          </Markdown>
        </ContentRenderers>,
      );
      expect(container.querySelector("img")).toBeNull();
      expect(screen.getByRole("link", { name: "shot" })).toBeTruthy();
      const place = screen.getByRole("img", { name: "shot" });
      expect(place.querySelector("svg")?.getAttribute("width")).toBe("640");
    });
  });
});

it("draws no fence or file again for a word typed beside them", async () => {
  const drawn: string[] = [];
  const counting: ContentRenderer = {
    name: "counting",
    accepts: () => true,
    display: "block",
    Component: ({ source }) => {
      drawn.push(source.kind === "file" ? source.name : source.text);
      return null;
    },
  };
  const renderers = [counting];
  const note = (words: string, code = "one") =>
    `${words}\n\n\`\`\`ts\n${code}\n\`\`\`\n\n![A note](files/lines.md)\n`;
  const show = (source: string) => (
    <ContentRenderers renderers={renderers}>
      <Markdown plugins={PLUGINS}>{source}</Markdown>
    </ContentRenderers>
  );
  const { container, rerender } = render(show(note("Hel")));
  await settle();
  expect(drawn).toEqual(["one", "lines.md"]);
  rerender(show(note("Hello")));
  await settle();
  expect(container.textContent).toContain("Hello");
  expect(drawn).toHaveLength(2);
  rerender(show(note("Hello", "two")));
  await settle();
  expect(drawn.slice(2)).toEqual(["two"]);
});
