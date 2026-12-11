import { act, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import {
  AttachmentList,
  AttachmentViewer,
  AttachmentViewerProvider,
  attachmentCard,
  audioContent,
  type FileSource,
  htmlContent,
  imageContent,
  pdfContent,
  videoContent,
} from "../src/attachment/index.ts";
import {
  Content,
  ContentFallback,
  type ContentRenderer,
  ContentRenderers,
  downloadUrlOf,
  preloadRenderers,
  rawUrlOf,
  useSourceText,
} from "../src/index.ts";

// Every use of a file's address, drawn once for a file served at one address, as every file was
// before `downloadUrl` and `rawUrl`, and once for a file served at an address per use. The first
// pins what an app that gives neither field sees.

const at = (route: string, name: string) =>
  `https://app.example/${route}/${name}`;

type Make = (name: string, extra?: Partial<FileSource>) => FileSource;

const oneAddress: Make = (name, extra) => ({
  kind: "file",
  name,
  url: at("files", name),
  ...extra,
});

const addressPerUse: Make = (name, extra) => ({
  kind: "file",
  name,
  url: at("view", name),
  downloadUrl: at("download", name),
  rawUrl: at("raw", name),
  ...extra,
});

/** Stands in for a text renderer from another package: the text `useSourceText` reads. */
const reader: ContentRenderer = {
  name: "reader",
  accepts: (source) => source.kind === "file" && /\.txt$/.test(source.name),
  Component: function Reader({ source }) {
    const text = useSourceText(source);
    return <pre data-testid="text">{text.text}</pre>;
  },
};

const RENDERERS = [
  attachmentCard(),
  imageContent(),
  htmlContent(),
  pdfContent(),
  videoContent(),
  audioContent(),
  reader,
];

beforeAll(() => preloadRenderers(RENDERERS));

afterEach(() => {
  vi.unstubAllGlobals();
});

function draw(source: FileSource, placement: "document" | "viewer") {
  return render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider>
        <Content source={source} placement={placement} />
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
}

const hrefOf = (el: Element | null) => el?.getAttribute("href");
const srcOf = (el: Element | null) => el?.getAttribute("src");

describe.each([
  ["one address", oneAddress, { show: "files", save: "files", read: "files" }],
  [
    "an address per use",
    addressPerUse,
    { show: "view", save: "download", read: "raw" },
  ],
] as const)("a file at %s", (_, make, route) => {
  it("is downloaded and read where downloadUrlOf and rawUrlOf say", () => {
    const f = make("a.bin");
    expect(downloadUrlOf(f)).toBe(at(route.save, "a.bin"));
    expect(rawUrlOf(f)).toBe(at(route.read, "a.bin"));
  });

  it("shows an image from its url, the link to it going there too", () => {
    const { container } = draw(make("shot.png"), "document");
    expect(srcOf(container.querySelector("img"))).toBe(
      at(route.show, "shot.png"),
    );
    expect(hrefOf(container.querySelector("a"))).toBe(
      at(route.show, "shot.png"),
    );
  });

  it("shows an image in the viewer from its url", () => {
    const { container } = draw(make("shot.png"), "viewer");
    expect(srcOf(container.querySelector("img"))).toBe(
      at(route.show, "shot.png"),
    );
  });

  it.each([
    ["video", "clip.webm"],
    ["audio", "take.ogg"],
  ])("plays %s from its url and offers its download", (tag, name) => {
    const { container } = draw(make(name), "document");
    expect(srcOf(container.querySelector(tag))).toBe(at(route.show, name));
    expect(hrefOf(screen.getByRole("link", { name: "Download" }))).toBe(
      at(route.save, name),
    );
  });

  it("frames a PDF from its url", () => {
    const { container } = draw(make("paper.pdf"), "viewer");
    expect(srcOf(container.querySelector("iframe"))).toBe(
      at(route.show, "paper.pdf"),
    );
  });

  it("frames an HTML page from its url in a card that offers its download", () => {
    const { container } = draw(
      make("page.html", { mime: "text/html", size: 5 }),
      "document",
    );
    expect(srcOf(container.querySelector("iframe"))).toBe(
      at(route.show, "page.html"),
    );
    expect(hrefOf(screen.getByRole("link", { name: "Download" }))).toBe(
      at(route.save, "page.html"),
    );
  });

  it("reads a card's text from where the page reads it, links its name and offers its download", async () => {
    const fetch = vi.fn(async () => new Response("hello"));
    vi.stubGlobal("fetch", fetch);
    draw(make("notes.txt", { size: 5 }), "document");
    await waitFor(() =>
      expect(screen.getByTestId("text").textContent).toBe("hello"),
    );
    expect(fetch).toHaveBeenCalledWith(
      at(route.read, "notes.txt"),
      expect.anything(),
    );
    expect(hrefOf(screen.getByRole("link", { name: "notes.txt" }))).toBe(
      at(route.show, "notes.txt"),
    );
    expect(hrefOf(screen.getByRole("link", { name: "Download" }))).toBe(
      at(route.save, "notes.txt"),
    );
  });

  it("offers a card's download while the app looks the file up", () => {
    draw(make("notes.txt", { pending: true }), "document");
    expect(hrefOf(screen.getByRole("link", { name: "Download" }))).toBe(
      at(route.save, "notes.txt"),
    );
  });

  it("offers a card's download while it waits to be asked to show the text", () => {
    draw(make("notes.txt"), "document");
    expect(screen.getByRole("button", { name: "Preview anyway" })).toBeTruthy();
    expect(hrefOf(screen.getByRole("link", { name: "Download" }))).toBe(
      at(route.save, "notes.txt"),
    );
  });

  it("offers the download in the viewer's title bar", () => {
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewer
          state={{ items: [make("paper.pdf")], index: 0 }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
      </ContentRenderers>,
    );
    const dialog = screen.getByRole("dialog");
    expect(hrefOf(within(dialog).getByRole("link", { name: "Download" }))).toBe(
      at(route.save, "paper.pdf"),
    );
  });

  it("draws each side of a comparison from its url, and offers its download in the footer", () => {
    const side = (label: string, name: string) => ({
      label,
      file: make(name, { mime: "image/png" }),
      size: { width: 400, height: 300 },
    });
    render(
      <AttachmentViewer
        state={{
          compare: [
            { before: side("v1", "a.png"), after: side("v2", "b.png") },
          ],
          index: 0,
        }}
        onNavigate={() => {}}
        onClose={() => {}}
      />,
    );
    const dialog = screen.getByRole("dialog");
    expect(
      [...dialog.querySelectorAll("[data-testid=compare-canvas] img")].map(
        (img) => img.getAttribute("src"),
      ),
    ).toEqual([at(route.show, "a.png"), at(route.show, "b.png")]);
    expect(hrefOf(screen.getByRole("link", { name: "Download v1" }))).toBe(
      at(route.save, "a.png"),
    );
    expect(hrefOf(screen.getByRole("link", { name: "Download v2" }))).toBe(
      at(route.save, "b.png"),
    );
  });

  it("offers each row's and each thumbnail's download in an attachment list", () => {
    const items = [
      { ...make("notes.txt"), key: 1 },
      { ...make("shot.png", { mime: "image/png" }), key: 2 },
    ];
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <AttachmentList items={items} thumbnails />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    expect(
      hrefOf(screen.getByRole("link", { name: "download notes.txt" })),
    ).toBe(at(route.save, "notes.txt"));
    expect(
      hrefOf(screen.getByRole("link", { name: "download shot.png" })),
    ).toBe(at(route.save, "shot.png"));
    expect(srcOf(container.querySelector("img"))).toBe(
      at(route.show, "shot.png"),
    );
  });

  it("links the download from the fallback", () => {
    render(<ContentFallback source={make("a.bin")} placement="viewer" />);
    expect(hrefOf(screen.getByRole("link", { name: "a.bin" }))).toBe(
      at(route.save, "a.bin"),
    );
  });

  it("links the download under a renderer that failed to arrive in the viewer", async () => {
    const failing: ContentRenderer = {
      name: "failing",
      accepts: () => true,
      loadComponent: () => Promise.reject(new Error("offline")),
    };
    render(
      <ContentRenderers renderers={[failing]}>
        <Content source={make("a.bin")} placement="viewer" />
      </ContentRenderers>,
    );
    await act(async () => {});
    expect(hrefOf(screen.getByRole("link", { name: "a.bin" }))).toBe(
      at(route.save, "a.bin"),
    );
  });
});

describe("a file with only some of its addresses", () => {
  it("offers a download with no url to show it from", () => {
    const file: FileSource = {
      kind: "file",
      name: "a.bin",
      downloadUrl: at("download", "a.bin"),
    };
    render(
      <AttachmentViewer
        state={{ items: [file], index: 0 }}
        onNavigate={() => {}}
        onClose={() => {}}
      />,
    );
    expect(hrefOf(screen.getByRole("link", { name: "Download" }))).toBe(
      at("download", "a.bin"),
    );
  });

  it("reads the text from rawUrl with no url to show it from", async () => {
    const fetch = vi.fn(async () => new Response("hello"));
    vi.stubGlobal("fetch", fetch);
    render(
      <ContentRenderers renderers={[reader]}>
        <Content
          source={{
            kind: "file",
            name: "notes.txt",
            rawUrl: at("raw", "notes.txt"),
          }}
          placement="viewer"
        />
      </ContentRenderers>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("text").textContent).toBe("hello"),
    );
    expect(fetch).toHaveBeenCalledWith(
      at("raw", "notes.txt"),
      expect.anything(),
    );
  });

  it("reads the text from load before either address, as it did from load before url", async () => {
    const fetch = vi.fn(async () => new Response("fetched"));
    vi.stubGlobal("fetch", fetch);
    render(
      <ContentRenderers renderers={[reader]}>
        <Content
          source={addressPerUse("notes.txt", { load: async () => "loaded" })}
          placement="viewer"
        />
      </ContentRenderers>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("text").textContent).toBe("loaded"),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the text again when rawUrl changes", async () => {
    const fetch = vi.fn(
      async (url: string) => new Response(url.endsWith("v2") ? "two" : "one"),
    );
    vi.stubGlobal("fetch", fetch);
    const source = (rawUrl: string): FileSource => ({
      kind: "file",
      name: "notes.txt",
      url: at("view", "notes.txt"),
      rawUrl,
    });
    const { rerender } = render(
      <ContentRenderers renderers={[reader]}>
        <Content source={source(at("raw", "v1"))} placement="viewer" />
      </ContentRenderers>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("text").textContent).toBe("one"),
    );
    rerender(
      <ContentRenderers renderers={[reader]}>
        <Content source={source(at("raw", "v2"))} placement="viewer" />
      </ContentRenderers>,
    );
    await waitFor(() =>
      expect(screen.getByTestId("text").textContent).toBe("two"),
    );
  });
});
