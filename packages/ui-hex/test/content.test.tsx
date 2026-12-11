import {
  Content,
  ContentRenderers,
  type ContentSource,
  preloadRenderers,
} from "@orz/ui-content";
import { AttachmentViewer } from "@orz/ui-content/attachment";
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { HEX_PREVIEW_MAX_BYTES, hexContent } from "../src/content.tsx";
import type { ByteSource } from "../src/source.ts";

// The view has tests of its own; here it only shows what it was handed, and
// reports a selection to the status line it was given.
vi.mock("../src/hex-view.tsx", () => ({
  HexView: ({
    source,
    "aria-label": label,
    frame,
    statusBar,
  }: {
    source: ByteSource;
    "aria-label"?: string;
    frame?: boolean;
    statusBar?: (status: ReactNode) => ReactNode;
  }) => (
    <div
      data-testid="hex"
      data-size={source.size}
      data-frame={String(frame ?? true)}
    >
      {label}
      {statusBar?.("0x40–0x4F · 16 bytes")}
    </div>
  ),
}));

const file = (
  overrides: Partial<Extract<ContentSource, { kind: "file" }>> = {},
): ContentSource => ({
  kind: "file",
  name: "cache.bin",
  mime: "application/octet-stream",
  url: "/files/cache.bin",
  ...overrides,
});

function mount(source: ContentSource) {
  return render(
    <ContentRenderers renderers={[hexContent]}>
      <Content source={source} placement="viewer" />
    </ContentRenderers>,
  );
}

const fetchMock = vi.fn<typeof fetch>();

beforeAll(() => preloadRenderers([hexContent]));

beforeEach(() => {
  fetchMock.mockImplementation(
    async () => new Response(new Uint8Array([0, 1, 2, 3, 4])),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("hexContent", () => {
  it("accepts a binary file with a url, in the viewer only", () => {
    expect(hexContent.accepts(file(), "viewer")).toBe(true);
    expect(hexContent.accepts(file({ name: "bundle.zip" }), "viewer")).toBe(
      true,
    );
    expect(hexContent.accepts(file(), "document")).toBe(false);
    expect(hexContent.accepts(file({ url: undefined }), "viewer")).toBe(false);
    expect(
      hexContent.accepts(
        file({ url: undefined, rawUrl: "/raw/cache.bin" }),
        "viewer",
      ),
    ).toBe(true);
    expect(
      hexContent.accepts(
        file({ url: undefined, downloadUrl: "/download/cache.bin" }),
        "viewer",
      ),
    ).toBe(false);
    expect(hexContent.accepts(file({ deleted: true }), "viewer")).toBe(false);
    expect(
      hexContent.accepts(
        file({ name: "notes.txt", mime: "text/plain" }),
        "viewer",
      ),
    ).toBe(false);
    expect(
      hexContent.accepts({ kind: "inline", text: "00 01" }, "viewer"),
    ).toBe(false);
  });

  it("fills the viewer edge to edge, framed by it, its status in the footer", async () => {
    render(
      <ContentRenderers renderers={[hexContent]}>
        <AttachmentViewer
          state={{ items: [file({ size: 5 })], index: 0 }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
      </ContentRenderers>,
    );
    const hex = await screen.findByTestId("hex");
    expect(hex.dataset.frame).toBe("false");
    expect(hex.parentElement?.hasAttribute("data-content-flush")).toBe(true);
    expect(
      document.querySelector("[data-slot=viewer-status]")?.textContent,
    ).toBe("0x40–0x4F · 16 bytes");
    expect(screen.getByText("application/octet-stream · 5 B")).toBeTruthy();
  });

  it("draws the fetched bytes", async () => {
    mount(file());
    const hex = await screen.findByTestId("hex");
    expect(hex.dataset.size).toBe("5");
    expect(hex.dataset.frame).toBe("true");
    expect(hex.parentElement?.hasAttribute("data-content-flush")).toBe(false);
    expect(hex.textContent).toBe("cache.bin");
    expect(fetchMock).toHaveBeenCalledWith(
      "/files/cache.bin",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("fetches the bytes from rawUrl rather than url, and offers the download from downloadUrl past the cap", async () => {
    mount(file({ rawUrl: "/raw/cache.bin" }));
    expect(await screen.findByTestId("hex")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "/raw/cache.bin",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
    fetchMock.mockClear();
    mount(
      file({
        name: "huge.bin",
        size: HEX_PREVIEW_MAX_BYTES + 1,
        rawUrl: "/raw/huge.bin",
        downloadUrl: "/download/huge.bin",
      }),
    );
    expect(
      screen.getByRole("link", { name: "huge.bin" }).getAttribute("href"),
    ).toBe("/download/huge.bin");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const { container } = render(
      <ContentRenderers renderers={[{ ...hexContent }]}>
        <Content source={file()} placement="viewer" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(await screen.findByTestId("hex")).toBeTruthy();
  });

  it("draws the wait for a pending file, and fetches nothing", async () => {
    const { container } = mount(file({ pending: true }));
    await act(async () => {});
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(screen.queryByTestId("hex")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("never fetches a file declared over the cap", () => {
    mount(file({ size: HEX_PREVIEW_MAX_BYTES + 1 }));
    expect(
      screen.getByText("Too large to preview — download to view."),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not draw a file that turns out over the cap", async () => {
    const blob = new Blob([]);
    Object.defineProperty(blob, "size", { value: HEX_PREVIEW_MAX_BYTES + 1 });
    fetchMock.mockResolvedValueOnce({
      ok: true,
      blob: async () => blob,
    } as Response);
    mount(file());
    expect(
      await screen.findByText("Too large to preview — download to view."),
    ).toBeTruthy();
    expect(screen.queryByTestId("hex")).toBeNull();
  });

  it("offers Retry when the fetch fails", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(null, { status: 503, statusText: "Service Unavailable" }),
    );
    mount(file());
    expect(await screen.findByText("503 Service Unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("hex")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
