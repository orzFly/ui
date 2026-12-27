import { Toolbar } from "@orz/ui/components/toolbar";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentStatusBar,
  ContentTitleBar,
  ContentTitleBarOutlet,
  type Placement,
  preloadRenderers,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
  ContentCollapse,
  ContentCollapseBody,
  type FileSource,
  useAttachmentViewer,
} from "@orz/ui-content/attachment";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
import { ANSI_PREVIEW_MAX_BYTES, logContent } from "../src/content.tsx";
import { readPart } from "../src/names.ts";
import type { AnsiViewLent } from "../src/view/ansi-view.tsx";

beforeAll(() => preloadRenderers([logContent]));

vi.mock("@orz/ui/lib/clipboard", () => ({
  writeClipboard: vi.fn(async () => true),
}));

beforeEach(() => {
  vi.mocked(writeClipboard).mockClear();
});

// A file's line count, as the view would hand it with no level chips.
const COUNT = vi.hoisted(() => ({ text: undefined as string | undefined }));

beforeEach(() => {
  COUNT.text = undefined;
});

// The chips belong to the view's own suite; here only what the renderer hands
// the view matters, so the stand-in prints its props and hands a bar one part,
// what Copy copies, and the line count the test sets.
vi.mock("../src/view/ansi-view.tsx", () => ({
  AnsiView: (props: {
    text: string;
    chrome: string;
    levels?: unknown;
    filename?: string;
    downloadUrl?: string;
    onOpen?: () => void;
    href?: string;
    maxHeight?: string;
    wrap?: boolean | "narrow";
    toolbar?: (parts: ReactNode, lent: AnsiViewLent) => ReactNode;
    frame?: boolean;
    className?: string;
  }) => (
    <pre
      data-testid="ansi-view"
      data-chrome={props.chrome}
      data-levels={String(props.levels)}
      data-filename={props.filename}
      data-max-height={props.maxHeight}
      data-wrap={String(props.wrap)}
      data-frame={String(props.frame ?? true)}
      data-href={props.href}
      data-opens={String(props.onOpen !== undefined)}
      className={props.className}
    >
      {props.text}
      {props.downloadUrl !== undefined && (
        // biome-ignore lint/a11y/useAnchorContent: named by its label, so the text stays the log's
        <a href={props.downloadUrl} aria-label="Download" />
      )}
      {props.toolbar?.(<button type="button">part</button>, {
        copy: () => `copied ${props.text}`,
        count: props.chrome === "file" ? COUNT.text : undefined,
      })}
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

function draw(source: ContentSource, placement: Placement = "document") {
  return render(
    <ContentRenderers renderers={[logContent]}>
      <Content source={source} placement={placement} />
    </ContentRenderers>,
  );
}

describe("accepts", () => {
  it.each([
    ["a fence tagged log", inline("x", "log")],
    ["a fence tagged LOG", inline("x", "LOG")],
    ["a .log file", file("x.log")],
    ["a .LOG file", file("X.LOG")],
    [
      "a text/x-log file with parameters",
      file("out", { mime: "text/x-log; charset=utf-8" }),
    ],
  ])("takes %s", (_, source) => {
    expect(logContent.accepts(source, "document")).toBe(true);
    expect(logContent.accepts(source, "viewer")).toBe(true);
  });

  it.each([
    ["an .ansi file", file("x.ansi")],
    ["a fence tagged ansi", inline("x", "ansi")],
    ["an untagged fence", inline("x")],
  ])("refuses %s", (_, source) => {
    expect(logContent.accepts(source, "document")).toBe(false);
    expect(logContent.accepts(source, "viewer")).toBe(false);
  });

  it("is a block", () => {
    expect(logContent.display).toBe("block");
    expect(logContent.name).toBe("log");
  });
});

describe("loading the view", () => {
  it("draws the wait until the view arrives, when nothing fetched it ahead", async () => {
    // A copy is a renderer of its own, which nothing has fetched yet.
    const unfetched = { ...logContent };
    const { container } = render(
      <ContentRenderers renderers={[unfetched]}>
        <Content source={inline("INFO up", "log")} placement="document" />
      </ContentRenderers>,
    );
    expect(container.querySelector("[data-slot=content-loading]")).not.toBe(
      null,
    );
    expect(await screen.findByTestId("ansi-view")).not.toBeNull();
    expect(container.querySelector("[data-slot=content-loading]")).toBeNull();
  });
});

const header = () =>
  document.querySelector("[data-slot=content-header]") as HTMLElement;

/** The bar's commands, not its ⋯, which stands last whenever something has gone into it. */
const commands = (bar: HTMLElement) =>
  within(bar)
    .getAllByRole("button")
    .filter((button) => button.dataset.slot !== "toolbar-overflow-trigger");

const lines = (n: number) =>
  Array.from({ length: n }, (_, i) => `INFO line ${i + 1}`).join("\n");

describe("long lines", () => {
  const long = file("server.log", { load: async () => "ERROR down\n" });
  function InBar({
    source,
    placement,
  }: {
    source: ContentSource;
    placement: Placement;
  }) {
    const slot = useContentTitleBarSlot();
    return (
      <ContentTitleBar source={source} slot={slot}>
        <Content source={source} placement={placement} />
      </ContentTitleBar>
    );
  }

  it.each([
    ["a file", long],
    ["a fence", inline("ERROR down", "log")],
  ])(
    "of %s wrap in a document, and in a viewer where it is narrow",
    async (_, source) => {
      // With a header of its own, and lent a bar.
      for (const [placement, wrap] of [
        ["document", "true"],
        ["viewer", "narrow"],
      ] as const) {
        const own = draw(source, placement);
        expect((await screen.findByTestId("ansi-view")).dataset.wrap).toBe(
          wrap,
        );
        own.unmount();
        const lent = render(
          <ContentRenderers renderers={[logContent]}>
            <InBar source={source} placement={placement} />
          </ContentRenderers>,
        );
        expect((await screen.findByTestId("ansi-view")).dataset.wrap).toBe(
          wrap,
        );
        lent.unmount();
      }
    },
  );
});

describe("a fence", () => {
  it("is a block: framed, headed by its tag, the pane's commands and Copy in its header", () => {
    draw(inline("INFO up", "log"));
    const view = screen.getByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("pane");
    expect(view.dataset.levels).toBe("true");
    expect(view.dataset.frame).toBe("false");
    // The pane grows to fit; a virtualised one sizes itself from the cut.
    expect(view.dataset.maxHeight).toBeUndefined();
    expect(view.closest("[data-slot=content-frame]")).not.toBeNull();
    expect(within(header()).getByText("log")).toBeTruthy();
    expect(within(header()).getByRole("button", { name: "part" })).toBeTruthy();
    expect(commands(header()).at(-1)?.getAttribute("aria-label")).toBe("Copy");
    // Text written into the document reads in place.
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Open in the viewer" }),
    ).toBeNull();
  });

  it("copies what the view hands its bar", () => {
    draw(inline("INFO up", "log"));
    fireEvent.click(within(header()).getByRole("button", { name: "Copy" }));
    expect(writeClipboard).toHaveBeenCalledWith("copied INFO up");
  });

  it("is named by its title, which it downloads as", () => {
    draw({ kind: "inline", text: "INFO up", lang: "log", title: "deploy.log" });
    expect(within(header()).getByText("deploy.log")).toBeTruthy();
    expect(within(header()).queryByText("log")).toBeNull();
    const download = within(header()).getByRole("link", { name: "Download" });
    expect(download.getAttribute("download")).toBe("deploy.log");
  });

  it("is cut past 30 lines, and its bar shows the rest in place", () => {
    const { container } = draw(inline(lines(31), "log"));
    const bar = screen.getByRole("button", { name: "Show all 31 lines" });
    expect(bar.getAttribute("aria-haspopup")).toBeNull();
    expect(container.querySelector("[data-cut]")).not.toBeNull();
    fireEvent.click(bar);
    expect(screen.getByRole("button", { name: "Show less" })).toBeTruthy();
    expect(container.querySelector("[data-cut]")).toBeNull();
  });

  it("is cut within 30 lines too, where they wrap to clearly more than the cut", () => {
    const height = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockReturnValue(2000);
    const { unmount } = draw(inline(lines(12), "log"));
    expect(
      screen.getByRole("button", { name: "Show all 12 lines" }),
    ).toBeTruthy();
    unmount();
    height.mockReturnValue(300);
    draw(inline(lines(30), "log"));
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
    height.mockRestore();
  });

  it("is not cut when the source says so, nor in the viewer, however tall", () => {
    const height = vi
      .spyOn(HTMLElement.prototype, "offsetHeight", "get")
      .mockReturnValue(2000);
    const long = draw({
      kind: "inline",
      text: lines(40),
      lang: "log",
      collapse: false,
    });
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
    long.unmount();
    draw(inline(lines(40), "log"), "viewer");
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
    height.mockRestore();
  });
});

describe("file", () => {
  it("draws the wait while loading, then the view with levels", async () => {
    let settle: (text: string) => void = () => {};
    const pending = new Promise<string>((resolve) => {
      settle = resolve;
    });
    const { container } = draw(
      file("server.log", { load: () => pending }),
      "viewer",
    );
    expect(screen.queryByTestId("ansi-view")).toBeNull();
    expect(
      container.querySelector("[data-slot=content-loading]"),
    ).not.toBeNull();
    await act(async () => settle("ERROR down\n"));
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("file");
    expect(view.dataset.levels).toBe("true");
    expect(view.dataset.filename).toBe("server.log");
    expect(readPart(view, "ansi-view-pane")).not.toBeNull();
    expect(view.textContent).toBe("ERROR down");
    // Already the viewer's content: no way to it.
    expect(view.dataset.opens).toBe("false");
  });

  it("in a document under a viewer, opens it from its own header", async () => {
    render(
      <AttachmentViewerProvider viewHref={(f) => `#view/${f.name}`}>
        <ContentRenderers renderers={[logContent]}>
          <Content
            source={file("server.log", { size: 11, load: async () => "a" })}
            placement="document"
          />
        </ContentRenderers>
      </AttachmentViewerProvider>,
    );
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.opens).toBe("true");
    expect(view.dataset.href).toBe("#view/server.log");
  });

  it("without a viewer, has no way to one", async () => {
    draw(file("server.log", { size: 11, load: async () => "a" }));
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.opens).toBe("false");
    expect(view.dataset.href).toBeUndefined();
  });

  it("does not load a file declared over the cap", () => {
    const load = vi.fn(async () => "x");
    draw(file("big.log", { size: ANSI_PREVIEW_MAX_BYTES + 1, load }));
    expect(load).not.toHaveBeenCalled();
    expect(screen.getByText(/Too large to preview/)).toBeTruthy();
    expect(screen.queryByTestId("ansi-view")).toBeNull();
  });
});

describe("a file's source", () => {
  /** Stands in for `codeContent`: what draws the log as written. */
  const code: ContentRenderer = {
    name: "code",
    accepts: (source) => source.kind === "file",
    Component: ({ source }) => (
      <pre data-testid="code">{source.kind === "file" ? source.name : ""}</pre>
    ),
  };
  const log = () =>
    file("server.log", {
      mime: "text/plain",
      size: 11,
      load: async () => "ERROR down\n",
    }) as FileSource;

  function Open({ target }: { target: FileSource }) {
    const viewer = useAttachmentViewer();
    return (
      <button type="button" onClick={() => viewer?.show(target)}>
        open
      </button>
    );
  }

  function drawCard(source: FileSource) {
    return render(
      <ContentRenderers renderers={[attachmentCard(), logContent, code]}>
        <AttachmentViewerProvider>
          <Content source={source} placement="document" />
          <Open target={source} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
  }

  const pressed = (root: HTMLElement) =>
    within(root)
      .getByRole("button", { name: "Source" })
      .getAttribute("aria-pressed");

  it("is a press away in an embed card, after the log's own tools", async () => {
    drawCard(log());
    await screen.findByTestId("ansi-view");
    expect(pressed(header())).toBe("false");
    const names = commands(header()).map(
      (b) => b.getAttribute("aria-label") ?? b.textContent,
    );
    expect(names.indexOf("part")).toBeLessThan(names.indexOf("Source"));
    fireEvent.click(within(header()).getByRole("button", { name: "Source" }));
    expect(screen.getByTestId("code").textContent).toBe("server.log");
    expect(screen.queryByTestId("ansi-view")).toBeNull();
    expect(within(header()).queryByRole("button", { name: "part" })).toBeNull();
    expect(pressed(header())).toBe("true");
  });

  it("is a press away in the viewer", async () => {
    drawCard(log());
    await screen.findByTestId("ansi-view");
    fireEvent.click(screen.getByText("open"));
    const dialog = screen.getByRole("dialog");
    await within(dialog).findByTestId("ansi-view");
    const bar = dialog.querySelector(
      "[data-slot=dialog-title-bar]",
    ) as HTMLElement;
    expect(pressed(bar)).toBe("false");
    fireEvent.click(within(bar).getByRole("button", { name: "Source" }));
    expect(within(dialog).getByTestId("code").textContent).toBe("server.log");
  });

  it("opens in the viewer when the card shows it", async () => {
    drawCard(log());
    await screen.findByTestId("ansi-view");
    fireEvent.click(within(header()).getByRole("button", { name: "Source" }));
    fireEvent.click(within(header()).getByLabelText("Open in the viewer"));
    const dialog = screen.getByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByTestId("code").textContent).toBe("server.log"),
    );
    expect(
      pressed(
        dialog.querySelector("[data-slot=dialog-title-bar]") as HTMLElement,
      ),
    ).toBe("true");
  });

  it("is not offered for a fence, whose text is the document's own", () => {
    draw(inline("ERROR down", "log"));
    expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
  });
});

describe("a file lent a bar", () => {
  const log = () =>
    file("server.log", {
      mime: "text/plain",
      size: 11,
      load: async () => "ERROR down\n",
    });

  it("in an embed card: fills it, framed by it, its parts in the card's header, and the card's Download the only one", async () => {
    render(
      <ContentRenderers renderers={[attachmentCard(), logContent]}>
        <Content source={log()} placement="document" />
      </ContentRenderers>,
    );
    const view = await screen.findByTestId("ansi-view");
    expect(view.dataset.frame).toBe("false");
    expect(view.parentElement?.hasAttribute("data-content-flush")).toBe(true);
    // A screen of it, for the card to measure and cut as every long block.
    expect(view.dataset.maxHeight).toBe("100vh");
    expect(screen.getAllByRole("link", { name: "Download" })).toHaveLength(1);
    expect(within(header()).getByRole("button", { name: "part" })).toBeTruthy();
    // One Copy, the bar's last command, copying what the view lends.
    const copy = within(header()).getByRole("button", { name: "Copy" });
    expect(commands(header()).at(-1)).toBe(copy);
    fireEvent.click(copy);
    expect(writeClipboard).toHaveBeenCalledWith("copied ERROR down");
  });

  it("in an embed card, with no level chips, says its line count in the card's meta, after the size", async () => {
    COUNT.text = "1 line";
    render(
      <ContentRenderers renderers={[attachmentCard(), logContent]}>
        <Content source={log()} placement="document" />
      </ContentRenderers>,
    );
    await screen.findByTestId("ansi-view");
    const meta = within(header()).getByText("11 B · 1 line");
    // In the name's item, not a command of its own: nothing the bar could put
    // in its ⋯.
    expect(meta.closest("[data-slot=toolbar-item]")).toBe(
      header().querySelector("[data-slot=toolbar-item]"),
    );
    const part = within(header()).getByRole("button", { name: "part" });
    expect(
      meta.compareDocumentPosition(part) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("in a surface with a status line, reports its line count there", async () => {
    COUNT.text = "1 line";
    const source = log();
    function Viewer() {
      const slot = useContentTitleBarSlot();
      const status = useContentTitleBarSlot();
      return (
        <>
          <Toolbar aria-label="Title bar">
            <ContentTitleBarOutlet slot={slot} />
          </Toolbar>
          <ContentTitleBar source={source} slot={slot}>
            <ContentStatusBar source={source} slot={status}>
              <Content source={source} placement="viewer" />
            </ContentStatusBar>
          </ContentTitleBar>
          <div data-testid="status">
            <ContentTitleBarOutlet slot={status} />
          </div>
        </>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Viewer />
      </ContentRenderers>,
    );
    await screen.findByTestId("ansi-view");
    expect(
      within(screen.getByTestId("status")).getByText("1 line"),
    ).toBeTruthy();
    const bar = screen.getByRole("toolbar", { name: "Title bar" });
    expect(within(bar).queryByText("1 line")).toBeNull();
    expect(within(bar).getByRole("button", { name: "part" })).toBeTruthy();
  });

  it("in a block's cut, takes a screen for the block to cut; shown whole, the document's cap", async () => {
    const source = log();
    function Card() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentCollapse collapse>
          <ContentCollapseBody>
            <ContentTitleBar source={source} slot={slot}>
              <Content source={source} placement="document" />
            </ContentTitleBar>
          </ContentCollapseBody>
        </ContentCollapse>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Card />
      </ContentRenderers>,
    );
    expect((await screen.findByTestId("ansi-view")).dataset.maxHeight).toBe(
      "100vh",
    );
    fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
    expect(screen.getByTestId("ansi-view").dataset.maxHeight).toBe("32rem");
  });

  it("in the viewer: its box takes the pane's height, the view all of it", async () => {
    const source = log();
    function Viewer() {
      const slot = useContentTitleBarSlot();
      return (
        <ContentTitleBar source={source} slot={slot}>
          <Content source={source} placement="viewer" />
        </ContentTitleBar>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Viewer />
      </ContentRenderers>,
    );
    const view = await screen.findByTestId("ansi-view");
    const pane = view.parentElement as HTMLElement;
    expect(readPart(pane, "ansi-view-pane")).not.toBeNull();
    // The view itself is stood in for here: its root is the part the pane gives its height to.
    view.className = "orz-ansi-view";
    expect(partCascaded(view, "height")).toBe("100%");
    expect(view.parentElement?.hasAttribute("data-content-flush")).toBe(true);
  });

  it("an inline log hands its parts and Copy to the bar, which frames and names it", () => {
    const source = inline("ERROR down", "log");
    function Viewer() {
      const slot = useContentTitleBarSlot();
      return (
        <>
          <Toolbar aria-label="Title bar">
            <ContentTitleBarOutlet slot={slot} />
            <ContentTitleBarOutlet slot={slot} part="copy" />
          </Toolbar>
          <ContentTitleBar source={source} slot={slot}>
            <Content source={source} placement="viewer" />
          </ContentTitleBar>
        </>
      );
    }
    render(
      <ContentRenderers renderers={[logContent]}>
        <Viewer />
      </ContentRenderers>,
    );
    const view = screen.getByTestId("ansi-view");
    expect(view.dataset.chrome).toBe("pane");
    expect(view.dataset.frame).toBe("false");
    expect(
      readPart(view.parentElement as HTMLElement, "ansi-view-pane"),
    ).not.toBeNull();
    expect(view.parentElement?.hasAttribute("data-content-flush")).toBe(true);
    expect(document.querySelector("[data-slot=content-header]")).toBeNull();
    const bar = screen.getByRole("toolbar", { name: "Title bar" });
    expect(within(bar).getByRole("button", { name: "part" })).toBeTruthy();
    expect(within(bar).getByRole("button", { name: "Copy" })).toBeTruthy();
  });
});
