import { ContentRenderers, type ContentSource } from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
  type FileSource,
  imageContent,
} from "@orz/ui-content/attachment";
import { sel as selContent } from "@orz/ui-content/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  attachmentLinks,
  type FileResolver,
  imagePairs,
  Markdown,
  markdownContent,
  markdownEmbeds,
} from "../src/index.ts";
import { sel } from "../src/names.ts";

const BODY = sel("orz-markdown");
const PARAGRAPH = sel("orz-markdown-paragraph");

/** What the address alone says: `files/<name>`, by its name, at the address as written. */
function resolve(href: string): ContentSource | null {
  if (!href.startsWith("files/")) return null;
  const name = href.slice("files/".length);
  return { kind: "file", name, url: `/${href}` };
}

/** The file as the app knows it once looked up: its size, its own address, its key. */
const found = (name: string, extra: Partial<FileSource> = {}): FileSource => ({
  kind: "file",
  name,
  size: 20,
  url: `/download/${name}`,
  key: name,
  load: async () => `Body of ${name}.`,
  ...extra,
});

/**
 * A lookup the test answers by hand: undefined until `answer` is called for an address, read
 * through `useSyncExternalStore` as an app reads a query cache. It records every address asked.
 */
function lookup() {
  const answers = new Map<string, ContentSource | null>();
  const listeners = new Set<() => void>();
  let version = 0;
  const asked: string[] = [];
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    asked,
    answer(href: string, value: ContentSource | null) {
      answers.set(href, value);
      version++;
      act(() => {
        for (const listener of listeners) listener();
      });
    },
    useSource(href: string): ContentSource | null | undefined {
      asked.push(href);
      useSyncExternalStore(subscribe, () => version);
      return answers.has(href) ? answers.get(href) : undefined;
    },
  };
}

const RENDERERS = [attachmentCard(), imageContent(), markdownContent()];

function draw(markdown: string, resolver: FileResolver) {
  const plugins = [
    imagePairs(resolver),
    markdownEmbeds(resolver),
    attachmentLinks(resolver),
  ];
  return render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider>
        <Markdown plugins={plugins}>{markdown}</Markdown>
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
}

/** Lets every pending load settle. */
const settle = () => act(async () => {});

const missing = (root: ParentNode) =>
  root.querySelector("[data-attachment-missing]");
const deleted = (root: ParentNode) =>
  root.querySelector("[data-attachment-deleted]");
const pending = (root: ParentNode) =>
  root.querySelector("[data-attachment-pending]");

describe("a link to a file", () => {
  const LINK = "See [the appendix](files/appendix.md) first.";

  it("is the chip while looked up, at the address as written, and the browser's to click", () => {
    const { useSource } = lookup();
    draw(LINK, { resolve, useSource });
    const link = screen.getByRole("link");
    expect(link.textContent).toBe("the appendix");
    expect(link.getAttribute("href")).toBe("/files/appendix.md");
    expect(link.querySelector("svg")).not.toBeNull();
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is the file found, opening the viewer", () => {
    const files = lookup();
    draw(LINK, { resolve, useSource: files.useSource });
    files.answer("files/appendix.md", found("appendix.md"));
    const link = screen.getByRole("link");
    expect(link.textContent).toBe("the appendix");
    expect(link.getAttribute("href")).toBe("/download/appendix.md");
    expect(fireEvent.click(link)).toBe(false);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("is the missing mark when there is no such file, named by the address", () => {
    const files = lookup();
    const { container } = draw(LINK, { resolve, useSource: files.useSource });
    files.answer("files/appendix.md", null);
    expect(screen.queryByRole("link")).toBeNull();
    expect(missing(container)?.textContent).toBe("appendix.mdnot found");
    expect(container.querySelector("p > [data-attachment-missing]")).not.toBe(
      null,
    );
  });

  it("is the deleted mark for a deleted file, named by the file", () => {
    const files = lookup();
    const { container } = draw(LINK, { resolve, useSource: files.useSource });
    files.answer(
      "files/appendix.md",
      found("appendix-v2.md", { deleted: true }),
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(deleted(container)?.textContent).toBe("appendix-v2.mddeleted");
  });
});

describe("an inline image", () => {
  const IMAGE = "The screen now: ![settings](files/shot.png)";

  it("is the pending mark while looked up, and loads nothing", () => {
    const { useSource } = lookup();
    const { container } = draw(IMAGE, { resolve, useSource });
    expect(container.querySelector("img")).toBeNull();
    const mark = pending(container);
    expect(mark?.tagName).toBe("A");
    expect(mark?.getAttribute("href")).toBe("/files/shot.png");
    expect(mark?.textContent).toBe("shot.png");
    expect(container.querySelector("p > [data-attachment-pending]")).not.toBe(
      null,
    );
  });

  it("is the picture found", () => {
    const files = lookup();
    const { container } = draw(IMAGE, { resolve, useSource: files.useSource });
    files.answer("files/shot.png", found("shot.png"));
    expect(pending(container)).toBeNull();
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe("/download/shot.png");
    expect(img?.getAttribute("alt")).toBe("settings");
  });

  it.each([
    ["missing", null, missing],
    ["deleted", found("shot.png", { deleted: true }), deleted],
  ] as const)("is the %s mark", (_, answer, mark) => {
    const files = lookup();
    const { container } = draw(IMAGE, { resolve, useSource: files.useSource });
    files.answer("files/shot.png", answer);
    expect(container.querySelector("img")).toBeNull();
    expect(mark(container)?.textContent).toMatch(/^shot\.png/);
  });
});

describe("an image inside a link", () => {
  const LINKED = "[![settings](files/shot.png)](https://example.com/)";

  it("is the pending chip as no link of its own while looked up", () => {
    const { useSource } = lookup();
    const { container } = draw(LINKED, { resolve, useSource });
    expect(container.querySelectorAll("a")).toHaveLength(1);
    const mark = pending(container);
    expect(mark?.tagName).toBe("SPAN");
    expect(mark?.closest("a")?.getAttribute("href")).toBe(
      "https://example.com/",
    );
  });

  it("is a plain image of the file found, the link's to click", () => {
    const files = lookup();
    const { container } = draw(LINKED, { resolve, useSource: files.useSource });
    files.answer("files/shot.png", found("shot.png"));
    const img = container.querySelector("img");
    expect(img?.getAttribute("src")).toBe("/download/shot.png");
    expect(img?.closest("a")?.getAttribute("href")).toBe(
      "https://example.com/",
    );
    expect(container.querySelectorAll("a")).toHaveLength(1);
  });

  it.each([
    ["missing", null, missing],
    ["deleted", found("shot.png", { deleted: true }), deleted],
  ] as const)("is the %s mark inside the link", (_, answer, mark) => {
    const files = lookup();
    const { container } = draw(LINKED, { resolve, useSource: files.useSource });
    files.answer("files/shot.png", answer);
    expect(mark(container)?.closest("a")).not.toBeNull();
    expect(container.querySelectorAll("a")).toHaveLength(1);
  });
});

describe("an embedded text file", () => {
  const EMBED = "The appendix:\n\n![](files/appendix.md)";
  const frame = (root: ParentNode) =>
    root.querySelector("[data-slot=content-frame]");

  it("is the card by the address's name over the wait, and loads nothing", async () => {
    const files = lookup();
    const load = vi.fn(async () => "Body.");
    const { container } = draw(EMBED, {
      resolve: (href) => {
        const source = resolve(href);
        return source?.kind === "file" ? { ...source, load } : source;
      },
      useSource: files.useSource,
    });
    await settle();
    const card = frame(container);
    const header = card?.querySelector("[data-slot=content-header]");
    expect(header?.textContent).toContain("appendix.md");
    expect(header?.textContent).not.toMatch(/\d B/);
    expect(card?.querySelector("a[download]")?.getAttribute("aria-label")).toBe(
      "Download",
    );
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
    expect(card?.querySelector("[data-slot=content-loading]")).not.toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it("is the card of the file found, its size and contents", async () => {
    const files = lookup();
    const { container } = draw(EMBED, { resolve, useSource: files.useSource });
    const card = frame(container);
    files.answer("files/appendix.md", found("appendix.md"));
    await settle();
    expect(frame(container)).toBe(card);
    expect(card?.textContent).toContain("20 B");
    expect(card?.querySelector(BODY)?.textContent).toBe("Body of appendix.md.");
    expect(screen.getByLabelText("Open in the viewer")).toBeTruthy();
  });

  it.each([
    ["missing", null, missing],
    ["deleted", found("appendix.md", { deleted: true }), deleted],
  ] as const)(
    "is the %s mark, in the paragraph the address laid out",
    (_, answer, mark) => {
      const files = lookup();
      const { container } = draw(EMBED, {
        resolve,
        useSource: files.useSource,
      });
      files.answer("files/appendix.md", answer);
      expect(frame(container)).toBeNull();
      expect(mark(container)?.parentElement?.matches(`div${PARAGRAPH}`)).toBe(
        true,
      );
    },
  );

  it("keeps the paragraph and its text when the answer comes (T-60)", async () => {
    const files = lookup();
    const { container } = draw("Read this: ![](files/appendix.md)", {
      resolve,
      useSource: files.useSource,
    });
    const paragraph = container.querySelector(`div${PARAGRAPH}`);
    const text = paragraph?.firstChild;
    expect(text?.nodeType).toBe(Node.TEXT_NODE);
    files.answer("files/appendix.md", found("appendix.md"));
    await settle();
    const after = container.querySelector(`div${PARAGRAPH}`);
    expect(after).toBe(paragraph);
    expect(after?.firstChild).toBe(text);
  });
});

describe("a lookup that turns an inline address into a block", () => {
  it("draws the file as a link, in the <p> the address laid out", () => {
    const files = lookup();
    const { container } = draw("See ![](files/shot.png) here", {
      resolve,
      useSource: files.useSource,
    });
    expect(container.querySelector(PARAGRAPH)).toBeNull();
    files.answer("files/shot.png", found("notes.md"));
    const link = container.querySelector("p > a");
    expect(link?.getAttribute("title")).toBe("notes.md");
    expect(container.querySelector("[data-slot=content-frame]")).toBeNull();
    expect(container.querySelector(PARAGRAPH)).toBeNull();
  });
});

describe("a lookup that finds a file nothing draws (UI-298)", () => {
  const PDF = { mime: "application/pdf" };

  it("draws a text file's address as a link, in the paragraph the address laid out", () => {
    const files = lookup();
    const { container } = draw("![](files/notes.txt)", {
      resolve,
      useSource: files.useSource,
    });
    files.answer("files/notes.txt", found("notes.txt", PDF));
    expect(container.querySelector("img")).toBeNull();
    const link = container.querySelector(`div${PARAGRAPH} > a`);
    expect(link?.getAttribute("href")).toBe("/download/notes.txt");
    expect(link?.textContent).toBe("notes.txt");
  });

  it("never reads a markdown file's address as markdown", async () => {
    const files = lookup();
    const load = vi.fn(async () => "%PDF-1.7");
    const { container } = draw("![](files/notes.md)", {
      resolve,
      useSource: files.useSource,
    });
    files.answer("files/notes.md", found("notes.md", { ...PDF, load }));
    await settle();
    expect(load).not.toHaveBeenCalled();
    expect(container.querySelector("[data-slot=content-frame]")).toBeNull();
    expect(container.querySelector(`div${PARAGRAPH} > a`)?.textContent).toBe(
      "notes.md",
    );
  });

  it("draws an image's address as a link, in the <p>", () => {
    const files = lookup();
    const { container } = draw("See ![](files/shot.png) here", {
      resolve,
      useSource: files.useSource,
    });
    files.answer("files/shot.png", found("shot.png", PDF));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("p > a")?.textContent).toBe("shot.png");
  });

  it("is the chip as no link of its own inside a link", () => {
    const files = lookup();
    const { container } = draw("[![](files/notes.txt)](https://example.com/)", {
      resolve,
      useSource: files.useSource,
    });
    files.answer("files/notes.txt", found("notes.txt", PDF));
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelectorAll("a")).toHaveLength(1);
    const chip = container.querySelector("[data-slot=link-chip]");
    expect(chip?.tagName).toBe("SPAN");
    expect(chip?.textContent).toBe("notes.txt");
    expect(chip?.closest("a")?.getAttribute("href")).toBe(
      "https://example.com/",
    );
  });

  it("is a link of the address as written while looked up, loading nothing", () => {
    const { useSource } = lookup();
    const { container } = draw("See ![](files/report.pdf) here", {
      resolve,
      useSource,
    });
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("p > a")?.getAttribute("href")).toBe(
      "/files/report.pdf",
    );
  });
});

describe("a lookup that turns an inline address into a block inside a link", () => {
  it("draws the file as the chip, no link of its own", () => {
    const files = lookup();
    const { container } = draw("[![](files/shot.png)](https://example.com/)", {
      resolve,
      useSource: files.useSource,
    });
    files.answer("files/shot.png", found("notes.md"));
    expect(container.querySelectorAll("a")).toHaveLength(1);
    expect(
      container.querySelector("a > [data-slot=link-chip]")?.textContent,
    ).toBe("notes.md");
  });
});

describe("the hook", () => {
  it("is asked only about addresses resolve turned into a source, by the element drawing it", () => {
    const files = lookup();
    draw(
      "![](files/appendix.md)\n\n[elsewhere](https://example.com/) ![](https://example.com/x.png)",
      { resolve, useSource: files.useSource },
    );
    // One call: the embed's own. The paragraph that became a div asked nothing.
    expect(files.asked).toEqual(["files/appendix.md"]);
  });
});

describe("an image pair", () => {
  const PAIR = "![v1](files/before.png) → ![v2](files/after.png)";
  const sides = (root: ParentNode) =>
    [...root.querySelectorAll('[data-slot="compare-label-name"]')].map(
      (el) => el.textContent,
    );
  const side = (root: ParentNode, which: "before" | "after") =>
    root.querySelector(
      selContent(`orz-compare-cell--side-${which}`),
    ) as HTMLElement;

  it("is tagged and waits, unfailed, while looked up", () => {
    const { useSource } = lookup();
    const { container } = draw(PAIR, { resolve, useSource });
    expect(sides(container)).toEqual(["v1", "v2"]);
    expect(container.querySelector("img")).toBeNull();
    for (const which of ["before", "after"] as const) {
      const mark = pending(side(container, which));
      expect(mark?.getAttribute("href")).toBe(`/files/${which}.png`);
    }
  });

  it("keeps the tags resolve named when the lookup names the files otherwise", () => {
    const files = lookup();
    const { container } = draw(
      "![before.png](files/before.png) → ![after.png](files/after.png)",
      { resolve, useSource: files.useSource },
    );
    expect(sides(container)).toEqual(["Before", "After"]);
    files.answer("files/before.png", found("renamed-before.png"));
    files.answer("files/after.png", found("renamed-after.png"));
    expect(sides(container)).toEqual(["Before", "After"]);
    const [before, after] = container.querySelectorAll("img");
    expect(before?.getAttribute("src")).toBe("/download/renamed-before.png");
    expect(after?.getAttribute("src")).toBe("/download/renamed-after.png");
  });

  it.each([
    ["missing", null, missing],
    ["deleted", found("before.png", { deleted: true }), deleted],
  ] as const)("fails the %s side, and draws the other", (_, answer, mark) => {
    const files = lookup();
    const { container } = draw(PAIR, { resolve, useSource: files.useSource });
    files.answer("files/before.png", answer);
    files.answer("files/after.png", found("after.png"));
    expect(mark(side(container, "before"))).not.toBeNull();
    expect(side(container, "after").querySelector("img")).not.toBeNull();
    expect(sides(container)).toEqual(["v1", "v2"]);
  });

  // A picture by its address, or by no more than a name with no extension:
  // the lookup alone can say it is something else, and the pair is drawn.
  it.each(["files/before.png", "files/before"])(
    "links to a side the lookup finds is no image, %s, where the pair stands",
    (address) => {
      const files = lookup();
      const { container } = draw(`![v1](${address}) → ![v2](files/after.png)`, {
        resolve,
        useSource: files.useSource,
      });
      const paragraph = container.querySelector(PARAGRAPH);
      const pair = container.querySelector("[data-slot=media-compare]");
      expect(pair).not.toBeNull();
      files.answer(address, found("before.txt", { mime: "text/plain" }));
      files.answer("files/after.png", found("after.png"));
      expect(container.querySelector(PARAGRAPH)).toBe(paragraph);
      expect(container.querySelector("[data-slot=media-compare]")).toBe(pair);
      const link = side(container, "before").querySelector("a");
      expect(link?.textContent).toBe("before.txt");
      expect(link?.getAttribute("href")).toBe("/download/before.txt");
      expect(side(container, "before").querySelector("img")).toBeNull();
      expect(side(container, "after").querySelector("img")).not.toBeNull();
      expect(
        screen.getByRole<HTMLButtonElement>("button", { name: "Swipe" })
          .disabled,
      ).toBe(true);
    },
  );

  it("leaves files their address says are none alone, whatever the lookup says", () => {
    const files = lookup();
    const { container } = draw("![v1](files/a.md) → ![v2](files/b.md)", {
      resolve,
      useSource: files.useSource,
    });
    const paragraph = container.querySelector(PARAGRAPH);
    expect(paragraph?.tagName).toBe("DIV");
    files.answer("files/a.md", found("a.png", { mime: "image/png" }));
    files.answer("files/b.md", found("b.png", { mime: "image/png" }));
    expect(container.querySelector(PARAGRAPH)).toBe(paragraph);
    expect(container.querySelector("[data-slot=media-compare]")).toBeNull();
    expect(container.querySelectorAll("img")).toHaveLength(2);
  });

  it("asks nothing about a side resolve leaves as written", () => {
    const files = lookup();
    const { container } = draw(
      "![v1](https://example.com/a.png) → ![v2](files/after.png)",
      { resolve, useSource: files.useSource },
    );
    expect(files.asked).toEqual(["files/after.png"]);
    expect(
      side(container, "before").querySelector("img")?.getAttribute("src"),
    ).toBe("https://example.com/a.png");
  });
});

describe("without useSource", () => {
  it("draws resolve's source as it is", () => {
    const { container } = draw(
      "See [the appendix](files/appendix.md) and ![shot](files/shot.png).",
      { resolve },
    );
    expect(pending(container)).toBeNull();
    expect(screen.getAllByRole("link")[0]?.getAttribute("href")).toBe(
      "/files/appendix.md",
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "/files/shot.png",
    );
  });
});
