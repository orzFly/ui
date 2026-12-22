import { Toolbar } from "@orz/ui/components/toolbar";
import { readPart } from "@orz/ui/names";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentTitleBar,
  ContentTitleBarOutlet,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
  useContentDisplay,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { attachmentCard } from "@orz/ui-content/attachment";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../ui/test/part-css.ts";
import { exceedsBytes } from "../src/capped-code-block.tsx";
import { codeContent } from "../src/content.tsx";
import { FENCE_COLLAPSE_LINES, FenceFrame } from "../src/fence-frame.tsx";

// pierre is covered by code-block-degrade; here only what the renderer hands
// CodeBlock matters, so the stand-in prints its props.
vi.mock("../src/code-block.tsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/code-block.tsx")>()),
  CodeBlock: ({
    filename,
    contents,
    lineNumbers,
    plain,
    offThread,
    copy,
    className,
  }: {
    filename: string;
    contents: string;
    lineNumbers?: boolean;
    plain?: boolean;
    offThread?: boolean;
    copy?: boolean;
    className?: string;
  }) => (
    <pre
      data-testid="code-block"
      data-filename={filename}
      data-line-numbers={String(lineNumbers ?? false)}
      data-plain={String(plain ?? false)}
      data-off-thread={String(offThread ?? false)}
      data-copy={String(copy ?? true)}
      className={className}
    >
      {contents}
    </pre>
  ),
}));

const inline = (text: string, lang?: string): ContentSource => ({
  kind: "inline",
  text,
  lang,
});

function file(
  name: string,
  extra: Partial<Extract<ContentSource, { kind: "file" }>> = {},
): ContentSource {
  return { kind: "file", name, url: `https://app.example/${name}`, ...extra };
}

function draw(
  source: ContentSource,
  renderers: ContentRenderer[] = [codeContent],
) {
  return render(
    <ContentRenderers renderers={renderers}>
      <Content source={source} placement="document" />
    </ContentRenderers>,
  );
}

describe("accepts", () => {
  it.each([
    ["a tagged inline source", inline("x", "ts")],
    ["an untagged inline source", inline("x")],
    ["a tag pierre does not know", inline("x", "nonsense")],
    ["a declared text type", file("notes", { mime: "text/plain" })],
    ["a text application type", file("data", { mime: "application/json" })],
    [
      "a code file under a generic type",
      file("main.rs", { mime: "application/octet-stream" }),
    ],
    ["a code file with no type", file("main.go")],
    ["a mail message", file("hello.eml")],
    ["JSON5 by its type", file("request.json5", { mime: "application/json5" })],
    ["a +json type", file("api", { mime: "application/vnd.api+json" })],
    ["a +xml type", file("feed", { mime: "application/atom+xml" })],
    [
      "a +yaml type",
      file("openapi", { mime: "application/vnd.oai.openapi+yaml" }),
    ],
    ["a TOML type", file("config", { mime: "application/x-toml" })],
    ["a lock file named in TOML", file("Pipfile")],
    ["a declared mail message", file("hello", { mime: "message/rfc822" })],
  ])("takes %s", (_, source) => {
    expect(codeContent.accepts(source, "document")).toBe(true);
    expect(codeContent.accepts(source, "viewer")).toBe(true);
  });

  it.each([
    ["an image", file("shot.png", { mime: "image/png" })],
    ["an archive", file("bundle.zip", { mime: "application/zip" })],
    ["a binary under a generic type", file("blob.bin")],
    // A declared type outranks the filename.
    ["a .ts declared as video", file("clip.ts", { mime: "video/mp2t" })],
  ])("refuses %s", (_, source) => {
    expect(codeContent.accepts(source, "document")).toBe(false);
    expect(codeContent.accepts(source, "viewer")).toBe(false);
  });

  it("is block content", () => {
    function Display() {
      return <span>{useContentDisplay(inline("x"), "document")}</span>;
    }
    render(
      <ContentRenderers renderers={[codeContent]}>
        <Display />
      </ContentRenderers>,
    );
    expect(screen.getByText("block")).toBeTruthy();
  });
});

describe("inline sources", () => {
  it("draws a snippet named after the language tag", () => {
    draw(inline("let x = 1;", "typescript"));
    const block = screen.getByTestId("code-block");
    expect(block.dataset.filename).toBe("snippet.ts");
    expect(block.dataset.lineNumbers).toBe("false");
    expect(block.textContent).toBe("let x = 1;");
  });

  it("names an untagged snippet as plain text", () => {
    draw(inline("plain"));
    expect(screen.getByTestId("code-block").dataset.filename).toBe(
      "snippet.txt",
    );
  });

  it("puts className on its root", () => {
    const { container } = render(
      <ContentRenderers renderers={[codeContent]}>
        <Content
          source={inline("x", "ts")}
          placement="document"
          className="marked"
        />
      </ContentRenderers>,
    );
    expect(container.firstElementChild?.className).toBe("marked");
  });

  it("is the code view a narrower renderer's Next reaches", () => {
    const diagram: ContentRenderer = {
      name: "diagram",
      accepts: (source) =>
        source.kind === "inline" && source.lang === "mermaid",
      Component: ({ source, placement, Next }) => (
        <figure>
          <Next source={source} placement={placement} />
        </figure>
      ),
    };
    const { container } = draw(inline("graph TD", "mermaid"), [
      diagram,
      codeContent,
    ]);
    const block = container.querySelector("figure [data-testid=code-block]");
    expect(block?.getAttribute("data-filename")).toBe("snippet.mermaid");
  });
});

describe("files", () => {
  it("draws the loaded text with the file's name and line numbers", async () => {
    draw(file("main.py", { load: async () => "print(1)" }));
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.filename).toBe("main.py");
    expect(block.dataset.lineNumbers).toBe("true");
    expect(block.textContent).toBe("print(1)");
  });

  it("draws a mail message as its text as sent, numbered, its encoded parts as they are", async () => {
    const raw = [
      "From: alice <noreply@example.com>",
      "Subject: =?UTF-8?B?w6l0w6k=?=",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: base64",
      "",
      "aGVsbG8=",
    ].join("\r\n");
    draw(file("hello.eml", { load: async () => raw }));
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.filename).toBe("hello.eml");
    expect(block.dataset.lineNumbers).toBe("true");
    expect(block.textContent).toBe(raw);
  });

  it.each([
    ["payload", "application/json", "payload.json"],
    ["api", "application/vnd.api+json", "api.json"],
    ["request", "application/json5", "request.json5"],
    ["request.json5", "application/json5", "request.json5"],
    ["tsconfig.jsonc", "application/json", "tsconfig.jsonc"],
    ["events.ndjson", "application/x-ndjson", "events.ndjson.jsonl"],
    ["pipeline", "application/x-yaml", "pipeline.yaml"],
    ["ci.yml", "application/yaml", "ci.yml"],
    ["Cargo.lock", "application/toml", "Cargo.lock.toml"],
    ["Pipfile", "", "Pipfile.toml"],
    ["feed", "application/atom+xml", "feed.xml"],
    ["page", "application/xhtml+xml", "page.html"],
    ["notes", "text/markdown", "notes.md"],
    ["fix", "text/x-patch", "fix.diff"],
    ["main.rs", "application/octet-stream", "main.rs"],
    ["notes.txt", "text/plain", "notes.txt"],
  ])("highlights %s, declared %s, as %s", async (name, mime, highlighted) => {
    draw(file(name, { mime, load: async () => "x" }));
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.filename).toBe(highlighted);
  });

  // The block ends the last line with it rather than drawing an empty one,
  // and copies the file as it is.
  it("hands the block the file with its final newline", async () => {
    draw(file("main.py", { load: async () => "print(1)\n\n" }));
    const block = await screen.findByTestId("code-block");
    expect(block.textContent).toBe("print(1)\n\n");
  });

  it("keeps className on its root while loading, failed and ready", async () => {
    let settle: (text: string) => void = () => {};
    const pending = new Promise<string>((resolve) => {
      settle = resolve;
    });
    const { container } = render(
      <ContentRenderers renderers={[codeContent]}>
        <Content
          source={file("main.py", { load: () => pending })}
          placement="viewer"
          className="marked"
        />
        <Content
          source={file("lost.py", {
            load: () => Promise.reject(new Error("gone")),
          })}
          placement="viewer"
          className="marked"
        />
      </ContentRenderers>,
    );
    const roots = () =>
      [...container.children].map((element) =>
        element.classList.contains("marked"),
      );
    expect(roots()).toEqual([true, true]);
    await screen.findByText("gone");
    await act(async () => settle("print(1)"));
    await screen.findByTestId("code-block");
    expect(roots()).toEqual([true, true]);
  });

  it("draws the wait while loading, then the code", async () => {
    let settle: (text: string) => void = () => {};
    const pending = new Promise<string>((resolve) => {
      settle = resolve;
    });
    const { container } = draw(file("main.py", { load: () => pending }));
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByTestId("code-block")).toBeNull();
    await act(async () => settle("print(1)"));
    await screen.findByTestId("code-block");
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
  });

  it("offers a retry after a failed load", async () => {
    let attempt = 0;
    const load = vi.fn(async () => {
      attempt += 1;
      if (attempt === 1) throw new Error("offline");
      return "fn main() {}";
    });
    draw(file("main.rs", { load }));
    expect(await screen.findByText("offline")).toBeTruthy();
    expect(screen.getByRole("link", { name: "main.rs" })).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    });
    const block = await screen.findByTestId("code-block");
    expect(block.textContent).toBe("fn main() {}");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("leaves a file it refuses to the fallback", () => {
    draw(file("bundle.zip", { mime: "application/zip" }));
    expect(screen.getByRole("link", { name: "bundle.zip" })).toBeTruthy();
    expect(screen.queryByTestId("code-block")).toBeNull();
  });
});

describe("size cap", () => {
  const huge = "x".repeat(TEXT_PREVIEW_MAX_BYTES + 1);

  it("does not load a file declared over the hard cap", () => {
    const load = vi.fn(async () => "print(1)");
    draw(file("big.py", { size: TEXT_PREVIEW_HARD_MAX_BYTES + 1, load }));
    expect(load).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "big.py" })).toBeTruthy();
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(screen.queryByTestId("code-block")).toBeNull();
  });

  it("loads a file declared over the cap, and draws it plain in a capped box", async () => {
    draw(
      file("big.py", {
        size: TEXT_PREVIEW_MAX_BYTES + 1,
        load: async () => huge,
      }),
    );
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.plain).toBe("true");
    expect(block.dataset.lineNumbers).toBe("true");
    // In a document with no card around, a scroller of its own.
    expect(block.className).toBe("max-h-[70vh] overflow-auto");
  });

  it("caps a plain file to the viewer's pane", async () => {
    render(
      <ContentRenderers renderers={[codeContent]}>
        <Content
          source={file("big.py", { load: async () => huge })}
          placement="viewer"
        />
      </ContentRenderers>,
    );
    const block = await screen.findByTestId("code-block");
    expect(block.className).toBe(
      "max-h-(--attachment-pane-height) overflow-auto",
    );
  });

  it("loads a file declared at the cap", async () => {
    draw(
      file("edge.py", {
        size: TEXT_PREVIEW_MAX_BYTES,
        load: async () => "print(1)",
      }),
    );
    const block = await screen.findByTestId("code-block");
    expect(block.textContent).toBe("print(1)");
    expect(block.dataset.plain).toBe("false");
    // Highlighted off the main thread, inside the same cap plain text gets.
    expect(block.dataset.offThread).toBe("true");
    expect(block.className).toBe("max-h-[70vh] overflow-auto");
  });

  it("draws a file of unknown size plain once it loads over the cap", async () => {
    draw(file("big.py", { load: async () => huge }));
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.plain).toBe("true");
    expect(block.textContent).toBe(huge);
  });

  it("tokenizes an inline source off the main thread", () => {
    draw(inline("let a = 1;", "ts"));
    const block = screen.getByTestId("code-block");
    expect(block.dataset.plain).toBe("false");
    // The first fence in a language compiles its grammar, which is what
    // the worker spares the page; a fence keeps its natural height.
    expect(block.dataset.offThread).toBe("true");
    expect(block.className).toBe("");
  });

  it("draws an inline source over the cap plain", () => {
    draw(inline(huge, "ts"));
    const block = screen.getByTestId("code-block");
    expect(block.dataset.plain).toBe("true");
    expect(block.textContent).toBe(huge);
  });
});

describe("exceedsBytes", () => {
  it("counts UTF-8 bytes, not UTF-16 units", () => {
    expect(exceedsBytes("abc", 3)).toBe(false);
    expect(exceedsBytes("abcd", 3)).toBe(true);
    // é is two bytes, 中 three, 😀 four (two surrogates).
    expect(exceedsBytes("é", 1)).toBe(true);
    expect(exceedsBytes("é", 2)).toBe(false);
    expect(exceedsBytes("中中", 5)).toBe(true);
    expect(exceedsBytes("中中", 6)).toBe(false);
    expect(exceedsBytes("😀", 3)).toBe(true);
    expect(exceedsBytes("😀", 4)).toBe(false);
  });
});

describe("an inline source's frame", () => {
  const lines = (count: number) =>
    Array.from({ length: count }, (_, i) => `line ${i + 1}`).join("\n");
  const slot = (name: string) => document.querySelector(`[data-slot=${name}]`);

  it("frames the block with its language and Copy, leaving the box to the frame", () => {
    draw(inline("let a = 1;", "ts"));
    const frame = slot("fence-frame");
    const block = screen.getByTestId("code-block");
    expect(frame?.contains(block)).toBe(true);
    expect(slot("fence-tools")?.textContent).toContain("ts");
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();
    expect(block.dataset.copy).toBe("false");
  });

  it("heads a block that names a file with a Download of it", () => {
    draw({ kind: "inline", text: "a: 1", lang: "yaml", title: "x.yaml" });
    expect(
      slot("content-header")?.querySelector(
        'a[download="x.yaml"][aria-label="Download"]',
      ),
    ).not.toBe(null);
    expect(slot("fence-tools")).toBeNull();
  });

  it(`cuts a block of ${FENCE_COLLAPSE_LINES + 1} lines behind Show all`, () => {
    draw(inline(lines(FENCE_COLLAPSE_LINES + 1)));
    const bar = screen.getByRole("button", {
      name: `Show all ${FENCE_COLLAPSE_LINES + 1} lines`,
    });
    expect(bar.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("button", { name: "Expand" })).toBeNull();
  });

  it(`leaves a block of ${FENCE_COLLAPSE_LINES} lines whole`, () => {
    draw(inline(lines(FENCE_COLLAPSE_LINES)));
    expect(slot("content-collapse-bar")).toBeNull();
  });

  it("leaves a long block whole when its source says so", () => {
    draw({
      kind: "inline",
      text: lines(FENCE_COLLAPSE_LINES + 1),
      collapse: false,
    });
    expect(slot("content-collapse-bar")).toBeNull();
  });

  it("draws no frame of its own inside another surface's frame", () => {
    render(
      <ContentRenderers renderers={[codeContent]}>
        <FenceFrame text="graph LR">
          <Content
            source={inline("graph LR", "mermaid")}
            placement="document"
          />
        </FenceFrame>
      </ContentRenderers>,
    );
    expect(document.querySelectorAll("[data-slot=fence-frame]")).toHaveLength(
      1,
    );
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(1);
    expect(screen.getByTestId("code-block").dataset.copy).toBe("false");
  });

  it("frames no file", async () => {
    draw(file("a.py", { load: async () => "print(1)" }));
    const block = await screen.findByTestId("code-block");
    expect(slot("fence-frame")).toBeNull();
    expect(block.dataset.copy).toBe("true");
  });
});

describe("a file in an embed card", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  /** A long file: past 1.5 times the cut, in a window 800px tall. */
  function long() {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
      1000,
    );
  }

  const inCard = (source: ContentSource) =>
    draw(source, [attachmentCard(), codeContent]);

  it("is cut by the card, a long line still scrolling sideways, and scrolls once expanded", async () => {
    long();
    inCard(file("a.py", { size: 8, load: async () => "print(1)" }));
    const block = await screen.findByTestId("code-block");
    expect(block.className).toBe(
      "max-h-screen overflow-y-hidden overflow-x-auto",
    );
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(block.className).toBe("max-h-[70vh] overflow-auto");
  });

  it("puts Copy in the card's header, at its size, none beside the code", async () => {
    inCard(file("a.py", { size: 8, load: async () => "print(1)" }));
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.copy).toBe("false");
    const copy = await screen.findByRole("button", { name: "Copy" });
    expect(
      document.querySelector("[data-slot=content-header]")?.contains(copy),
    ).toBe(true);
    expect(readPart(copy, "button")?.size).toBe("icon-xs");
  });

  it("fills the card edge to edge once loaded", async () => {
    inCard(file("a.py", { size: 8, load: async () => "print(1)" }));
    const block = await screen.findByTestId("code-block");
    const root = block.closest("[data-content-flush]");
    expect(root).not.toBeNull();
    expect(partCascaded(root?.parentElement as Element, "padding-top")).toBe(
      drawn("document-card-body", "p-0", "padding-top"),
    );
  });

  it("puts Copy in the viewer's title bar, at its size, none beside the code", async () => {
    const viewed = file("a.py", { size: 8, load: async () => "print(1)" });
    function Viewer() {
      const slot = useContentTitleBarSlot();
      return (
        <>
          <Toolbar size="sm" aria-label="a.py">
            <ContentTitleBarOutlet slot={slot} />
            <ContentTitleBarOutlet slot={slot} part="copy" />
          </Toolbar>
          <ContentTitleBar source={viewed} slot={slot}>
            <Content source={viewed} placement="viewer" />
          </ContentTitleBar>
        </>
      );
    }
    render(
      <ContentRenderers renderers={[codeContent]}>
        <Viewer />
      </ContentRenderers>,
    );
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.copy).toBe("false");
    const copy = await screen.findByRole("button", { name: "Copy" });
    expect(screen.getByRole("toolbar", { name: "a.py" }).contains(copy)).toBe(
      true,
    );
    expect(readPart(copy, "button")?.size).toBe("icon-sm");
  });

  it("keeps its own Copy where no bar is lent", async () => {
    render(
      <ContentRenderers renderers={[codeContent]}>
        <Content
          source={file("a.py", { size: 8, load: async () => "print(1)" })}
          placement="viewer"
        />
      </ContentRenderers>,
    );
    const block = await screen.findByTestId("code-block");
    expect(block.dataset.copy).toBe("true");
  });
});

describe("an inline source lent a bar", () => {
  const viewed = inline("let a = 1;", "ts");

  function Viewer({ className }: { className?: string }) {
    const slot = useContentTitleBarSlot();
    return (
      <>
        <Toolbar size="sm" aria-label="ts">
          <ContentTitleBarOutlet slot={slot} />
          <ContentTitleBarOutlet slot={slot} part="copy" />
        </Toolbar>
        <div data-testid="pane">
          <ContentTitleBar source={viewed} slot={slot}>
            <Content source={viewed} placement="viewer" className={className} />
          </ContentTitleBar>
        </div>
      </>
    );
  }

  it("fills the surface edge to edge, with no frame of its own", () => {
    render(
      <ContentRenderers renderers={[codeContent]}>
        <Viewer className="mine" />
      </ContentRenderers>,
    );
    const block = screen.getByTestId("code-block");
    const root = screen.getByTestId("pane").firstElementChild;
    expect(root?.hasAttribute("data-content-flush")).toBe(true);
    expect(root?.className).toBe("mine");
    expect(root?.contains(block)).toBe(true);
    expect(document.querySelector("[data-slot=fence-frame]")).toBeNull();
    expect(document.querySelector("[data-slot=fence-tools]")).toBeNull();
    // Inside the pane's height, which it scrolls within.
    expect(block.className).toBe(
      "max-h-(--attachment-pane-height) overflow-auto",
    );
  });

  it("lends its Copy to the bar, and draws none of its own", () => {
    render(
      <ContentRenderers renderers={[codeContent]}>
        <Viewer />
      </ContentRenderers>,
    );
    const copies = screen.getAllByRole("button", { name: "Copy" });
    expect(copies).toHaveLength(1);
    expect(
      screen.getByRole("toolbar", { name: "ts" }).contains(copies[0] ?? null),
    ).toBe(true);
    expect(screen.getByTestId("code-block").dataset.copy).toBe("false");
  });
});
