import { readPart } from "@orz/ui/names";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
import {
  AttachmentViewerProvider,
  attachmentCard,
  audioContent,
  type FileSource,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "../../src/attachment/index.ts";
import {
  Content,
  ContentLoading,
  type ContentRenderer,
  ContentRenderers,
  ContentTitleBar,
  ContentTitleBarCopy,
  type Placement,
  preloadRenderers,
  TEXT_PREVIEW_MAX_BYTES,
  useContentDisplay,
  useContentTitleBar,
  useContentTitleBarSlot,
  useSourceText,
} from "../../src/index.ts";
import { partClass } from "../../src/names.ts";
import { file, stubText } from "./fixtures.tsx";

const INNER = file("inner.txt", { size: 5 });

/** A card's frame. */
const FRAME = "[data-slot=content-frame]";

/** Draws `host.txt` as a document that embeds `inner.txt`, one level further down. */
const host: ContentRenderer = {
  name: "host",
  accepts: (source) => source.kind === "file" && source.name === "host.txt",
  Component: () => (
    <div data-testid="host">
      <Content source={INNER} placement="document" />
    </div>
  ),
};

const RENDERERS = [
  attachmentCard(),
  imageContent(),
  htmlContent(),
  pdfContent(),
  videoContent(),
  audioContent(),
  host,
  stubText,
];

beforeAll(() => preloadRenderers(RENDERERS));

afterEach(() => {
  vi.restoreAllMocks();
});

function draw(
  source: FileSource,
  placement: Placement = "document",
  options: { provider?: boolean; className?: string } = {},
) {
  const content = (
    <Content
      source={source}
      placement={placement}
      className={options.className}
    />
  );
  return render(
    <ContentRenderers renderers={RENDERERS}>
      {options.provider === false ? (
        content
      ) : (
        <AttachmentViewerProvider>{content}</AttachmentViewerProvider>
      )}
    </ContentRenderers>,
  );
}

describe("attachmentCard", () => {
  it("frames a text file and draws the next renderer inside", () => {
    const { container } = draw(file("notes.txt", { size: 1536 }));
    const frame = container.querySelector(FRAME);
    expect(frame?.textContent).toContain("notes.txt");
    expect(frame?.textContent).toContain("1.5 KB");
    expect(screen.getByTestId("stub").textContent).toBe("stub:notes.txt");
    expect(
      frame?.querySelector("a[download]")?.getAttribute("aria-label"),
    ).toBe("Download");
  });

  it.each([
    // What is drawn in a view as tall as the cut, whatever its size.
    ["page.html", { size: 200 }, "view"],
    ["data.json", { size: 9000 }, "view"],
    ["guide.md", { size: 4096 }, "cut"],
    ["guide.md", { size: 4095 }, undefined],
    // What the app says goes before what the size does.
    ["guide.md", { size: 200, long: true }, "cut"],
    ["guide.md", { size: 9000, long: false }, undefined],
    // A size that tells nothing of the height.
    ["letter.eml", { size: 90_000 }, undefined],
    ["letter.eml", { size: 90_000, long: true }, "cut"],
    ["flow.mmd", { size: 9000 }, undefined],
    // While the app looks the file up, too.
    ["guide.md", { size: 9000, pending: true }, "cut"],
  ] as const)(
    "waits for %s (%o) as tall as it will be: %s",
    (name, extra, wait) => {
      const waiting: ContentRenderer = {
        name: "waiting",
        accepts: (source) => source.kind === "file",
        Component: () => <ContentLoading />,
      };
      const { container, rerender } = render(
        <ContentRenderers renderers={[attachmentCard(), waiting]}>
          <Content source={file(name, extra)} placement="document" />
        </ContentRenderers>,
      );
      const body = () =>
        container.querySelector("[data-slot=document-card-body]") as Element;
      const least = (touch = false) =>
        partCascaded(body(), "min-height", { touch });
      const cut = "min(416px, 50vh)";
      expect(least()).toBe(
        wait === undefined
          ? undefined
          : wait === "view"
            ? cut
            : `calc(${cut} + var(--orz-spacing-row, 1.875rem))`,
      );
      if (wait === "cut")
        expect(least(true)).toBe(
          `calc(${cut} + var(--orz-spacing-touch, 36px))`,
        );
      // Drawn, it is as tall as it is.
      rerender(
        <ContentRenderers
          renderers={[
            attachmentCard(),
            { ...waiting, Component: () => <p>drawn</p> },
          ]}
        >
          <Content source={file(name, extra)} placement="document" />
        </ContentRenderers>,
      );
      expect(least()).toBeUndefined();
    },
  );

  it("names the file by a link to it, whose plain click opens the viewer", () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider
          viewHref={(f) => `https://app.example/view/${f.name}`}
        >
          <Content
            source={file("notes.txt", { size: 5 })}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const header = container.querySelector(
      `${FRAME} [data-slot=content-header]`,
    ) as HTMLElement;
    const name = within(header).getByRole("link", { name: "notes.txt" });
    expect(name.getAttribute("href")).toBe(
      "https://app.example/view/notes.txt",
    );
    expect(
      within(header)
        .getByRole("link", { name: "Open in the viewer" })
        .getAttribute("href"),
    ).toBe("https://app.example/view/notes.txt");
    fireEvent.click(name);
    expect(screen.getByRole("dialog").textContent).toContain("stub:notes.txt");
  });

  it("names the lines its renderer lends to copy in a bar that shows them in place", async () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
      1000,
    );
    // Lends the file's text, as the code renderer does.
    const lending: ContentRenderer = {
      name: "lending",
      accepts: (source) => source.kind === "file",
      Component: function Lending({ source }) {
        const slot = useContentTitleBar(source);
        return slot === undefined ? null : (
          <ContentTitleBarCopy slot={slot} text={"a\nb\nc"} />
        );
      },
    };
    const card = (name: string) =>
      render(
        <ContentRenderers renderers={[attachmentCard(), lending]}>
          <Content source={file(name, { size: 5 })} placement="document" />
        </ContentRenderers>,
      );
    const { unmount } = card("notes.txt");
    await act(async () => {});
    expect(
      screen.getByRole("button", { name: "Show all 3 lines" }),
    ).toBeTruthy();
    unmount();
    // Markdown is drawn as what it says, not line for line.
    card("notes.md");
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Show all" })).toBeTruthy();
  });

  it("asks before drawing a file over maxBytes", () => {
    render(
      <ContentRenderers
        renderers={[attachmentCard({ maxBytes: 10 }), stubText]}
      >
        <Content source={file("big.txt", { size: 11 })} placement="document" />
      </ContentRenderers>,
    );
    expect(
      screen.getByText(/Large files aren't previewed automatically\./),
    ).toBeTruthy();
    expect(screen.queryByTestId("stub")).toBeNull();
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
    // A button as the viewer's own ask is.
    const preview = screen.getByRole("button", { name: "Preview anyway" });
    expect(readPart(preview, "button")?.variant).toBe("outline");
    expect(readPart(preview, "button")?.size).toBe("sm");
    fireEvent.click(preview);
    expect(screen.getByTestId("stub").textContent).toBe("stub:big.txt");
  });

  it("draws the too-large note instead of the file over hardMaxBytes", () => {
    render(
      <ContentRenderers
        renderers={[
          attachmentCard({ maxBytes: 10, hardMaxBytes: 20 }),
          stubText,
        ]}
      >
        <Content source={file("big.txt", { size: 21 })} placement="document" />
      </ContentRenderers>,
    );
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(screen.queryByText("Preview anyway")).toBeNull();
    expect(screen.queryByTestId("stub")).toBeNull();
  });

  it("asks before drawing a text file of unknown size, then gates it once its size is known", () => {
    const renderers = [attachmentCard({ maxBytes: 10 }), stubText];
    const card = (source: FileSource) => (
      <ContentRenderers renderers={renderers}>
        <Content source={source} placement="document" />
      </ContentRenderers>
    );
    const { container, rerender } = render(card(file("notes.txt")));
    const frame = container.querySelector(FRAME);
    expect(
      screen.getByText(
        /Files of unknown size aren't previewed automatically\./,
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId("stub")).toBeNull();
    fireEvent.click(screen.getByText("Preview anyway"));
    expect(screen.getByTestId("stub").textContent).toBe("stub:notes.txt");

    // The same card, its size known now: over the cap, and asked already.
    rerender(card(file("notes.txt", { size: 11 })));
    expect(container.querySelector(FRAME)).toBe(frame);
    expect(screen.getByTestId("stub")).toBeTruthy();
    // Under it, a fresh card draws at once.
    rerender(<div />);
    rerender(card(file("notes.txt", { size: 5 })));
    expect(screen.getByTestId("stub")).toBeTruthy();
  });

  it("frames a pending text file by its name, over the wait the next renderer draws", () => {
    const load = vi.fn(async () => "text");
    // Draws the wait as a text renderer does: what useSourceText reports.
    const reading: ContentRenderer = {
      name: "reading",
      accepts: (source) => source.kind === "file",
      Component: function Reading({ source }) {
        const text = useSourceText(source);
        return text.status === "loading" ? <ContentLoading /> : null;
      },
    };
    const { container } = render(
      <ContentRenderers renderers={[attachmentCard(), reading]}>
        <AttachmentViewerProvider>
          <Content
            source={file("notes.txt", { pending: true, load })}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const frame = container.querySelector(FRAME);
    const header = frame?.querySelector("[data-slot=content-header]");
    expect(header?.textContent).toContain("notes.txt");
    // No size: the address does not say.
    expect(header?.textContent).not.toMatch(/\d B/);
    expect(
      frame?.querySelector("a[download]")?.getAttribute("aria-label"),
    ).toBe("Download");
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
    expect(frame?.querySelector("[data-slot=content-loading]")).not.toBeNull();
    expect(load).not.toHaveBeenCalled();
  });

  it("frames at depth 1 and draws a chip at depth 2", () => {
    const { container } = draw(file("host.txt", { size: 5 }));
    // host.txt, at depth 1, is framed and drawn by `host`.
    expect(container.querySelectorAll(FRAME)).toHaveLength(1);
    const inner = screen.getByTestId("host");
    // inner.txt, embedded inside it, is past the limit: a chip, not a frame.
    expect(inner.querySelector(FRAME)).toBeNull();
    const chip = inner.querySelector("a");
    expect(chip?.textContent).toBe("inner.txt");
    expect(inner.querySelector("[data-testid=stub]")).toBeNull();
  });

  it("follows a raised maxDepth", () => {
    const renderers = [attachmentCard({ maxDepth: 2 }), host, stubText];
    const { container } = render(
      <ContentRenderers renderers={renderers}>
        <Content source={file("host.txt", { size: 5 })} placement="document" />
      </ContentRenderers>,
    );
    expect(container.querySelectorAll(FRAME)).toHaveLength(2);
  });

  it("expands into the viewer inside a provider", () => {
    draw(file("notes.txt", { size: 5 }));
    fireEvent.click(screen.getByLabelText("Open in the viewer"));
    expect(screen.getByRole("dialog").textContent).toContain("stub:notes.txt");
  });

  it("expands a large file it was asked to preview without asking again", () => {
    draw(file("big.txt", { size: TEXT_PREVIEW_MAX_BYTES + 1 }));
    fireEvent.click(screen.getByText("Preview anyway"));
    fireEvent.click(screen.getByLabelText("Open in the viewer"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("stub").textContent).toBe("stub:big.txt");
    expect(within(dialog).queryByText("Preview anyway")).toBeNull();
  });

  it("expands a file it drew under its own higher cap without asking", () => {
    render(
      <ContentRenderers
        renderers={[attachmentCard({ maxBytes: 100 }), stubText]}
      >
        <AttachmentViewerProvider textPreviewMaxBytes={10}>
          <Content
            source={file("notes.txt", { size: 50 })}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByLabelText("Open in the viewer"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("stub").textContent).toBe(
      "stub:notes.txt",
    );
  });

  it("draws no expand control for text of unknown size", () => {
    // The viewer would open it on the download pane.
    draw(file("notes.txt"));
    fireEvent.click(screen.getByText("Preview anyway"));
    expect(screen.getByTestId("stub")).toBeTruthy();
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
  });

  it("draws no expand controls outside a provider", () => {
    draw(file("notes.txt", { size: 5 }), "document", { provider: false });
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
  });

  it("names a gated file by its link, with Download and no expand, the name opening the viewer", () => {
    render(
      <ContentRenderers
        renderers={[attachmentCard({ maxBytes: 10 }), stubText]}
      >
        <AttachmentViewerProvider textPreviewMaxBytes={10}>
          <Content
            source={file("big.txt", { size: 11 })}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const name = screen.getByRole("link", { name: "big.txt" });
    expect(name.getAttribute("href")).toBe("https://app.example/files/big.txt");
    expect(screen.getByRole("link", { name: "Download" })).toBeTruthy();
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
    // A plain click opens the viewer in place, which asks by its own limits.
    expect(fireEvent.click(name)).toBe(false);
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText("Preview anyway")).toBeTruthy();
    expect(within(dialog).queryByTestId("stub")).toBeNull();
  });

  describe("pages and messages", () => {
    /** Stands in for `htmlContent` and `emlContent` in a document: the card hands them the file. */
    const page: ContentRenderer = {
      name: "page",
      accepts: (source, placement) =>
        source.kind === "file" &&
        placement === "document" &&
        /\.(html|eml)$/.test(source.name),
      Component: ({ source }) => (
        <span data-testid="page">
          page:{source.kind === "file" ? source.name : ""}
        </span>
      ),
    };
    /** Embeds `inner.html` and `inner.eml`, one level further down. */
    const holder: ContentRenderer = {
      name: "holder",
      accepts: (source) => source.kind === "file" && source.name === "host.md",
      Component: () => (
        <div data-testid="holder">
          <Content source={file("inner.html")} placement="document" />
          <Content source={file("inner.eml")} placement="document" />
        </div>
      ),
    };
    const drawPage = (source: FileSource) =>
      render(
        <ContentRenderers
          renderers={[attachmentCard(), page, holder, stubText]}
        >
          <Content source={source} placement="document" />
        </ContentRenderers>,
      );

    it("hands an HTML file of unknown or large size to its renderer at once", () => {
      for (const size of [undefined, TEXT_PREVIEW_MAX_BYTES * 20]) {
        const { container, unmount } = drawPage(
          file("demo.html", { mime: "text/html", size }),
        );
        expect(container.querySelector(FRAME)).not.toBeNull();
        expect(screen.getByTestId("page").textContent).toBe("page:demo.html");
        expect(screen.queryByText("Preview anyway")).toBeNull();
        expect(screen.queryByText(/too large/)).toBeNull();
        unmount();
      }
    });

    it("frames a mail message as it frames text, leaving its size to its renderer", () => {
      for (const size of [undefined, TEXT_PREVIEW_MAX_BYTES * 20]) {
        const { container, unmount } = drawPage(file("hello.eml", { size }));
        const frame = container.querySelector(FRAME);
        expect(frame?.textContent).toContain("hello.eml");
        expect(screen.getByTestId("page").textContent).toBe("page:hello.eml");
        expect(screen.queryByText("Preview anyway")).toBeNull();
        unmount();
      }
    });

    it("draws an HTML file and a message past maxDepth as links", () => {
      const { container } = drawPage(file("host.md", { size: 5 }));
      const holderEl = screen.getByTestId("holder");
      expect(container.querySelectorAll(FRAME)).toHaveLength(1);
      expect(holderEl.querySelector(FRAME)).toBeNull();
      expect(
        [...holderEl.querySelectorAll("a")].map((a) => a.textContent),
      ).toEqual(["inner.html", "inner.eml"]);
      expect(screen.queryByTestId("page")).toBeNull();
    });
  });

  it.each([
    ["request.json5", "application/json5"],
    ["api-response", "application/vnd.api+json"],
    ["feed", "application/atom+xml"],
    ["openapi", "application/vnd.oai.openapi+yaml"],
    ["config", "application/x-toml"],
  ])("frames %s, declared %s, as text", (name, mime) => {
    const probe: ContentRenderer = {
      name: "probe",
      accepts: (source) => source.kind === "file",
      Component: ({ source }) => (
        <span data-testid="probe">
          {source.kind === "file" ? source.name : ""}
        </span>
      ),
    };
    const { container } = render(
      <ContentRenderers renderers={[attachmentCard(), probe]}>
        <Content source={file(name, { mime, size: 5 })} placement="document" />
      </ContentRenderers>,
    );
    expect(container.querySelector(FRAME)?.textContent).toContain(name);
    expect(screen.getByTestId("probe").textContent).toBe(name);
  });

  it("puts className on the frame", () => {
    const { container } = draw(file("notes.txt", { size: 5 }), "document", {
      className: "marked",
    });
    expect(container.querySelector(FRAME)?.classList).toContain("marked");
  });

  it("leaves the viewer placement and images alone", () => {
    function Probe({
      source,
      placement,
    }: {
      source: FileSource;
      placement: Placement;
    }) {
      return <span>{String(useContentDisplay(source, placement))}</span>;
    }
    render(
      <ContentRenderers renderers={[attachmentCard()]}>
        <Probe source={file("notes.txt")} placement="viewer" />
        <Probe source={file("logo.svg")} placement="document" />
      </ContentRenderers>,
    );
    expect(screen.getAllByText("null")).toHaveLength(2);
  });
});

describe("imageContent", () => {
  it("opens the viewer on click inside a provider", () => {
    const { container } = draw(file("shot.png"));
    const img = container.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("https://app.example/files/shot.png");
    expect(img.getAttribute("alt")).toBe("shot.png");
    expect(partCascaded(img, "cursor")).toBe("zoom-in");
    fireEvent.click(img);
    expect(screen.getByRole("dialog").querySelector("img")).toBeTruthy();
  });

  it("is a link to the file, leaving a modified click to the browser", () => {
    draw(file("shot.png"));
    const link = screen.getByRole("link", { name: "shot.png" });
    expect(link.getAttribute("href")).toBe(
      "https://app.example/files/shot.png",
    );
    expect(fireEvent.click(link, { metaKey: true })).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  // happy-dom's click moves no focus, as no browser focuses a pressed <img>.
  it("takes the focus back when the viewer it opened closes (UI-249)", async () => {
    const { container } = draw(file("shot.png"));
    const img = container.querySelector("img") as HTMLImageElement;
    fireEvent.pointerDown(img);
    fireEvent.click(img);
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("link", { name: "shot.png" }),
      ),
    );
  });

  it("is a block the picture's width, which a document gives no underline", () => {
    draw(file("shot.png"));
    const link = screen.getByRole("link", { name: "shot.png" });
    expect(partCascaded(link, "display")).toBe("block");
    expect(partCascaded(link, "width")).toBe("fit-content");
    expect(partCascaded(link, "text-decoration-line")).toBe("none");
    expect(partCascaded(link, "outline-width", { focusVisible: true })).toBe(
      drawn("attachment-viewer-image-link", "focus-ring", "outline-width"),
    );
  });

  it("is a plain image outside a provider", () => {
    const { container } = draw(file("shot.png"), "document", {
      provider: false,
    });
    const img = container.querySelector("img") as HTMLImageElement;
    expect(img.className).toBe("");
    fireEvent.click(img);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("puts className on the <img> itself", () => {
    const { container } = draw(file("shot.png"), "document", {
      className: "marked",
    });
    expect(container.querySelector("img")?.classList).toContain("marked");
  });

  it("takes its alt from the source, an empty one included (UI-299)", () => {
    const alt = (source: FileSource) =>
      draw(source, "document", { provider: false })
        .container.querySelector("img")
        ?.getAttribute("alt");
    expect(alt({ ...file("shot.png"), alt: "after" })).toBe("after");
    expect(alt({ ...file("shot.png"), alt: "" })).toBe("");
  });

  it("names its link by the file where the source's alt is empty", () => {
    draw({ ...file("shot.png"), alt: "after" });
    expect(screen.getByRole("link", { name: "after" })).toBeTruthy();
    draw({ ...file("next.png"), alt: "" });
    expect(screen.getByRole("link", { name: "next.png" })).toBeTruthy();
  });

  it("names the file by its name in the viewer, whatever the alt", () => {
    const { container } = draw({ ...file("shot.png"), alt: "" }, "viewer", {
      provider: false,
    });
    expect(container.querySelector("img")?.getAttribute("alt")).toBe(
      "shot.png",
    );
  });

  it("is inline in documents", () => {
    function Probe() {
      return <span>{useContentDisplay(file("shot.png"), "document")}</span>;
    }
    render(
      <ContentRenderers renderers={RENDERERS}>
        <Probe />
      </ContentRenderers>,
    );
    expect(screen.getByText("inline")).toBeTruthy();
  });
});

describe("the frame renderers", () => {
  it("sandboxes HTML to allow-scripts exactly", () => {
    const { container } = draw(file("demo.html"), "viewer");
    const frame = container.querySelector("iframe");
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("src")).toBe(
      "https://app.example/files/demo.html",
    );
  });

  it("gives each HTML file the sandbox the app picks for it", async () => {
    const renderers = [
      htmlContent({
        src: (f) => `https://files.example/${f.name}`,
        sandbox: (f) =>
          f.name === "own.html"
            ? "allow-scripts allow-same-origin"
            : "allow-scripts allow-forms",
      }),
    ];
    await preloadRenderers(renderers);
    const { container } = render(
      <ContentRenderers renderers={renderers}>
        <Content source={file("own.html")} placement="viewer" />
        <Content source={file("demo.html")} placement="viewer" />
      </ContentRenderers>,
    );
    expect(
      [...container.querySelectorAll("iframe")].map((f) => [
        f.getAttribute("src"),
        f.getAttribute("sandbox"),
      ]),
    ).toEqual([
      ["https://files.example/own.html", "allow-scripts allow-same-origin"],
      ["https://files.example/demo.html", "allow-scripts allow-forms"],
    ]);
  });

  it("runs no script of a page whose scripts are off, whatever the app's sandbox, and says so", async () => {
    const renderers = [htmlContent({ sandbox: () => "allow-scripts" })];
    await preloadRenderers(renderers);
    const page = (source: FileSource) =>
      render(
        <ContentRenderers renderers={renderers}>
          <Content source={source} placement="viewer" />
        </ContentRenderers>,
      ).container;
    const off = page({ ...file("demo.html"), scriptsOff: true });
    expect(off.querySelector("iframe")?.getAttribute("sandbox")).toBe("");
    expect(
      within(off).getByText("Scripts in this page aren't run."),
    ).toBeTruthy();
    const on = page(file("demo.html"));
    expect(on.querySelector("iframe")?.getAttribute("sandbox")).toBe(
      "allow-scripts",
    );
    expect(on.textContent).toBe("");
  });

  it("gives the PDF frame no sandbox", () => {
    const { container } = draw(file("paper.pdf"), "viewer");
    const frame = container.querySelector("iframe");
    expect(frame).not.toBeNull();
    expect(frame?.hasAttribute("sandbox")).toBe(false);
  });

  it("loads from the provider's viewHref, or from src when given", async () => {
    const renderers = [
      htmlContent(),
      pdfContent({ src: (f) => `https://app.example/raw/${f.name}` }),
    ];
    await preloadRenderers(renderers);
    const { container } = render(
      <ContentRenderers renderers={renderers}>
        <AttachmentViewerProvider
          viewHref={(f) => `https://app.example/view/${f.name}`}
        >
          <Content source={file("demo.html")} placement="viewer" />
          <Content source={file("paper.pdf")} placement="viewer" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    expect(
      [...container.querySelectorAll("iframe")].map((f) =>
        f.getAttribute("src"),
      ),
    ).toEqual([
      "https://app.example/view/demo.html",
      "https://app.example/raw/paper.pdf",
    ]);
  });

  it("loads an object URL itself, whatever page the provider's viewHref shows it on", async () => {
    const at = (name: string) => (
      <Content
        source={file(name, { url: `blob:https://app.example/${name}` })}
        placement="viewer"
      />
    );
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider
          viewHref={(f) => `https://app.example/view/${f.name}`}
        >
          {at("demo.html")}
          {at("paper.pdf")}
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    expect(
      [...container.querySelectorAll("iframe")].map((f) =>
        f.getAttribute("src"),
      ),
    ).toEqual([
      "blob:https://app.example/demo.html",
      "blob:https://app.example/paper.pdf",
    ]);
  });

  const edge = (frame: Element | null) =>
    ["--tw-shadow", "border-radius"].map((property) =>
      partCascaded(frame as Element, property),
    );

  it.each([
    ["HTML", "demo.html"],
    ["PDF", "paper.pdf"],
  ])(
    "fills a pane that lends it the title bar edge to edge, with %s",
    (_, name) => {
      const source = file(name);
      function Lender() {
        const slot = useContentTitleBarSlot();
        return (
          <ContentTitleBar source={source} slot={slot}>
            <Content source={source} placement="viewer" />
          </ContentTitleBar>
        );
      }
      const { container } = render(
        <ContentRenderers renderers={RENDERERS}>
          <AttachmentViewerProvider>
            <Lender />
          </AttachmentViewerProvider>
        </ContentRenderers>,
      );
      const frame = container.querySelector("iframe");
      expect(frame?.hasAttribute("data-content-flush")).toBe(true);
      expect(edge(frame)).toEqual([undefined, undefined]);
      expect(partCascaded(frame as Element, "height")).toBe(
        "var(--orz-attachment-pane-height, auto)",
      );
    },
  );

  it.each([
    ["HTML", "demo.html"],
    ["PDF", "paper.pdf"],
  ])("draws its own edge, with %s, where no bar is lent", (_, name) => {
    const { container } = draw(file(name), "viewer");
    const frame = container.querySelector("iframe");
    expect(frame?.hasAttribute("data-content-flush")).toBe(false);
    expect(edge(frame)).toEqual([
      drawn("attachment-viewer-pdf", "shadow-raised", "--tw-shadow"),
      drawn("attachment-viewer-pdf", "rounded-frame", "border-radius"),
    ]);
  });

  it("refuses PDF in document placement", () => {
    expect(pdfContent().accepts(file("paper.pdf"), "document")).toBe(false);
    expect(pdfContent().accepts(file("paper.pdf"), "viewer")).toBe(true);
  });

  it("takes HTML in either placement", () => {
    expect(htmlContent().accepts(file("demo.html"), "document")).toBe(true);
    expect(htmlContent().accepts(file("demo.html"), "viewer")).toBe(true);
  });
});

describe("an HTML page in a document", () => {
  const SOURCE = "<p>Hello</p>";
  /** Stands in for the code renderer: draws the page's text, lending its Copy. */
  const code: ContentRenderer = {
    name: "code",
    accepts: (source) => source.kind === "file" && /\.html$/.test(source.name),
    Component: function Code({ source }) {
      const slot = useContentTitleBar(source);
      return (
        <>
          {slot !== undefined && (
            <ContentTitleBarCopy slot={slot} text={SOURCE} />
          )}
          <span data-testid="code">
            code:{source.kind === "file" ? source.name : ""}
          </span>
        </>
      );
    },
  };
  const PAGE = [attachmentCard(), htmlContent(), code];
  beforeAll(() => preloadRenderers(PAGE));

  function drawPage(
    source: FileSource,
    renderers: readonly ContentRenderer[] = PAGE,
    provider: { viewHref?: (f: FileSource) => string } | null = {},
  ) {
    const content = <Content source={source} placement="document" />;
    return render(
      <ContentRenderers renderers={renderers}>
        {provider === null ? (
          content
        ) : (
          <AttachmentViewerProvider {...provider}>
            {content}
          </AttachmentViewerProvider>
        )}
      </ContentRenderers>,
    );
  }

  const card = (container: HTMLElement) =>
    container.querySelector(FRAME) as HTMLElement;
  const sourceToggle = (within_: HTMLElement) =>
    within(within_).getByRole("button", { name: "Source" });

  it("draws the page in a card in a frame of its own, at the cut's height, as the viewer sandboxes it", () => {
    const { container } = drawPage(file("demo.html", { size: 30 }), PAGE, {
      viewHref: (f) => `https://app.example/view/${f.name}`,
    });
    const frame = card(container).querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe(
      "https://app.example/view/demo.html",
    );
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("loading")).toBe("lazy");
    expect(frame?.getAttribute("title")).toBe("demo.html");
    expect(frame?.hasAttribute("allow")).toBe(false);
    expect(frame?.hasAttribute("allowfullscreen")).toBe(false);
    expect(frame?.hasAttribute("data-content-flush")).toBe(true);
    // The card's cut, so the card draws no bar under it.
    const height = partCascaded(frame as Element, "height");
    expect(height).toBe("min(416px, 50vh)");
    const cut = document.createElement("div");
    cut.className = partClass("content-collapse-box");
    cut.setAttribute("data-cut", "");
    document.body.append(cut);
    expect(partCascaded(cut, "max-height")).toBe(height);
    cut.remove();
    expect(partCascaded(frame as Element, "width")).toBe("100%");
    expect(screen.queryByTestId("code")).toBeNull();
  });

  it("keeps a page whose scripts are off at the cut's height with what is said over it, and says nothing over its source", () => {
    const { container } = drawPage(
      file("demo.html", { size: 30, scriptsOff: true }),
      PAGE,
      {},
    );
    const note = "Scripts in this page aren't run.";
    const view = within(card(container)).getByText(note)
      .parentElement as HTMLElement;
    expect(view.hasAttribute("data-content-flush")).toBe(true);
    expect(partCascaded(view, "height")).toBe("min(416px, 50vh)");
    const frame = view.querySelector("iframe") as Element;
    expect(partCascaded(frame, "min-height")).toBe("0");
    fireEvent.click(sourceToggle(card(container)));
    expect(screen.queryByText(note)).toBeNull();
    expect(screen.getByTestId("code")).toBeTruthy();
  });

  it("gives the frame in a card the address and sandbox the app picks for the file", async () => {
    const renderers = [
      attachmentCard(),
      htmlContent({
        src: (f) => `https://files.example/${f.name}`,
        sandbox: () => "allow-scripts allow-same-origin",
      }),
      code,
    ];
    await preloadRenderers(renderers);
    const { container } = drawPage(file("own.html", { size: 30 }), renderers);
    const frame = card(container).querySelector("iframe");
    expect(frame?.getAttribute("src")).toBe("https://files.example/own.html");
    expect(frame?.getAttribute("sandbox")).toBe(
      "allow-scripts allow-same-origin",
    );
  });

  it("draws the page whatever its size, with no bar under it", () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(416);
    const { container } = drawPage(file("demo.html"));
    expect(card(container).querySelector("iframe")).not.toBeNull();
    expect(screen.queryByText("Preview anyway")).toBeNull();
    expect(
      container.querySelector("[data-slot=content-collapse-bar]"),
    ).toBeNull();
  });

  it("draws the wait for a page the app is still looking up, and no frame", () => {
    const { container } = drawPage(file("demo.html", { pending: true }));
    expect(container.querySelector("iframe")).toBeNull();
    expect(
      card(container).querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
  });

  it("is text where no card frames it", async () => {
    const { container } = drawPage(file("demo.html", { size: 30 }), [
      htmlContent(),
      code,
    ]);
    expect((await screen.findByTestId("code")).textContent).toBe(
      "code:demo.html",
    );
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("switches the card to the page's source, which lends the card its Copy", async () => {
    const { container } = drawPage(file("demo.html", { size: 30 }));
    const header = card(container).querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    // The frame loads the page itself: there is no text to copy.
    expect(within(header).queryByRole("button", { name: "Copy" })).toBeNull();
    const toggle = sourceToggle(header);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    await act(async () => {});
    expect(screen.getByTestId("code").textContent).toBe("code:demo.html");
    expect(card(container).querySelector("iframe")).toBeNull();
    expect(sourceToggle(header).getAttribute("aria-pressed")).toBe("true");
    expect(within(header).getByRole("button", { name: "Copy" })).toBeTruthy();
  });

  it("asks before the source of a page of unknown or large size", () => {
    for (const size of [undefined, TEXT_PREVIEW_MAX_BYTES + 1]) {
      const { container, unmount } = drawPage(file("demo.html", { size }));
      fireEvent.click(sourceToggle(card(container)));
      expect(screen.queryByTestId("code")).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Preview anyway" }));
      expect(screen.getByTestId("code")).toBeTruthy();
      unmount();
    }
  });

  it("opens the viewer on the page, with Source", async () => {
    const { container } = drawPage(file("demo.html", { size: 30 }));
    fireEvent.click(
      within(card(container)).getByLabelText("Open in the viewer"),
    );
    const dialog = screen.getByRole("dialog");
    expect(dialog.querySelector("iframe")).not.toBeNull();
    const toggle = sourceToggle(dialog);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(within(dialog).getByTestId("code").textContent).toBe(
      "code:demo.html",
    );
    expect(dialog.querySelector("iframe")).toBeNull();
  });

  it("opens the viewer on the source when the card shows it", () => {
    const { container } = drawPage(file("demo.html", { size: 30 }));
    fireEvent.click(sourceToggle(card(container)));
    fireEvent.click(
      within(card(container)).getByLabelText("Open in the viewer"),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("code")).toBeTruthy();
    expect(sourceToggle(dialog).getAttribute("aria-pressed")).toBe("true");
  });

  it("carries the reader's word to preview to the viewer only from the source", () => {
    const { container, unmount } = drawPage(file("demo.html"));
    const expand = () =>
      fireEvent.click(
        within(card(container)).getByLabelText("Open in the viewer"),
      );
    // Asked in the card's source: the viewer's source does not ask again.
    fireEvent.click(sourceToggle(card(container)));
    fireEvent.click(screen.getByRole("button", { name: "Preview anyway" }));
    expand();
    let dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("code")).toBeTruthy();
    expect(within(dialog).queryByText("Preview anyway")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    // Back on the page, the reader saw no text: the viewer's source asks.
    fireEvent.click(sourceToggle(card(container)));
    expand();
    dialog = screen.getByRole("dialog");
    fireEvent.click(sourceToggle(dialog));
    expect(within(dialog).getByText("Preview anyway")).toBeTruthy();
    expect(within(dialog).queryByTestId("code")).toBeNull();
    unmount();
  });
});

describe("a pending file", () => {
  it("is an image's pending mark, and no <img>", () => {
    const { container } = draw(
      file("shot.png", { pending: true }),
      "document",
      {
        className: "marked",
      },
    );
    expect(container.querySelector("img")).toBeNull();
    const mark = container.querySelector("[data-attachment-pending]");
    expect(mark?.getAttribute("href")).toBe(
      "https://app.example/files/shot.png",
    );
    expect(mark?.classList).toContain("marked");
  });

  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])(
    "is %s's header over the wait in a document, and no player",
    (tag, name) => {
      const { container } = draw(file(name, { pending: true }), "document", {
        className: "marked",
      });
      expect(container.querySelector(tag)).toBeNull();
      expect(container.querySelector(`[data-slot="${tag}-player"]`)).toBeNull();
      const frame = container.querySelector(FRAME);
      expect(frame?.classList).toContain("marked");
      expect(within(frame as HTMLElement).getByText(name)).toBeTruthy();
      expect(
        frame?.querySelector("[data-slot=content-loading]"),
      ).not.toBeNull();
    },
  );

  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])("is the wait alone for %s in the viewer", (tag, name) => {
    const { container } = draw(file(name, { pending: true }), "viewer");
    expect(container.querySelector(tag)).toBeNull();
    expect(container.querySelector(FRAME)).toBeNull();
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
  });
});

describe("video and audio", () => {
  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])("draws %s under the shared bar, without native controls", (tag, name) => {
    const { container } = draw(file(name), "document", { className: "marked" });
    const media = container.querySelector(tag) as HTMLMediaElement;
    expect(media.hasAttribute("controls")).toBe(false);
    expect(media.getAttribute("preload")).toBe("metadata");
    expect(
      container.querySelector(`[data-slot="${tag}-player"]`)?.classList,
    ).toContain("marked");
    expect(screen.getByRole("button", { name: "Play" })).toBeTruthy();
  });

  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])(
    "puts the name, size, Download and expand over %s in a document",
    (_, name) => {
      draw(file(name, { size: 2048 }), "document");
      const link = screen.getByRole("link", { name });
      expect(link.getAttribute("title")).toBe(name);
      expect(link.getAttribute("href")).toBe(
        `https://app.example/files/${name}`,
      );
      expect(screen.getByText("2.0 KB")).toBeTruthy();
      const download = screen.getByRole("link", { name: "Download" });
      expect(download.getAttribute("download")).toBe(name);
      // The viewer draws it bigger: ⤢ and a plain click on the name open it.
      fireEvent.click(screen.getByRole("link", { name: "Open in the viewer" }));
      expect(
        screen.getByRole("dialog").querySelector(`[data-slot$="-player"]`),
      ).not.toBeNull();
    },
  );

  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])("frames %s as any block in a document", (tag, name) => {
    const { container } = draw(file(name), "document");
    const frame = container.querySelector(`[data-slot="${tag}-player"]`);
    if (frame === null) throw new Error(`no ${tag} player`);
    expect(readPart(frame, "frame")).toEqual({});
    expect(partCascaded(frame, "border-top-width")).toBe(
      drawn("frame", "border-(length:--orz-spacing-lip)", "border-top-width"),
    );
    expect(frame.querySelector("[data-slot=content-header]")).not.toBeNull();
  });

  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])("draws %s with no header in the viewer", (_, name) => {
    draw(file(name), "viewer");
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it.each([
    ["video", "clip.avi"],
    ["audio", "take.wma"],
  ])("falls through to the next renderer when %s can't play", (tag, name) => {
    const { container } = draw(
      file(name, {
        mime: tag === "video" ? "video/x-msvideo" : "audio/x-ms-wma",
      }),
      "document",
    );
    const media = container.querySelector(tag) as HTMLMediaElement;
    act(() => {
      media.dispatchEvent(new Event("error"));
    });
    expect(container.querySelector(tag)).toBeNull();
    expect(screen.getByText("This browser can't play this file.")).toBeTruthy();
  });
});

describe("a player or frame not yet fetched", () => {
  it("draws the wait, then the player", async () => {
    const { container } = render(
      <ContentRenderers renderers={[videoContent()]}>
        <Content source={file("clip.mp4")} placement="document" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    await waitFor(() =>
      expect(container.querySelector("video")).not.toBeNull(),
    );
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
  });
});

describe("every binary renderer", () => {
  it.each([
    ["image", imageContent(), "shot.png"],
    ["html", htmlContent(), "demo.html"],
    ["pdf", pdfContent(), "paper.pdf"],
    ["video", videoContent(), "clip.mp4"],
    ["audio", audioContent(), "take.mp3"],
  ])("%s refuses a file with no url", (_, renderer, name) => {
    const bare: FileSource = { kind: "file", name };
    expect(renderer.accepts(bare, "viewer")).toBe(false);
    expect(renderer.accepts(file(name), "viewer")).toBe(true);
  });

  it("refuses inline sources", () => {
    for (const renderer of RENDERERS.slice(0, 6)) {
      expect(
        renderer.accepts({ kind: "inline", text: "x", lang: "png" }, "viewer"),
      ).toBe(false);
    }
  });
});
