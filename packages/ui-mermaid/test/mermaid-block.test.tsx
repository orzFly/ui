import { builtinThemes } from "@orz/themes";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import { readPart } from "@orz/ui/names";
import { createThemeStore, ThemeProvider } from "@orz/ui/theme";
import { codeContent, FENCE_COLLAPSE_LINES } from "@orz/ui-code";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
} from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mermaidContent } from "../src/content.tsx";
import { sel } from "../src/names.ts";
import type {
  DiagramOptions,
  DiagramResult,
  renderDiagram as RenderDiagram,
  renderLoaded as RenderLoaded,
} from "../src/render.ts";

// The renderer is the seam: these cases pin what the block does with each
// answer. Nothing is ever loaded, so every drawing goes through renderDiagram.
const result = vi.hoisted(() => ({
  next: { ok: true, svg: "", width: 0, height: 0 } as DiagramResult,
}));
const renderDiagram = vi.hoisted(() =>
  vi.fn<typeof RenderDiagram>(
    async (_source: string, _options: DiagramOptions) => result.next,
  ),
);
const renderLoaded = vi.hoisted(() =>
  vi.fn<typeof RenderLoaded>(
    (_source: string, _options: DiagramOptions) => null,
  ),
);
vi.mock("@orz/ui/lib/clipboard", () => ({
  writeClipboard: vi.fn(async () => true),
}));
const forgetTextWidths = vi.hoisted(() => vi.fn());
vi.mock("../src/render.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/render.ts")>()),
  renderDiagram,
  renderLoaded,
  forgetTextWidths,
}));

// happy-dom has no FontFaceSet; the block listens for web fonts on this, and
// a toolbar in the frame waits on `ready`.
const fontFaces = Object.assign(new EventTarget(), {
  ready: Promise.resolve(),
});
Object.defineProperty(document, "fonts", {
  configurable: true,
  value: fontFaces,
});

const SVG =
  '<svg id="mermaid-1" viewBox="0 0 1360 164"><text>游戏连接或回放</text></svg>';
const DIAGRAM = "flowchart LR\n  A[游戏连接或回放] --> B[应用级服务]";
const INLINE: ContentSource = {
  kind: "inline",
  text: DIAGRAM,
  lang: "mermaid",
};

/** Accepts everything after mermaid, and shows what it was handed. */
const probe: ContentRenderer = {
  name: "probe",
  accepts: () => true,
  Component: ({ source }) => (
    <pre
      data-testid="probe"
      data-kind={source.kind}
      data-lang={source.kind === "inline" ? source.lang : undefined}
    >
      {source.kind === "inline" ? source.text : source.name}
    </pre>
  ),
};
const WITH_PROBE = [mermaidContent, probe];
const ALONE = [mermaidContent];

beforeEach(() => {
  // Back to answering result.next, and nothing loaded.
  renderDiagram.mockReset();
  renderLoaded.mockReset();
});

afterEach(() => {
  localStorage.clear();
});

function mount(
  source: ContentSource,
  {
    renderers = WITH_PROBE,
    className,
    wrap = (node) => node,
  }: {
    renderers?: readonly ContentRenderer[];
    className?: string;
    wrap?: (node: ReactNode) => ReactNode;
  } = {},
) {
  return render(
    wrap(
      <ContentRenderers renderers={renderers}>
        <Content source={source} placement="document" className={className} />
      </ContentRenderers>,
    ),
  ).container;
}

async function drawn(container: HTMLElement) {
  await waitFor(() => {
    expect(
      container.querySelector(`${sel("orz-mermaid-diagram")} svg`),
    ).not.toBeNull();
  });
}

describe("mermaid sources (T-523)", () => {
  it("draws the diagram, with its source one toggle away", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const container = mount(INLINE);
    await drawn(container);
    expect(renderDiagram).toHaveBeenCalledWith(DIAGRAM, expect.anything());
    const diagram = container.querySelector<HTMLElement>(
      sel("orz-mermaid-diagram"),
    );
    expect(diagram?.style.getPropertyValue("--orz-diagram-width")).toBe(
      "1360px",
    );
    expect(screen.queryByTestId("probe")).toBeNull();

    const toggle = screen.getByRole("button", { name: "Source" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    const source = await screen.findByTestId("probe");
    expect(source.textContent).toBe(DIAGRAM);
    expect(source.dataset.lang).toBe("mermaid");
    expect(container.querySelector(sel("orz-mermaid-diagram"))).toBeNull();
    // Its name never changes with its state: held down while the source shows.
    expect(toggle.isConnected).toBe(true);
    expect(toggle.textContent).toBe("Source");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle);
    expect(
      container.querySelector(`${sel("orz-mermaid-diagram")} svg`),
    ).not.toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Source" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });

  it("keeps a diagram that does not parse as source, with the error above it", async () => {
    result.next = {
      ok: false,
      error:
        "Parse error on line 2:\n...hart LR  A[开始 --> B[[结束\n----------------------^\nExpecting 'SQE', got 'SUBROUTINESTART'",
    };
    const container = mount(INLINE);
    const summary = await screen.findByText(
      "Parse error on line 2: Expecting 'SQE', got 'SUBROUTINESTART'",
    );
    expect(summary.getAttribute("title")).toBe(result.next.error);
    const source = screen.getByTestId("probe");
    expect(source.textContent).toContain("游戏连接或回放");
    expect(precedes(summary, source)).toBe(true);
    expect(container.querySelector(sel("orz-mermaid-diagram"))).toBeNull();
    expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
  });

  it("shows the source while the renderer is still loading", async () => {
    renderDiagram.mockImplementationOnce(() => new Promise(() => {}));
    const container = mount(INLINE);
    expect((await screen.findByTestId("probe")).textContent).toContain(
      "游戏连接或回放",
    );
    expect(container.querySelector(sel("orz-mermaid-diagram"))).toBeNull();
  });

  it("repaints in a new theme's colours without drawing again, and draws again in its fonts", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const store = createThemeStore({
      storageKey: "test-theme",
      themes: builtinThemes,
    });
    const container = mount(INLINE, {
      wrap: (node) => <ThemeProvider store={store}>{node}</ThemeProvider>,
    });
    await drawn(container);
    const calls = renderDiagram.mock.calls.length;
    await act(async () => {
      store.setPref({ ui: { theme: "solarized", mode: "dark" } });
    });
    await act(async () => {
      store.setPref({
        ui: { theme: "solarized", mode: "dark", amoled: true },
      });
    });
    expect(renderDiagram.mock.calls.length).toBe(calls);

    // A theme whose fonts differ: happy-dom applies no theme stylesheet, so
    // the font the probe inherits is set here, as the theme would.
    container.style.fontFamily = "serif";
    await act(async () => {
      store.setPref({ ui: { theme: "solarized", mode: "light" } });
    });
    await waitFor(() => {
      expect(renderDiagram.mock.calls.length).toBe(calls + 1);
    });
    expect(renderDiagram.mock.lastCall?.[1].fontFamily).toBe("serif");
    store.dispose();
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.variant;
    document.documentElement.classList.remove("dark");
    document.head.querySelector("style[data-orz-theme]")?.remove();
  });

  it("ignores a render that lands after a newer one started", async () => {
    let finishOld: () => void = () => {};
    renderDiagram.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = () =>
            resolve({
              ok: true,
              svg: '<svg data-old=""></svg>',
              width: 10,
              height: 10,
            });
        }),
    );
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const view = (text: string) => (
      <ContentRenderers renderers={WITH_PROBE}>
        <Content
          source={{ kind: "inline", text, lang: "mermaid" }}
          placement="document"
        />
      </ContentRenderers>
    );
    const { container, rerender } = render(view("flowchart LR\n  A"));
    rerender(view(DIAGRAM));
    await drawn(container);
    await act(async () => finishOld());
    expect(container.querySelector("svg[data-old]")).toBeNull();
    expect(
      container
        .querySelector<HTMLElement>(sel("orz-mermaid-diagram"))
        ?.style.getPropertyValue("--orz-diagram-width"),
    ).toBe("1360px");
  });

  it("falls back to a plain code block for the source with nothing after it", async () => {
    renderDiagram.mockImplementationOnce(() => new Promise(() => {}));
    const container = mount(INLINE, { renderers: ALONE });
    await waitFor(() => {
      expect(
        container.querySelector("pre > code.language-mermaid")?.textContent,
      ).toBe(DIAGRAM);
    });
  });

  it("puts className on the block's root", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const container = mount(INLINE, { className: "marked" });
    await drawn(container);
    const root = container.firstElementChild;
    if (root === null) throw new Error("no root");
    expect(root.classList.contains("marked")).toBe(true);
    // Beside the frame's own part, not in its place.
    expect(readPart(root, "frame")).toEqual({});
  });
});

describe("a block drawing again", () => {
  const NATURAL: DiagramResult = {
    ok: true,
    svg: SVG,
    width: 1360,
    height: 164,
  };
  const width = (container: HTMLElement) =>
    container
      .querySelector<HTMLElement>(sel("orz-mermaid-diagram"))
      ?.style.getPropertyValue("--orz-diagram-width");

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("draws with pele itself", async () => {
    const actual =
      await vi.importActual<typeof import("../src/render.ts")>(
        "../src/render.ts",
      );
    renderDiagram.mockImplementation(actual.renderDiagram);
    renderLoaded.mockImplementation(actual.renderLoaded);
    const container = mount(INLINE);
    await waitFor(() => {
      expect(
        container.querySelector(
          `${sel("orz-mermaid-diagram")} > svg.pele-flowchart`,
        ),
      ).not.toBeNull();
    });
    expect(
      container.querySelector(sel("orz-mermaid-diagram"))?.textContent,
    ).toContain("游戏连接或回放");
  });

  it("lays a diagram its column would shrink below 75% out again, in 40px steps", async () => {
    // Each step's drawing a little narrower than the width it was given.
    renderDiagram.mockImplementation(async (_source, { maxWidth }) =>
      maxWidth === undefined
        ? NATURAL
        : { ok: true, svg: SVG, width: maxWidth - 20, height: 400 },
    );
    const resizes: { target: Element; report: (width: number) => void }[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        callback: ResizeObserverCallback;
        constructor(callback: ResizeObserverCallback) {
          this.callback = callback;
        }
        observe(target: Element) {
          resizes.push({
            target,
            report: (width) =>
              this.callback(
                [{ target, contentRect: { width } } as ResizeObserverEntry],
                this as unknown as ResizeObserver,
              ),
          });
        }
        unobserve() {}
        disconnect() {}
      },
    );
    // The probe's width; the column is that less the diagram's p-4.
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
      1100 + 32,
    );
    const container = mount(INLINE);
    await drawn(container);
    // At 1100px, 1360px shrinks to 81%: drawn once, as written.
    expect(renderDiagram.mock.calls.map(([, o]) => o.maxWidth)).toEqual([
      undefined,
    ]);
    expect(width(container)).toBe("1360px");

    const probe = container.querySelector(
      sel("orz-mermaid-diagram"),
    )?.parentElement;
    const resize = (column: number) =>
      act(async () => {
        for (const { target, report } of resizes)
          if (target === probe) report(column + 32);
      });
    const fitted = () =>
      renderDiagram.mock.calls.slice(1).map(([, o]) => o.maxWidth);

    await resize(400);
    await waitFor(() => expect(width(container)).toBe("380px"));
    expect(fitted()).toEqual([400]);
    // Laid out in less, it still asks for its width as written, or a row it stands in would shrink
    // with it, and it with the row (UI-671).
    expect(
      container
        .querySelector<HTMLElement>(sel("orz-mermaid-diagram"))
        ?.style.getPropertyValue("--orz-diagram-natural-width"),
    ).toBe("1360px");
    // Within the step: nothing drawn again.
    await resize(439);
    expect(fitted()).toEqual([400]);
    await resize(440);
    await waitFor(() => expect(width(container)).toBe("420px"));
    expect(fitted()).toEqual([400, 440]);
    // Wide enough again: back to the drawing as written, with no new render.
    await resize(1100);
    await waitFor(() => expect(width(container)).toBe("1360px"));
    expect(fitted()).toEqual([400, 440]);
  });

  it("draws again once a frame for the web fonts that land in it", async () => {
    result.next = NATURAL;
    const container = mount(INLINE);
    await drawn(container);
    const calls = renderDiagram.mock.calls.length;
    forgetTextWidths.mockClear();
    // A font in two files, a subset each.
    act(() => {
      fontFaces.dispatchEvent(new Event("loadingdone"));
      fontFaces.dispatchEvent(new Event("loadingdone"));
    });
    expect(forgetTextWidths).toHaveBeenCalledTimes(2);
    await waitFor(() => {
      expect(renderDiagram.mock.calls.length).toBe(calls + 1);
    });
    await act(
      () =>
        new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    );
    expect(renderDiagram.mock.calls.length).toBe(calls + 1);
  });
});

describe("a mermaid source's frame", () => {
  const slot = (root: Element, name: string) =>
    root.querySelector(`[data-slot=${name}]`);

  it("is headed from the first frame by its marker and tag, and Source joins once drawn", async () => {
    let finish: () => void = () => {};
    renderDiagram.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () =>
            resolve({ ok: true, svg: SVG, width: 1360, height: 164 });
        }),
    );
    const container = mount(INLINE);
    const head = slot(container, "content-header") as HTMLElement;
    expect(head).not.toBeNull();
    expect(slot(container, "fence-tools")).toBeNull();
    expect(head.querySelector(".lucide-workflow")).not.toBeNull();
    expect(within(head).getByText("mermaid")).toBeTruthy();
    expect(within(head).queryByRole("button", { name: "Source" })).toBeNull();
    expect(within(head).getByRole("button", { name: "Copy" })).toBeTruthy();

    await act(async () => finish());
    await drawn(container);
    expect(slot(container, "content-header")).toBe(head);
    expect(within(head).getByRole("button", { name: "Source" })).toBeTruthy();
  });

  it("copies the source from its header, in either view", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const container = mount(INLINE);
    await drawn(container);
    expect(container.querySelectorAll("[data-slot=fence-frame]")).toHaveLength(
      1,
    );
    const head = slot(container, "content-header") as HTMLElement;
    vi.mocked(writeClipboard).mockClear();
    await act(async () => {
      fireEvent.click(within(head).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenLastCalledWith(DIAGRAM);
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    await act(async () => {
      fireEvent.click(within(head).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenLastCalledWith(DIAGRAM);
  });

  it("frames the source view a code renderer draws only once", async () => {
    renderDiagram.mockImplementationOnce(() => new Promise(() => {}));
    const container = mount(INLINE, {
      renderers: [mermaidContent, codeContent],
    });
    await waitFor(() => {
      expect(slot(container, "fence-frame")).not.toBeNull();
    });
    expect(container.querySelectorAll("[data-slot=fence-frame]")).toHaveLength(
      1,
    );
    expect(screen.getAllByRole("button", { name: "Copy" })).toHaveLength(1);
  });

  it("heads a titled source with its name, and a download of it beside", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const container = mount({ ...INLINE, title: "flow.mmd" });
    await drawn(container);
    const head = slot(container, "content-header") as HTMLElement;
    // The name names; it never downloads.
    const name = within(head).getByText("flow.mmd");
    expect(name.closest("a")).toBeNull();
    const download = within(head).getByRole("link", { name: "Download" });
    expect(download.getAttribute("download")).toBe("flow.mmd");
    expect(within(head).getByRole("button", { name: "Source" })).toBeTruthy();
    expect(within(head).queryByText("mermaid")).toBeNull();
  });

  it("cuts a long source, never the drawn diagram", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const text = Array.from(
      { length: FENCE_COLLAPSE_LINES + 1 },
      (_, i) => `  A${i} --> A${i + 1}`,
    ).join("\n");
    const container = mount({ ...INLINE, text: `flowchart LR\n${text}` });
    await drawn(container);
    expect(screen.queryByRole("button", { name: /^Show all/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    // The line above the arrows, flowchart LR, counts too.
    expect(
      screen.getByRole("button", {
        name: `Show all ${FENCE_COLLAPSE_LINES + 2} lines`,
      }),
    ).toBeTruthy();
  });

  it("draws inside the frame, in the fonts the frame sets", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const container = mount(INLINE);
    await drawn(container);
    const diagram = container.querySelector(sel("orz-mermaid-diagram"));
    expect(slot(container, "fence-frame")?.contains(diagram ?? null)).toBe(
      true,
    );
  });
});

describe("mermaid files", () => {
  function file(load: () => Promise<string>): ContentSource {
    return { kind: "file", name: "flow.mmd", load };
  }

  it("draws the wait while the file loads, then the diagram", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    let resolve: (text: string) => void = () => {};
    const pending = new Promise<string>((r) => {
      resolve = r;
    });
    const container = mount(
      file(() => pending),
      { className: "marked" },
    );
    const waiting = container.firstElementChild as HTMLElement | null;
    expect(waiting?.dataset.slot).toBe("content-loading");
    expect(waiting?.classList.contains("marked")).toBe(true);
    expect(renderDiagram).not.toHaveBeenCalled();

    await act(async () => resolve(DIAGRAM));
    await drawn(container);
    expect(renderDiagram).toHaveBeenCalledWith(DIAGRAM, expect.anything());
    expect(container.firstElementChild?.classList.contains("marked")).toBe(
      true,
    );

    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    const source = await screen.findByTestId("probe");
    expect(source.dataset.kind).toBe("inline");
    expect(source.dataset.lang).toBe("mermaid");
    expect(source.textContent).toBe(DIAGRAM);
  });

  it("hands its source on without the file's final newline", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const container = mount(file(async () => `${DIAGRAM}\n`));
    await drawn(container);
    fireEvent.click(screen.getByRole("button", { name: "Source" }));
    expect((await screen.findByTestId("probe")).textContent).toBe(DIAGRAM);
  });

  it("offers Retry when the file fails to load", async () => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("503 Service Unavailable"))
      .mockResolvedValue(DIAGRAM);
    const container = mount(file(load), { className: "marked" });
    expect(await screen.findByText("503 Service Unavailable")).toBeTruthy();
    expect(container.firstElementChild?.classList.contains("marked")).toBe(
      true,
    );
    expect(renderDiagram).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await drawn(container);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("mermaidContent.accepts", () => {
  const inline = (lang?: string): ContentSource => ({
    kind: "inline",
    text: "",
    lang,
  });
  const named = (name: string): ContentSource => ({ kind: "file", name });

  it.each(["document", "viewer"] as const)("decides in %s placement", (at) => {
    const accepts = (source: ContentSource) =>
      mermaidContent.accepts(source, at);
    expect(accepts(inline("mermaid"))).toBe(true);
    expect(accepts(inline("Mermaid"))).toBe(true);
    expect(accepts(inline("ts"))).toBe(false);
    expect(accepts(inline())).toBe(false);
    expect(accepts(named("a.mmd"))).toBe(true);
    expect(accepts(named("B.MERMAID"))).toBe(true);
    expect(accepts(named("a.md"))).toBe(false);
  });
});

describe("a diagram in the viewer", () => {
  const OPEN = { name: "Open in the viewer" };
  // The viewer draws through the renderers too, so it sits inside them.
  const mountInViewer = (source: ContentSource) =>
    render(
      <ContentRenderers renderers={WITH_PROBE}>
        <AttachmentViewerProvider>
          <Content source={source} placement="document" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    ).container;

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is offered only where a viewer is mounted", async () => {
    const container = mount(INLINE);
    await drawn(container);
    expect(screen.queryByRole("button", OPEN)).toBeNull();
  });

  it("is offered from the first frame, before the diagram is drawn", async () => {
    renderDiagram.mockImplementationOnce(() => new Promise(() => {}));
    const container = mountInViewer(INLINE);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    expect(within(head).getByRole("button", OPEN)).toBeTruthy();
    expect(within(head).queryByRole("button", { name: "Source" })).toBeNull();
  });

  it("stands Source left of Open, and Copy last", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    const names = within(head)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      .filter((name) => !name?.startsWith("More actions"));
    expect(names).toEqual(["Source", "Open in the viewer", "Copy"]);
  });

  it("opens the diagram alone, zoomable, titled by the fence", async () => {
    const container = mountInViewer({ ...INLINE, title: "flow.mmd" });
    await drawn(container);
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading").textContent).toBe("flow.mmd");
    const canvas = await within(dialog).findByTestId("diagram-canvas");
    await waitFor(() => {
      expect(
        canvas.querySelector(`${sel("orz-mermaid-drawing")} svg`),
      ).not.toBeNull();
    });
    expect(canvas.dataset.fit).toBeDefined();
    // Zoom controls in the title bar, and no way to open it again from here.
    expect(
      within(dialog).getByRole("button", { name: "Zoom in" }),
    ).toBeTruthy();
    expect(within(dialog).queryByRole("button", OPEN)).toBeNull();
    expect(container.querySelector(sel("orz-mermaid-diagram"))).not.toBeNull();
  });

  it("names the diagram's type in the footer, and copies its source from the title bar", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    const footer = dialog.lastElementChild as HTMLElement;
    expect(within(footer).getByText("mermaid · flowchart")).toBeTruthy();
    const bar = titleBar(dialog);
    expect(within(dialog).getAllByRole("button", { name: "Copy" })).toEqual([
      within(bar).getByRole("button", { name: "Copy" }),
    ]);
    vi.mocked(writeClipboard).mockClear();
    await act(async () => {
      fireEvent.click(within(bar).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenCalledWith(DIAGRAM);
  });

  it("is named by its tag when the fence names no file", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading").textContent).toBe("mermaid");
  });

  it("swaps the drawing for its source, flush, and takes the zoom with it", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    const canvas = await within(dialog).findByTestId("diagram-canvas");
    await waitFor(() => {
      expect(
        canvas.querySelector(`${sel("orz-mermaid-drawing")} svg`),
      ).not.toBeNull();
    });
    const bar = titleBar(dialog);
    const source = within(bar).getByRole("button", { name: "Source" });
    const zoomIn = () => within(bar).queryByRole("button", { name: "Zoom in" });
    expect(precedes(zoomIn(), source)).toBe(true);

    fireEvent.click(source);
    expect(source.getAttribute("aria-pressed")).toBe("true");
    expect(within(dialog).queryByTestId("diagram-canvas")).toBeNull();
    expect(zoomIn()).toBeNull();
    const probe = within(dialog).getByTestId("probe");
    expect(probe.textContent).toBe(DIAGRAM);
    expect(flushPane(dialog)?.contains(probe)).toBe(true);

    // Back to the drawing, the zoom returns where it stood, ahead of Source.
    fireEvent.click(source);
    expect(source.getAttribute("aria-pressed")).toBe("false");
    expect(await within(dialog).findByTestId("diagram-canvas")).toBeTruthy();
    expect(precedes(zoomIn(), source)).toBe(true);
    expect(flushPane(dialog)).toBeNull();
  });

  it("opens the viewer on the source when the block shows it", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    fireEvent.click(within(head).getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    // Drawn first, so that the source shows as chosen rather than as the
    // only thing there is to show.
    await waitFor(() => {
      expect(
        within(titleBar(dialog))
          .getByRole("button", { name: "Source" })
          .getAttribute("aria-pressed"),
      ).toBe("true");
    });
    expect(within(dialog).getByTestId("probe").textContent).toBe(DIAGRAM);
    expect(within(dialog).queryByTestId("diagram-canvas")).toBeNull();
  });

  it("opens the viewer on the drawing when the block shows it", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByTestId("diagram-canvas")).toBeTruthy();
    await waitFor(() => {
      expect(
        within(titleBar(dialog))
          .getByRole("button", { name: "Source" })
          .getAttribute("aria-pressed"),
      ).toBe("false");
    });
  });

  it("draws the viewer's diagram as written, with no column to fit", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    // The block, in its 768px column, laid the 1360px diagram out again.
    expect(renderDiagram.mock.calls.map(([, o]) => o.maxWidth)).toContain(760);
    const calls = renderDiagram.mock.calls.length;
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    const canvas = await within(dialog).findByTestId("diagram-canvas");
    await waitFor(() => {
      expect(
        canvas.querySelector(`${sel("orz-mermaid-drawing")} svg`),
      ).not.toBeNull();
    });
    const viewer = renderDiagram.mock.calls.slice(calls);
    expect(viewer.length).toBeGreaterThan(0);
    for (const [, options] of viewer) expect(options.maxWidth).toBeUndefined();
  });

  it("shows the source under the error when the viewer's render fails", async () => {
    const container = mountInViewer(INLINE);
    await drawn(container);
    result.next = { ok: false, error: "No diagram type detected" };
    fireEvent.click(screen.getByRole("button", OPEN));
    const dialog = await screen.findByRole("dialog");
    const error = await within(dialog).findByText("No diagram type detected");
    const source = within(dialog).getByTestId("probe");
    expect(source.textContent).toBe(DIAGRAM);
    expect(precedes(error, source)).toBe(true);
    // Nothing drawn to switch from.
    expect(
      within(titleBar(dialog)).queryByRole("button", { name: "Source" }),
    ).toBeNull();
    expect(
      flushPane(dialog)?.contains(within(dialog).getByTestId("probe")),
    ).toBe(true);
  });
});

describe("a mermaid file", () => {
  // Sized, as a text file has to be for a card or the viewer to draw it
  // unasked.
  const FILE: FileSource = {
    kind: "file",
    name: "flow.mmd",
    size: 120,
    load: async () => `${DIAGRAM}\n`,
  };

  beforeEach(() => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
  });

  it("in a card puts Source and Copy in the card's header and draws the diagram bare", async () => {
    const container = mount(FILE, {
      renderers: [attachmentCard(), mermaidContent, probe],
    });
    await drawn(container);
    // One frame, the card's.
    expect(
      container.querySelectorAll("[data-slot=content-frame]"),
    ).toHaveLength(1);
    expect(container.querySelector("[data-slot=fence-frame]")).toBeNull();
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    expect(head.querySelector(".lucide-workflow")).not.toBeNull();
    const source = within(head).getByRole("button", { name: "Source" });
    vi.mocked(writeClipboard).mockClear();
    await act(async () => {
      fireEvent.click(within(head).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenLastCalledWith(DIAGRAM);
    expect(
      container
        .querySelector(sel("orz-mermaid-diagram"))
        ?.parentElement?.hasAttribute("data-content-flush"),
    ).toBe(false);

    // The source fills the card edge to edge.
    fireEvent.click(source);
    const probed = await screen.findByTestId("probe");
    expect(probed.textContent).toBe(DIAGRAM);
    expect(probed.parentElement?.hasAttribute("data-content-flush")).toBe(true);
    expect(container.querySelector(sel("orz-mermaid-diagram"))).toBeNull();
    expect(within(head).getAllByRole("button", { name: "Copy" })).toHaveLength(
      1,
    );
  });

  it("in a card that does not parse shows its source under the error, with no Source", async () => {
    result.next = { ok: false, error: "No diagram type detected" };
    const container = mount(FILE, {
      renderers: [attachmentCard(), mermaidContent, probe],
    });
    const error = await screen.findByText("No diagram type detected");
    const source = screen.getByTestId("probe");
    expect(source.textContent).toBe(DIAGRAM);
    expect(precedes(error, source)).toBe(true);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    expect(within(head).queryByRole("button", { name: "Source" })).toBeNull();
  });

  it("in the viewer is the diagram alone, zoomable, with Source and Copy in the title bar", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    try {
      render(
        <ContentRenderers renderers={WITH_PROBE}>
          <AttachmentViewerProvider>
            <OpenFile file={FILE} />
          </AttachmentViewerProvider>
        </ContentRenderers>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Open the file" }));
      const dialog = await screen.findByRole("dialog");
      const canvas = await within(dialog).findByTestId("diagram-canvas");
      await waitFor(() => {
        expect(
          canvas.querySelector(`${sel("orz-mermaid-drawing")} svg`),
        ).not.toBeNull();
      });
      expect(dialog.querySelector("[data-slot=fence-frame]")).toBeNull();
      const bar = titleBar(dialog);
      expect(within(bar).getByRole("button", { name: "Zoom in" })).toBeTruthy();
      vi.mocked(writeClipboard).mockClear();
      await act(async () => {
        fireEvent.click(within(bar).getByRole("button", { name: "Copy" }));
      });
      expect(writeClipboard).toHaveBeenLastCalledWith(DIAGRAM);

      fireEvent.click(within(bar).getByRole("button", { name: "Source" }));
      const probed = within(dialog).getByTestId("probe");
      expect(probed.dataset.kind).toBe("inline");
      expect(probed.textContent).toBe(DIAGRAM);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe("a mermaid file in a card, opened in the viewer", () => {
  const file = (name: string): FileSource => ({
    kind: "file",
    name,
    size: 120,
    load: async () => `${DIAGRAM}\n`,
  });
  const FILES = [file("a.mmd"), file("b.mmd")];

  beforeEach(() => {
    result.next = { ok: true, svg: SVG, width: 1360, height: 164 };
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("opens on the source the card shows, and pages to the drawings", async () => {
    // The viewer draws through the renderers too, so it sits inside them.
    const { container } = render(
      <ContentRenderers renderers={[attachmentCard(), mermaidContent, probe]}>
        <AttachmentViewerProvider
          group={(f) => ({ items: FILES, index: FILES.indexOf(f) })}
        >
          <Content source={FILES[0] as FileSource} placement="document" />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    await drawn(container);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    fireEvent.click(within(head).getByRole("button", { name: "Source" }));
    fireEvent.click(within(head).getByLabelText("Open in the viewer"));
    const dialog = await screen.findByRole("dialog");
    const source = () =>
      within(titleBar(dialog)).getByRole("button", { name: "Source" });
    await waitFor(() => {
      expect(source().getAttribute("aria-pressed")).toBe("true");
    });
    expect(within(dialog).getByTestId("probe").textContent).toBe(DIAGRAM);
    fireEvent.click(within(dialog).getByLabelText("Next attachment"));
    expect(await within(dialog).findByTestId("diagram-canvas")).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText("Previous attachment"));
    expect(await within(dialog).findByTestId("diagram-canvas")).toBeTruthy();
    await waitFor(() => {
      expect(source().getAttribute("aria-pressed")).toBe("false");
    });
  });
});

/** Opens the viewer on one file, as an app's attachment list would. */
function OpenFile({ file }: { file: FileSource }) {
  const viewer = useAttachmentViewer();
  return (
    <button type="button" onClick={() => viewer?.open([file], 0)}>
      Open the file
    </button>
  );
}

function titleBar(dialog: HTMLElement): HTMLElement {
  return dialog.querySelector("[data-slot=dialog-title-bar]") as HTMLElement;
}

/** What fills the viewer's pane edge to edge, as the pane reads it: its child marked flush. */
function flushPane(dialog: HTMLElement): Element | null {
  return dialog.querySelector("[data-slot=dialog-body] > [data-content-flush]");
}

/** Whether `a` comes before `b` in the document. */
function precedes(a: Element | null, b: Element): boolean {
  return (
    a !== null &&
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  );
}
