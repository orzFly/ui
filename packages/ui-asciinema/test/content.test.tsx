import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentTitleBar,
  preloadRenderers,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { drawn, partCascaded } from "../../ui/test/part-css.ts";
import { asciinemaContent, CAST_MAX_BYTES } from "../src/content.tsx";
import { readPart } from "../src/names.ts";

beforeAll(() => preloadRenderers([asciinemaContent]));

// The player has tests of its own; here it only shows what it was handed.
vi.mock("../src/asciinema-player.tsx", () => ({
  AsciinemaPlayer: ({
    cast,
    header,
    fit,
    className,
  }: {
    cast: string;
    header?: ReactNode;
    fit?: string;
    className?: string;
  }) => (
    <div
      data-testid="player"
      data-length={cast.length}
      data-fit={fit}
      className={className}
    >
      {header}
    </div>
  ),
}));

const CAST = [
  { version: 2, width: 80, height: 20, title: "Build and test" },
  [0.5, "o", "$ pnpm test\r\n"],
]
  .map((row) => JSON.stringify(row))
  .join("\n");

/** Accepts everything after asciinema, and shows what it was handed. */
const next: ContentRenderer = {
  name: "next",
  accepts: () => true,
  Component: ({ source }) => (
    <span data-testid="next">
      {source.kind === "file" ? source.name : source.text}
    </span>
  ),
};

function mount(source: ContentSource) {
  return render(
    <ContentRenderers renderers={[asciinemaContent, next]}>
      <Content source={source} placement="document" />
    </ContentRenderers>,
  );
}

const file = (
  overrides: Partial<Extract<ContentSource, { kind: "file" }>> = {},
): ContentSource => ({ kind: "file", name: "session.cast", ...overrides });

let load: ReturnType<typeof vi.fn<(signal: AbortSignal) => Promise<string>>>;

beforeEach(() => {
  load = vi.fn(async () => CAST);
});

describe("asciinemaContent", () => {
  it("accepts .cast files and application/x-asciicast, never inline sources", () => {
    const accepts = (source: ContentSource) =>
      asciinemaContent.accepts(source, "document");
    expect(accepts({ kind: "file", name: "demo.CAST" })).toBe(true);
    expect(
      accepts({ kind: "file", name: "x", mime: "application/x-asciicast" }),
    ).toBe(true);
    expect(asciinemaContent.accepts(file(), "viewer")).toBe(true);
    expect(accepts({ kind: "file", name: "demo.txt" })).toBe(false);
    for (const lang of [undefined, "cast", "asciinema", "json"]) {
      expect(accepts({ kind: "inline", text: CAST, lang })).toBe(false);
    }
  });

  it("never loads a file declared over the cap", () => {
    mount(file({ size: CAST_MAX_BYTES + 1, url: "/session.cast", load }));
    expect(
      screen.getByText("Too large to preview — download to view."),
    ).toBeTruthy();
    expect(screen.getByRole("link", { name: "session.cast" })).toBeTruthy();
    expect(load).not.toHaveBeenCalled();
    expect(screen.queryByTestId("player")).toBeNull();
  });

  it("does not play a file that turns out over the cap", async () => {
    const big = `${CAST}\n${" ".repeat(CAST_MAX_BYTES)}`;
    mount(file({ load: async () => big }));
    expect(
      await screen.findByText("Too large to preview — download to view."),
    ).toBeTruthy();
    expect(screen.queryByTestId("player")).toBeNull();
  });

  it("draws the wait while the file loads", () => {
    load.mockImplementation(() => new Promise(() => {}));
    const { container } = mount(file({ url: "/session.cast", load }));
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByTestId("player")).toBeNull();
  });

  it("offers Retry when the load fails", async () => {
    load.mockRejectedValueOnce(new Error("503 Service Unavailable"));
    mount(file({ load }));
    expect(await screen.findByText("503 Service Unavailable")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByTestId("player")).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("hands a cast that does not scan on to the next renderer, with the reason", async () => {
    load.mockResolvedValueOnce('{"version": 2, "width": 80, "height": 24}\nhi');
    mount(file({ load }));
    expect((await screen.findByTestId("next")).textContent).toBe(
      "session.cast",
    );
    const why = screen.getByText("Line 2: not an event");
    // A paragraph with none of a document's margins under the link it explains.
    expect(partCascaded(why, "margin-top")).toBe("0");
    expect(screen.queryByTestId("player")).toBeNull();
  });

  it("plays a cast under a header with its title, size and a Download link", async () => {
    mount(file({ url: "/files/session.cast", size: 2048, load }));
    const player = await screen.findByTestId("player");
    expect(player.dataset.length).toBe(String(CAST.length));
    expect(player.dataset.fit).toBe("width");
    const header = within(player).getByRole("toolbar", {
      name: "Build and test",
    });
    expect(header.dataset.slot).toBe("content-header");
    expect(header.querySelector(".lucide-file-play")).not.toBeNull();
    // The author's own words, set as prose, whole in the title.
    const title = within(header).getByText("Build and test");
    expect(title.getAttribute("title")).toBe("Build and test");
    expect(
      partCascaded(
        title.closest("[data-slot=toolbar-item-text]") as Element,
        "font-family",
      ),
    ).toBeUndefined();
    expect(within(header).getByText("2.0 KB")).toBeTruthy();
    const download = within(header).getByRole("link", { name: "Download" });
    expect(download.getAttribute("href")).toBe("/files/session.cast");
    expect(download.getAttribute("download")).toBe("session.cast");
    // No viewer to open it in.
    expect(
      within(header).queryByRole("link", { name: "Open in the viewer" }),
    ).toBeNull();
  });

  it("offers the Download from its downloadUrl, the name linking its url", async () => {
    render(
      <ContentRenderers renderers={[asciinemaContent, next]}>
        <AttachmentViewerProvider>
          <Content
            source={file({
              url: "/view/session.cast",
              downloadUrl: "/download/session.cast",
              load,
            })}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const header = within(await screen.findByTestId("player")).getByRole(
      "toolbar",
    );
    expect(
      within(header)
        .getByRole("link", { name: "Download" })
        .getAttribute("href"),
    ).toBe("/download/session.cast");
    expect(
      within(header)
        .getByRole("link", { name: "Build and test" })
        .getAttribute("href"),
    ).toBe("/view/session.cast");
  });

  it("names an untitled cast by its file, and offers no Download without a url", async () => {
    load.mockResolvedValueOnce(CAST.replace(',"title":"Build and test"', ""));
    mount(file({ load }));
    await screen.findByTestId("player");
    const name = screen.getByText("session.cast");
    expect(
      partCascaded(
        name.closest("[data-slot=toolbar-item-text]") as Element,
        "font-family",
      ),
    ).toBe(drawn("toolbar-item-text", "font-mono", "font-family"));
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("opens the viewer from its name and ⤢ under a viewer", async () => {
    render(
      <ContentRenderers renderers={[asciinemaContent, next]}>
        <AttachmentViewerProvider>
          <Content
            source={file({ url: "/files/session.cast", size: 2048, load })}
            placement="document"
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const header = within(await screen.findByTestId("player")).getByRole(
      "toolbar",
    );
    const open = within(header).getByRole("link", {
      name: "Open in the viewer",
    });
    expect(open.getAttribute("href")).toBe("/files/session.cast");
    expect(open.hasAttribute("aria-haspopup")).toBe(false);
    expect(
      within(header).getByRole("link", { name: "Build and test" }),
    ).toBeTruthy();
  });

  it("fits the viewer's pane, the bar in sight under a tall terminal", async () => {
    render(
      <ContentRenderers renderers={[asciinemaContent, next]}>
        <Content source={file({ load })} placement="viewer" />
      </ContentRenderers>,
    );
    const player = await screen.findByTestId("player");
    expect(player.dataset.fit).toBe("both");
    expect(readPart(player, "asciinema-player-pane")).not.toBeNull();
    expect(partCascaded(player, "max-height")).toBe(
      "var(--orz-attachment-pane-height, none)",
    );
  });

  it("draws no header under a bar a surface lends it", async () => {
    const source = file({ url: "/files/session.cast", load });
    function Surface() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentTitleBar source={source} slot={slot}>
          <Content source={source} placement="viewer" />
        </ContentTitleBar>
      );
    }
    render(
      <ContentRenderers renderers={[asciinemaContent, next]}>
        <Surface />
      </ContentRenderers>,
    );
    const player = await screen.findByTestId("player");
    expect(within(player).queryByRole("toolbar")).toBeNull();
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("draws the wait until the player arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const unfetched = { ...asciinemaContent };
    const { container } = render(
      <ContentRenderers renderers={[unfetched, next]}>
        <Content source={file({ load })} placement="document" />
      </ContentRenderers>,
    );
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    expect(await screen.findByTestId("player")).toBeTruthy();
  });
});
