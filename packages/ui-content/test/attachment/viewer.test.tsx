import { ToolbarButton, ToolbarSearch } from "@orz/ui/components/toolbar";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { buttonCascaded, buttonPx, px } from "../../../ui/test/button-css.ts";
import { keysTaken } from "../../../ui/test/keys-taken.ts";
import {
  closeWindows,
  openWindow,
  ownRealm,
  renderThere,
} from "../../../ui/test/other-window.tsx";
import {
  drawn,
  partCascaded,
  partDeclaration,
} from "../../../ui/test/part-css.ts";
import {
  AttachmentViewer,
  AttachmentViewerProvider,
  type AttachmentViewerProviderProps,
  type AttachmentViewerState,
  type FileSource,
  htmlContent,
  TEXT_PREVIEW_MAX_BYTES,
  useAttachmentViewer,
  useCanPreview,
  useViewHref,
  type ViewerSource,
  videoContent,
} from "../../src/attachment/index.ts";
import {
  type ContentRenderer,
  ContentRenderers,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  preloadRenderers,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  useContentStatusBar,
  useContentTitleBar,
  useContentView,
} from "../../src/index.ts";
import { readPart } from "../../src/names.ts";
import { file, stubText } from "./fixtures.tsx";

vi.mock("@orz/ui/lib/clipboard", () => ({ writeClipboard: vi.fn() }));

beforeEach(() => {
  vi.mocked(writeClipboard).mockReset().mockResolvedValue(true);
});

// A Button draws from its CSS: what a coarse pointer gets is read from its cascade
// (button-css.ts), the ::after its hit area.
const TOUCH = { touch: true } as const;
const AFTER = { touch: true, after: true } as const;

const RENDERERS = [stubText];
const HTML = [htmlContent()];
const MEDIA = [videoContent(), stubText];

beforeAll(() => preloadRenderers([...HTML, ...MEDIA]));

const ITEMS = [
  file("a.txt", { size: 10 }),
  file("b.txt", { size: 20 }),
  file("c.txt", { size: 30 }),
];

/** The controlled viewer, holding its own index the way the provider does. */
function Controlled({ initial }: { initial: AttachmentViewerState }) {
  const [state, setState] = useState<AttachmentViewerState | null>(initial);
  return (
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewer
        state={state}
        onNavigate={(index) => setState({ ...initial, index })}
        onClose={() => setState(null)}
      />
    </ContentRenderers>
  );
}

const title = () => screen.getByRole("heading").textContent;

describe("AttachmentViewer paging", () => {
  it("pages with the buttons, wrapping at both ends", () => {
    render(<Controlled initial={{ items: ITEMS, index: 0 }} />);
    expect(title()).toBe("a.txt");
    expect(screen.getByText("1 / 3")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Previous attachment"));
    expect(title()).toBe("c.txt");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(title()).toBe("a.txt");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(title()).toBe("b.txt");
    expect(screen.getByTestId("stub").textContent).toBe("stub:b.txt");
  });

  it("pages with the arrow keys, wrapping at both ends", () => {
    render(<Controlled initial={{ items: ITEMS, index: 2 }} />);
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(title()).toBe("a.txt");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(title()).toBe("c.txt");
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(title()).toBe("b.txt");
  });

  // Alt and ← both went back a page and changed the file (UI-792).
  it("pages by no arrow with Alt, Ctrl or ⌘ held, the browser's to go back by", () => {
    render(<Controlled initial={{ items: ITEMS, index: 1 }} />);
    const dialog = screen.getByRole("dialog");
    expect(keysTaken(dialog, title)).toEqual([]);
    expect(title()).toBe("b.txt");
  });

  // The bar turns there: the file before is at its right, behind a › (UI-710).
  it("pages the way ← and → point on a page read from the right", () => {
    render(<Controlled initial={{ items: ITEMS, index: 0 }} />);
    const dialog = screen.getByRole("dialog");
    dialog.style.direction = "rtl";
    fireEvent.keyDown(dialog, { key: "ArrowLeft" });
    expect(title()).toBe("b.txt");
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(title()).toBe("a.txt");
  });

  it("lays its X out as the title row's last control", () => {
    render(<Controlled initial={{ items: ITEMS, index: 0 }} />);
    const row = screen
      .getByRole("toolbar", { name: "a.txt" })
      .querySelector("[data-slot=toolbar-row]") as HTMLElement;
    const close = within(row).getByRole("button", { name: "Close" });
    const parts = [...row.children].filter(
      (child) => !child.hasAttribute("data-toolbar-internal"),
    );
    expect(parts.at(-1)?.contains(close)).toBe(true);
    expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(1);
    fireEvent.click(close);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is a toolbar named by the file, whose arrows move between its controls rather than page", async () => {
    render(<Controlled initial={{ items: ITEMS, index: 0 }} />);
    await act(async () => {});
    const bar = screen.getByRole("toolbar", { name: "a.txt" });
    expect(bar.dataset.slot).toBe("dialog-title-bar");
    const next = screen.getByRole("button", { name: "Next attachment" });
    act(() => next.focus());
    fireEvent.keyDown(next, { key: "ArrowRight" });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(title()).toBe("a.txt");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Maximize");
    // From the body, the same key pages.
    fireEvent.keyDown(screen.getByTestId("stub"), { key: "ArrowRight" });
    expect(title()).toBe("b.txt");
  });

  it("names its controls in sentence case", () => {
    render(<Controlled initial={{ items: ITEMS, index: 0 }} />);
    for (const name of [
      "Previous attachment",
      "Next attachment",
      "Maximize",
      "Close",
    ]) {
      expect(screen.getByRole("button", { name })).toBeTruthy();
    }
    // A toggle, named the same either way, held down while it fills the window.
    const maximize = screen.getByRole("button", { name: "Maximize" });
    expect(maximize.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(maximize);
    expect(maximize.getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: "Restore size" })).toBeNull();
  });

  it("names the paging arrows and Close in tooltips", async () => {
    render(<Controlled initial={{ items: ITEMS, index: 0 }} />);
    await act(async () => {});
    const tooltips = () =>
      [...document.querySelectorAll("[data-slot=tooltip-content]")].map(
        (tooltip) => tooltip.firstChild?.textContent,
      );
    for (const name of ["Previous attachment", "Next attachment", "Close"]) {
      act(() => screen.getByRole("button", { name }).focus());
      await act(async () => {});
      expect(tooltips()).toContain(name);
    }
  });

  it("hides the counter and the paging buttons for one item", () => {
    render(
      <Controlled initial={{ items: [ITEMS[0] as FileSource], index: 0 }} />,
    );
    expect(screen.queryByText("1 / 1")).toBeNull();
    expect(screen.queryByLabelText("Next attachment")).toBeNull();
    expect(screen.queryByLabelText("Previous attachment")).toBeNull();
  });
});

describe("AttachmentViewer body", () => {
  const body = (f: FileSource) => {
    render(<Controlled initial={{ items: [f], index: 0 }} />);
    return screen.getByRole("dialog");
  };

  it("draws an in-cap text file through the registry", () => {
    const dialog = body(file("notes.txt", { size: TEXT_PREVIEW_MAX_BYTES }));
    expect(within(dialog).getByTestId("stub").textContent).toBe(
      "stub:notes.txt",
    );
  });

  // The body's room for a focus ring would come out of the height the pane
  // hands down, and a flush view sized to it would lose its foot.
  it("keeps its pane flush above and below, with none of the body's room", () => {
    const pane = body(file("notes.txt", { size: 10 })).querySelector(
      "[data-slot=dialog-body]",
    );
    if (pane === null) throw new Error("no pane");
    // The pane's own over the body's room on every side.
    for (const side of ["top", "right", "bottom", "left"]) {
      expect(partDeclaration(pane, `margin-${side}`)?.layer, side).toBe(
        "orz.context",
      );
      expect(partCascaded(pane, `margin-${side}`), side).toBe(
        drawn("dialog-body", "m-0", `margin-${side}`),
      );
      expect(partCascaded(pane, `padding-${side}`), side).toBe(
        drawn("dialog-body", "p-0", `padding-${side}`),
      );
    }
  });

  // Three quarters of the window, or what the dialog has left beside its bars (UI-736) and an on-screen
  // keyboard (UI-777).
  const ROOM =
    "max(4rem, min(75vh, calc(100dvh - 2rem - var(--orz-attachment-viewer-beside, 0px) - var(--orz-overlay-top, 0px) - var(--orz-overlay-bottom, 0px))))";
  const squeezed = (value: string | undefined) =>
    value?.replace(/\s+/g, " ").replaceAll("( ", "(").replaceAll(" )", ")");

  // On a phone on its side the bars take more than the quarter left, and a picture told 75vh was cut
  // at the pane's foot. No layout here: the heights are the test's, the room the story's
  // `MatrixPhoneOnItsSide` measures.
  it("tells its pane how much of the dialog stands beside it, and again as that changes", () => {
    const heights: Record<string, string> = {
      "attachment-viewer": "358px",
      "attachment-viewer-pane": "250.5px",
    };
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const style = real(el, pseudo);
      const part = Object.keys(heights).find((name) =>
        el.classList.contains(`orz-${name}`),
      );
      return part === undefined
        ? style
        : new Proxy(style, {
            get: (target, key) =>
              key === "height" ? heights[part] : Reflect.get(target, key),
          });
    });
    let measure = () => {};
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          measure = callback;
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    try {
      body(file("notes.txt", { size: 10 }));
      const beside = () =>
        screen
          .getByRole("dialog")
          .style.getPropertyValue("--orz-attachment-viewer-beside");
      expect(beside()).toBe("107.5px");
      heights["attachment-viewer-pane"] = "230.5px";
      measure();
      expect(beside()).toBe("127.5px");
    } finally {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    }
  });

  it("is as wide as a page, and fills the window once maximized", () => {
    body(file("notes.txt", { size: 10 }));
    const dialog = screen.getByRole("dialog");
    const pane = dialog.querySelector("[data-slot=dialog-body]") as Element;
    const size = () => ({
      width: partCascaded(dialog, "max-width", { width: "sm" }),
      height: partCascaded(dialog, "height"),
      top: partCascaded(dialog, "top"),
      shift: partCascaded(dialog, "--tw-translate-y"),
      corner: partDeclaration(dialog, "border-radius")?.layer,
      pane: squeezed(partCascaded(pane, "--orz-attachment-pane-height")),
      cap: partCascaded(pane, "max-height"),
    });
    expect(size()).toEqual({
      width: "64rem",
      height: undefined,
      top: "50%",
      shift: "calc(calc(1 / 2 * 100%) * -1)",
      corner: "orz.default",
      pane: ROOM,
      cap: "var(--orz-attachment-pane-height)",
    });
    fireEvent.click(screen.getByRole("button", { name: "Maximize" }));
    expect(size()).toEqual({
      width: "none",
      height: "100%",
      top: "0",
      shift: "0px",
      corner: "orz.context",
      pane: "100%",
      cap: "none",
    });
  });

  it("runs a view that fills its pane out to the dialog's edges, under the shade of a cut, and lets it scroll itself", () => {
    const flush: ContentRenderer = {
      name: "flush",
      accepts: () => true,
      Component: () => <div data-content-flush="" />,
    };
    render(
      <ContentRenderers renderers={[flush]}>
        <AttachmentViewer
          state={{ items: [file("a.bin")], index: 0 }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
      </ContentRenderers>,
    );
    const pane = document.querySelector("[data-slot=dialog-body]") as Element;
    expect(partCascaded(pane, "overflow")).toBe("hidden");
    expect(squeezed(partCascaded(pane, "--orz-attachment-pane-height"))).toBe(
      ROOM,
    );
    expect(partCascaded(pane, "margin-left")).toBe(
      drawn("dialog-body", "-mx-5", "margin-left"),
    );
    expect(partCascaded(pane, "border-top-width")).toBeUndefined();
    const shade = { pseudo: "::after" } as const;
    expect(partCascaded(pane, "box-shadow", shade)).toContain(
      "var(--orz-shadow-groove)",
    );
    // Over whatever the view pins to its top, and out of the pointer's way.
    expect(partCascaded(pane, "isolation")).toBe("isolate");
    expect(partCascaded(pane, "z-index", shade)).toBe("50");
    expect(partCascaded(pane, "pointer-events", shade)).toBe("none");
  });

  it("asks before drawing an over-cap text file, then draws it", () => {
    const dialog = body(file("big.txt", { size: TEXT_PREVIEW_MAX_BYTES + 1 }));
    expect(within(dialog).queryByTestId("stub")).toBeNull();
    expect(
      within(dialog).getByText("Large files aren't previewed automatically."),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByText("Preview anyway"));
    expect(within(dialog).getByTestId("stub").textContent).toBe("stub:big.txt");
  });

  it("asks again for the next over-cap file it pages to", () => {
    render(
      <Controlled
        initial={{
          items: [
            file("a.txt", { size: TEXT_PREVIEW_MAX_BYTES + 1 }),
            file("b.txt", { size: TEXT_PREVIEW_MAX_BYTES + 1 }),
          ],
          index: 0,
        }}
      />,
    );
    fireEvent.click(screen.getByText("Preview anyway"));
    expect(screen.getByTestId("stub")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(screen.queryByTestId("stub")).toBeNull();
    expect(screen.getByText("Preview anyway")).toBeTruthy();
  });

  it("refuses a text file over the hard cap", () => {
    const dialog = body(
      file("huge.txt", { size: TEXT_PREVIEW_HARD_MAX_BYTES + 1 }),
    );
    expect(within(dialog).queryByTestId("stub")).toBeNull();
    expect(within(dialog).queryByText("Preview anyway")).toBeNull();
    expect(
      within(dialog).getByText("This file is too large to preview."),
    ).toBeTruthy();
    expect(within(dialog).getByText("Previews stop at 10 MB.")).toBeTruthy();
    expect(within(dialog).getByRole("link", { name: "Download" })).toBeTruthy();
  });

  it.each([
    ["a .zip", file("bundle.zip", { size: 10 })],
    ["a size-less .txt", file("notes.txt")],
  ])(
    "shows the download pane for %s, with the title bar's one Download",
    (_, f) => {
      const dialog = body(f);
      expect(within(dialog).queryByTestId("stub")).toBeNull();
      expect(
        within(dialog).getByText("No inline preview for this file type."),
      ).toBeTruthy();
      expect(
        within(dialog).getAllByRole("link", { name: "Download" }),
      ).toHaveLength(1);
    },
  );

  it("omits Download for a file with no url", () => {
    const dialog = body({ kind: "file", name: "bundle.zip" });
    expect(within(dialog).queryByText("Download")).toBeNull();
    expect(within(dialog).queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("puts Download in the title bar, and only the type and size in the footer", () => {
    const dialog = body(file("notes.txt", { mime: "text/plain", size: 1536 }));
    const download = within(
      screen.getByRole("toolbar", { name: "notes.txt" }),
    ).getByRole("link", { name: "Download" });
    expect(download.getAttribute("href")).toBe(
      "https://app.example/files/notes.txt",
    );
    expect(download.getAttribute("download")).toBe("notes.txt");
    const footer = dialog.lastElementChild as HTMLElement;
    expect(within(footer).getByText("text/plain · 1.5 KB")).toBeTruthy();
    expect(footer.querySelector("a, button")).toBeNull();
  });

  it("names a file in monospace and marks it by its kind", () => {
    body(file("fix.patch", { mime: "text/x-patch", size: 10 }));
    const bar = screen.getByRole("toolbar", { name: "fix.patch" });
    expect(
      partCascaded(within(bar).getByText("fix.patch"), "font-family"),
    ).toBe(drawn("attachment-viewer-title", "font-mono", "font-family"));
    expect(
      bar
        .querySelector("[data-slot=module-marker] svg")
        ?.classList.contains("lucide-file-diff"),
    ).toBe(true);
  });
});

function Opener({ target, all }: { target: FileSource; all?: boolean }) {
  const viewer = useAttachmentViewer();
  return (
    <button
      type="button"
      onClick={() => (all ? viewer?.open(ITEMS, 1) : viewer?.show(target))}
    >
      open
    </button>
  );
}

function renderProvider(
  target: FileSource,
  props: Omit<AttachmentViewerProviderProps, "children"> = {},
  all = false,
) {
  render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider {...props}>
        <Opener target={target} all={all} />
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
  fireEvent.click(screen.getByText("open"));
  return screen.getByRole("dialog");
}

describe("AttachmentViewerProvider", () => {
  it("is absent outside a provider", () => {
    let seen: unknown = "unset";
    function Probe() {
      seen = useAttachmentViewer();
      return null;
    }
    render(<Probe />);
    expect(seen).toBeNull();
  });

  it("previews no pending file, and links it at its url", () => {
    const seen: [boolean, string][] = [];
    function Probe({ target }: { target: FileSource }) {
      seen.push([useCanPreview(target), useViewHref(target)]);
      return null;
    }
    const notes = file("notes.txt", { size: 10 });
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider viewHref={(f) => `/view/${f.name}`}>
          <Probe target={{ ...notes, pending: true }} />
          <Probe target={notes} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    expect(seen).toEqual([
      [false, "https://app.example/files/notes.txt"],
      [true, "/view/notes.txt"],
    ]);
  });

  it("pages through group's set from the file's index", () => {
    const target = ITEMS[1] as FileSource;
    renderProvider(target, {
      group: (f) => ({ items: ITEMS, index: ITEMS.indexOf(f) }),
    });
    expect(title()).toBe("b.txt");
    expect(screen.getByText("2 / 3")).toBeTruthy();
  });

  it("opens a file group does not know on its own", () => {
    renderProvider(file("stray.txt", { size: 1 }), { group: () => null });
    expect(title()).toBe("stray.txt");
    expect(screen.queryByLabelText("Next attachment")).toBeNull();
  });

  it("opens a set at an index", () => {
    renderProvider(ITEMS[0] as FileSource, {}, true);
    expect(title()).toBe("b.txt");
  });

  it("offers Open in new tab in the title bar when viewHref gives a URL", () => {
    renderProvider(ITEMS[0] as FileSource, {
      viewHref: (f) => `https://app.example/view/${f.name}`,
    });
    const bar = screen.getByRole("toolbar", { name: "a.txt" });
    const link = within(bar).getByRole("link", { name: "Open in new tab" });
    expect(link.getAttribute("href")).toBe("https://app.example/view/a.txt");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    // Download, then the new tab, as a block's Download stands before its ⤢.
    const links = [...bar.querySelectorAll("a")].map((a) =>
      a.getAttribute("aria-label"),
    );
    expect(links).toEqual(["Download", "Open in new tab"]);
  });

  it("leaves Open in new tab out when viewHref gives undefined", () => {
    const dialog = renderProvider(ITEMS[0] as FileSource, {
      viewHref: () => undefined,
    });
    expect(
      within(dialog).queryByRole("link", { name: "Open in new tab" }),
    ).toBeNull();
    expect(within(dialog).getByRole("link", { name: "Download" })).toBeTruthy();
  });

  it("applies its own text caps", () => {
    const dialog = renderProvider(file("notes.txt", { size: 100 }), {
      textPreviewMaxBytes: 99,
    });
    expect(within(dialog).queryByTestId("stub")).toBeNull();
    expect(within(dialog).getByText("Preview anyway")).toBeTruthy();
  });

  it("draws a large file it is told the reader agreed to, until it pages away", () => {
    const big = file("big.txt", { size: TEXT_PREVIEW_MAX_BYTES + 1 });
    const other = file("other.txt", { size: 10 });
    function Agreed() {
      const viewer = useAttachmentViewer();
      return (
        <button
          type="button"
          onClick={() => viewer?.show(big, { previewAnyway: true })}
        >
          agreed
        </button>
      );
    }
    render(
      <ContentRenderers renderers={RENDERERS}>
        {/* The group hands back copies, as an app's own list of files would. */}
        <AttachmentViewerProvider
          group={() => ({ items: [{ ...big }, { ...other }], index: 0 })}
        >
          <Agreed />
          <Opener target={big} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByText("agreed"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("stub").textContent).toBe("stub:big.txt");
    fireEvent.click(within(dialog).getByLabelText("Next attachment"));
    fireEvent.click(within(dialog).getByLabelText("Previous attachment"));
    expect(within(dialog).getByText("Preview anyway")).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByText("open"));
    expect(screen.getByText("Preview anyway")).toBeTruthy();
  });

  it("knows the file it was told the reader agreed to by its key, at another address", () => {
    const big = file("big.txt", {
      size: TEXT_PREVIEW_MAX_BYTES + 1,
      key: 7,
    });
    function Agreed() {
      const viewer = useAttachmentViewer();
      return (
        <button
          type="button"
          onClick={() => viewer?.show(big, { previewAnyway: true })}
        >
          agreed
        </button>
      );
    }
    render(
      <ContentRenderers renderers={RENDERERS}>
        {/* The app's own copy, at the address its list serves the file from. */}
        <AttachmentViewerProvider
          group={() => ({
            items: [{ ...big, url: "https://app.example/list/big.txt" }],
            index: 0,
          })}
        >
          <Agreed />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByText("agreed"));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("stub").textContent).toBe("stub:big.txt");
    expect(within(dialog).queryByText("Preview anyway")).toBeNull();
  });

  it("still refuses a file past the hard cap it is told the reader agreed to", () => {
    const huge = file("huge.txt", { size: TEXT_PREVIEW_HARD_MAX_BYTES + 1 });
    function Agreed() {
      const viewer = useAttachmentViewer();
      return (
        <button
          type="button"
          onClick={() => viewer?.show(huge, { previewAnyway: true })}
        >
          agreed
        </button>
      );
    }
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <Agreed />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByText("agreed"));
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(screen.queryByTestId("stub")).toBeNull();
  });

  it("applies its own hard cap", () => {
    const dialog = renderProvider(file("notes.txt", { size: 100 }), {
      textPreviewMaxBytes: 10,
      textPreviewHardMaxBytes: 99,
    });
    expect(
      within(dialog).getByText("This file is too large to preview."),
    ).toBeTruthy();
    expect(within(dialog).getByText("Previews stop at 99 B.")).toBeTruthy();
  });
});

describe("AttachmentViewerProvider, opening in a view", () => {
  /** Draws `.v` files and `v` text in the view it starts in, rendered by default. */
  const viewed: ContentRenderer = {
    name: "viewed",
    accepts: (source) =>
      source.kind === "inline"
        ? source.lang === "v"
        : source.name.endsWith(".v"),
    Component: function Viewed({ source }) {
      const { view } = useContentView(source, {
        initial: "rendered",
        rendered: true,
      });
      return <span data-testid="view">{view}</span>;
    },
  };
  const FILES = [file("a.v", { size: 10 }), file("b.v", { size: 10 })];
  const TEXTS: ViewerSource[] = [
    { kind: "inline", text: "a", lang: "v" },
    { kind: "inline", text: "b", lang: "v" },
  ];
  const shown = () => screen.getByTestId("view").textContent;

  function Opening({
    how,
  }: {
    how: (viewer: ReturnType<typeof useAttachmentViewer>) => void;
  }) {
    const viewer = useAttachmentViewer();
    return (
      <button type="button" onClick={() => how(viewer)}>
        open
      </button>
    );
  }

  function draw(
    how: (viewer: ReturnType<typeof useAttachmentViewer>) => void,
    props: Omit<AttachmentViewerProviderProps, "children"> = {},
  ) {
    return render(
      <ContentRenderers renderers={[viewed]}>
        <AttachmentViewerProvider
          group={() => ({ items: FILES, index: 0 })}
          {...props}
        >
          <Opening how={how} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
  }

  it("shows a file in the view it was opened in, and the next and the one paged back to in their own", () => {
    draw((viewer) => viewer?.show(FILES[0] as FileSource, { view: "source" }));
    fireEvent.click(screen.getByText("open"));
    expect(shown()).toBe("source");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(shown()).toBe("rendered");
    fireEvent.click(screen.getByLabelText("Previous attachment"));
    expect(shown()).toBe("rendered");
  });

  it("starts the next opening over, in the renderer's own view", () => {
    let view: "source" | undefined = "source";
    draw((viewer) => viewer?.show(FILES[0] as FileSource, { view }));
    fireEvent.click(screen.getByText("open"));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    view = undefined;
    fireEvent.click(screen.getByText("open"));
    expect(shown()).toBe("rendered");
  });

  it("opens text at an index in the view it was opened in, until it pages away", () => {
    draw((viewer) => viewer?.open(TEXTS, 1, { view: "source" }));
    fireEvent.click(screen.getByText("open"));
    expect(shown()).toBe("source");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(shown()).toBe("rendered");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(shown()).toBe("rendered");
  });

  it("opens a file at an index in the view it was opened in", () => {
    draw((viewer) => viewer?.open(FILES, 1, { view: "source" }));
    fireEvent.click(screen.getByText("open"));
    expect(title()).toBe("b.v");
    expect(shown()).toBe("source");
  });

  it("carries the view through an app that holds the state", () => {
    function App() {
      const [state, setState] = useState<AttachmentViewerState | null>(null);
      return (
        <ContentRenderers renderers={[viewed]}>
          <AttachmentViewerProvider
            group={() => ({ items: FILES, index: 0 })}
            // A copy, as an app that keeps the state in its router hands back.
            state={state === null ? null : { ...state }}
            onStateChange={setState}
          >
            <Opening
              how={(viewer) =>
                viewer?.show(FILES[0] as FileSource, { view: "source" })
              }
            />
          </AttachmentViewerProvider>
        </ContentRenderers>
      );
    }
    render(<App />);
    fireEvent.click(screen.getByText("open"));
    expect(shown()).toBe("source");
    fireEvent.click(screen.getByLabelText("Next attachment"));
    fireEvent.click(screen.getByLabelText("Previous attachment"));
    expect(shown()).toBe("rendered");
  });
});

describe("AttachmentViewerProvider, controlled", () => {
  const provider = (
    props: Omit<AttachmentViewerProviderProps, "children">,
    target: FileSource = ITEMS[0] as FileSource,
  ) => (
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider {...props}>
        <Opener target={target} />
      </AttachmentViewerProvider>
    </ContentRenderers>
  );

  it("asks the app to open rather than opening itself", () => {
    const onStateChange = vi.fn();
    render(
      provider(
        {
          state: null,
          onStateChange,
          group: (f) => ({ items: ITEMS, index: ITEMS.indexOf(f) }),
        },
        ITEMS[2] as FileSource,
      ),
    );
    fireEvent.click(screen.getByText("open"));
    expect(onStateChange).toHaveBeenCalledWith({ items: ITEMS, index: 2 });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("shows the state it is given, and follows it", () => {
    const { rerender } = render(
      provider({ state: { items: ITEMS, index: 1 } }),
    );
    expect(title()).toBe("b.txt");
    rerender(provider({ state: { items: ITEMS, index: 2 } }));
    expect(title()).toBe("c.txt");
    rerender(provider({ state: null }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("reports a page and a close, and leaves both to the app", () => {
    const onStateChange = vi.fn();
    render(provider({ state: { items: ITEMS, index: 0 }, onStateChange }));
    fireEvent.click(screen.getByLabelText("Next attachment"));
    expect(onStateChange).toHaveBeenLastCalledWith({ items: ITEMS, index: 1 });
    expect(title()).toBe("a.txt");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onStateChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("reports a second close the app has not answered yet", () => {
    const onStateChange = vi.fn();
    render(provider({ state: { items: ITEMS, index: 0 }, onStateChange }));
    const dialog = screen.getByRole("dialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(onStateChange.mock.calls).toEqual([[null], [null]]);
  });

  it("pages a comparison by its index", () => {
    const onStateChange = vi.fn();
    const side = (label: string) => ({
      label,
      content: <svg />,
      size: { width: 200, height: 100 },
    });
    const compare = [
      { title: "a.mmd", before: side("v1"), after: side("v2") },
      { title: "b.mmd", before: side("v2"), after: side("v3") },
    ];
    render(provider({ state: { compare, index: 0 }, onStateChange }));
    fireEvent.click(screen.getByLabelText("Next comparison"));
    expect(onStateChange).toHaveBeenCalledWith({ compare, index: 1 });
  });

  it("reports its changes when it holds the state itself", () => {
    const onStateChange = vi.fn();
    render(provider({ onStateChange }));
    fireEvent.click(screen.getByText("open"));
    expect(onStateChange).toHaveBeenCalledWith({
      items: [ITEMS[0]],
      index: 0,
    });
    expect(title()).toBe("a.txt");
  });

  it("keeps its controls when an inline onStateChange changes", () => {
    const seen = new Set<unknown>();
    function Probe() {
      seen.add(useAttachmentViewer());
      return null;
    }
    const tree = () => (
      <AttachmentViewerProvider state={null} onStateChange={() => {}}>
        <Probe />
      </AttachmentViewerProvider>
    );
    const { rerender } = render(tree());
    rerender(tree());
    expect(seen.size).toBe(1);
  });
});

describe("AttachmentViewer edges", () => {
  it("draws HTML of unknown or large size in its frame", () => {
    for (const size of [undefined, TEXT_PREVIEW_MAX_BYTES * 10]) {
      const html = file("demo.html", { mime: "text/html", size });
      const { unmount } = render(
        <ContentRenderers renderers={HTML}>
          <AttachmentViewer
            state={{ items: [html], index: 0 }}
            onNavigate={() => {}}
            onClose={() => {}}
          />
        </ContentRenderers>,
      );
      expect(
        screen.getByRole("dialog").querySelector("iframe[sandbox]"),
      ).not.toBeNull();
      unmount();
    }
  });

  it("gives each HTML file it pages to the sandbox the app picks for it", async () => {
    const renderers = [
      htmlContent({
        sandbox: (f) =>
          f.name === "own.html"
            ? "allow-scripts allow-same-origin"
            : "allow-scripts",
      }),
    ];
    await preloadRenderers(renderers);
    const items = [
      file("own.html", { mime: "text/html" }),
      file("demo.html", { mime: "text/html" }),
    ];
    function Paging() {
      const [index, setIndex] = useState(0);
      return (
        <ContentRenderers renderers={renderers}>
          <AttachmentViewer
            state={{ items, index }}
            onNavigate={setIndex}
            onClose={() => {}}
          />
        </ContentRenderers>
      );
    }
    render(<Paging />);
    const sandbox = () =>
      screen
        .getByRole("dialog")
        .querySelector("iframe")
        ?.getAttribute("sandbox");
    expect(sandbox()).toBe("allow-scripts allow-same-origin");
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(sandbox()).toBe("allow-scripts");
  });

  it("shows the download pane for text no registered renderer draws", () => {
    render(
      <AttachmentViewer
        state={{ items: [file("notes.txt", { size: 5 })], index: 0 }}
        onNavigate={() => {}}
        onClose={() => {}}
      />,
    );
    expect(
      screen.getByText("No inline preview for this file type."),
    ).toBeTruthy();
  });

  it("leaves arrow keys to a focused media element", () => {
    const onNavigate = vi.fn();
    render(
      <ContentRenderers renderers={MEDIA}>
        <AttachmentViewer
          state={{
            items: [file("clip.webm"), ITEMS[0] as FileSource],
            index: 0,
          }}
          onNavigate={onNavigate}
          onClose={() => {}}
        />
      </ContentRenderers>,
    );
    const picture = screen
      .getByRole("dialog")
      .querySelector('[data-slot="media-screen"]');
    fireEvent.keyDown(picture as HTMLElement, { key: "ArrowRight" });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "ArrowRight" });
    expect(onNavigate).toHaveBeenCalledWith(1);
  });

  it("stays closed for an index outside the set", () => {
    render(
      <AttachmentViewer
        state={{ items: ITEMS, index: 3 }}
        onNavigate={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("AttachmentViewer, lending its bars", () => {
  /**
   * Draws `.rep` files: reports "0x10 · 4 bytes" in the status line it is lent, and with
   * `.bar.rep` puts a button in the title bar, with `.find.rep` a search.
   */
  const reporter: ContentRenderer = {
    name: "reporter",
    accepts: (source) => source.kind === "file" && source.name.endsWith(".rep"),
    Component: ({ source }) => {
      const status = useContentStatusBar(source);
      const bar = useContentTitleBar(source);
      const name = source.kind === "file" ? source.name : "";
      return (
        <>
          <span data-testid="reporter">{name}</span>
          {status !== undefined && (
            <ContentTitleBarControls slot={status}>
              <span>0x10 · 4 bytes</span>
            </ContentTitleBarControls>
          )}
          {bar !== undefined && name.endsWith(".bar.rep") && (
            <ContentTitleBarControls slot={bar}>
              <ToolbarButton aria-label="Tool">
                <svg aria-hidden />
              </ToolbarButton>
            </ContentTitleBarControls>
          )}
          {bar !== undefined && name.endsWith(".find.rep") && (
            <ContentTitleBarControls slot={bar}>
              <ToolbarSearch label="Find in file" />
            </ContentTitleBarControls>
          )}
        </>
      );
    },
  };

  function Lending({ items }: { items: FileSource[] }) {
    const [state, setState] = useState<AttachmentViewerState | null>({
      items,
      index: 0,
    });
    return (
      <ContentRenderers renderers={[reporter, stubText]}>
        <AttachmentViewer
          state={state}
          onNavigate={(index) => setState({ items, index })}
          onClose={() => setState(null)}
        />
      </ContentRenderers>
    );
  }

  const status = () =>
    document.querySelector<HTMLElement>("[data-slot=viewer-status]");
  const dot = () =>
    partCascaded(status() as Element, "--tw-content", { pseudo: "::before" });
  const separators = () =>
    screen
      .getByRole("toolbar", { name: /\.(rep|txt)$/ })
      .querySelectorAll("[data-slot=toolbar-separator]");

  it("draws what the renderer reports after the type and size, parted by a dot", () => {
    render(
      <Lending
        items={[
          file("dump.rep", { mime: "application/octet-stream", size: 4 }),
        ]}
      />,
    );
    expect(screen.getByText("application/octet-stream · 4 B")).toBeTruthy();
    expect(status()?.textContent).toBe("0x10 · 4 bytes");
    expect(dot()).toBe('" · "');
  });

  it("draws no dot before a report with no type or size", () => {
    render(<Lending items={[file("dump.rep")]} />);
    expect(status()?.textContent).toBe("0x10 · 4 bytes");
    expect(dot()).toBeUndefined();
  });

  it("leaves the footer as it was while nothing is reported", () => {
    render(
      <Lending items={[file("a.txt", { mime: "text/plain", size: 10 })]} />,
    );
    expect(status()?.childNodes).toHaveLength(0);
    expect(partCascaded(status() as Element, "display")).toBe("none");
  });

  it("parts the item's own commands from the viewer's by a rule, whenever it has any", async () => {
    render(
      <Lending
        items={[
          file("a.txt", { size: 10, url: undefined }),
          file("tools.bar.rep", { url: undefined }),
          file("b.txt", { size: 10 }),
        ]}
      />,
    );
    await act(async () => {});
    // Nothing lent, nothing to download.
    expect(separators()).toHaveLength(0);
    fireEvent.click(screen.getByLabelText("Next attachment"));
    await act(async () => {});
    expect(screen.getByRole("button", { name: "Tool" })).toBeTruthy();
    expect(separators()).toHaveLength(1);
    fireEvent.click(screen.getByLabelText("Next attachment"));
    await act(async () => {});
    expect(screen.queryByRole("button", { name: "Tool" })).toBeNull();
    expect(screen.getByRole("link", { name: "Download" })).toBeTruthy();
    expect(separators()).toHaveLength(1);
  });

  it("keeps the focus out of a search in the title bar on open, and still pages", async () => {
    render(
      <Lending items={[file("log.find.rep"), file("b.txt", { size: 10 })]} />,
    );
    await act(async () => {});
    const search = screen.getByRole("searchbox", { name: "Find in file" });
    const dialog = screen.getByRole("dialog");
    expect(document.activeElement).not.toBe(search);
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: "ArrowRight" });
    expect(title()).toBe("b.txt");
  });

  describe.each([
    { realm: false, where: "" },
    { realm: true, where: ", of its own realm" },
  ])("in another window$where (UI-466)", ({ realm }) => {
    afterEach(closeWindows);
    if (realm) ownRealm();

    it("leaves the arrow keys to a field the body draws", () => {
      const form: ContentRenderer = {
        name: "form",
        accepts: (source) =>
          source.kind === "file" && source.name.endsWith(".form"),
        Component: () => <input aria-label="Note" />,
      };
      const other = openWindow();
      const onNavigate = vi.fn();
      renderThere(
        other,
        <ContentRenderers renderers={[form, stubText]}>
          <AttachmentViewer
            state={{
              items: [file("a.form"), file("b.txt", { size: 10 })],
              index: 0,
            }}
            onNavigate={onNavigate}
            onClose={() => {}}
          />
        </ContentRenderers>,
      );
      const note = other.querySelector('[aria-label="Note"]') as HTMLElement;
      fireEvent.keyDown(note, { key: "ArrowRight" });
      expect(onNavigate).not.toHaveBeenCalled();
    });
  });
});

describe("AttachmentViewer, inline text", () => {
  const SOURCE = "flowchart LR\n  A --> B";
  const inline = (
    extra: { type?: string; title?: string; lang?: string } = {},
  ) =>
    render(
      <Controlled
        initial={{
          items: [{ kind: "inline", text: SOURCE, lang: "mermaid", ...extra }],
          index: 0,
        }}
      />,
    );
  const footer = () =>
    screen.getByRole("dialog").lastElementChild as HTMLElement;

  it("names the language and type in the footer, and copies the text from the title bar", async () => {
    inline({ type: "flowchart" });
    expect(within(footer()).getByText("mermaid · flowchart")).toBeTruthy();
    expect(footer().querySelector("a, button")).toBeNull();
    const bar = screen.getByRole("toolbar", { name: "mermaid" });
    await act(async () => {
      fireEvent.click(within(bar).getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenCalledWith(SOURCE);
  });

  it("names the language alone in the footer when it gives no type", () => {
    inline();
    expect(within(footer()).getByText("mermaid")).toBeTruthy();
  });

  it("draws no footer for text with neither a language nor a type", () => {
    inline({ lang: undefined });
    expect(
      screen.getByRole("dialog").querySelector("[data-slot=viewer-status]"),
    ).toBeNull();
  });

  it.each([
    [{ title: "flow.mmd" }, "flow.mmd"],
    [{}, "mermaid"],
    [{ lang: undefined }, "text"],
  ])("names the item as its block's header does: %o is %s", (extra, name) => {
    inline(extra);
    const title = screen.getByRole("heading");
    expect(title.textContent).toBe(name);
    expect(partCascaded(within(title).getByText(name), "font-family")).toBe(
      drawn("attachment-viewer-title", "font-mono", "font-family"),
    );
  });

  it("marks the item by its tag's kind", () => {
    inline({ lang: "diff" });
    const marker = screen
      .getByRole("toolbar", { name: "diff" })
      .querySelector("[data-slot=module-marker] svg");
    expect(marker?.classList.contains("lucide-file-diff")).toBe(true);
  });

  it("copies what the renderer lent instead, drawing one Copy", async () => {
    // Lends the text with a mark, so its Copy is told from the viewer's own.
    const lender: ContentRenderer = {
      name: "lender",
      accepts: (source) => source.kind === "inline",
      Component: ({ source }) => {
        const slot = useContentTitleBar(source);
        return slot === undefined || source.kind !== "inline" ? null : (
          <ContentTitleBarCopy slot={slot} text={`lent:${source.text}`} />
        );
      },
    };
    render(
      <ContentRenderers renderers={[lender]}>
        <AttachmentViewer
          state={{
            items: [{ kind: "inline", text: SOURCE, lang: "mermaid" }],
            index: 0,
          }}
          onNavigate={() => {}}
          onClose={() => {}}
        />
      </ContentRenderers>,
    );
    await act(async () => {});
    const copies = screen.getAllByRole("button", { name: "Copy" });
    expect(copies).toHaveLength(1);
    await act(async () => {
      fireEvent.click(copies[0] as HTMLElement);
    });
    expect(writeClipboard).toHaveBeenCalledWith(`lent:${SOURCE}`);
  });
});

describe("AttachmentViewer footer", () => {
  it("gives a comparison's per-side actions a touch target", () => {
    const image = (name: string) =>
      ({
        label: name,
        file: file(`${name}.png`, { mime: "image/png" }),
        size: { width: 4, height: 3 },
      }) as const;
    render(
      <Controlled
        initial={{
          compare: [{ before: image("v1"), after: image("v2") }],
          index: 0,
        }}
      />,
    );
    const action = screen.getByRole("link", { name: "Download v1" });
    const HIT = { touch: true, pseudo: "::after" } as const;
    expect(px(partCascaded(action, "min-height", HIT) as string)).toBe(36);
    expect(partCascaded(action, "position", HIT)).toBe("absolute");
    // The title bar has no Download of its own for a pair: the footer says
    // which side each acts on.
    expect(screen.queryByRole("link", { name: "Download" })).toBeNull();
  });

  it("gives the title bar's links a touch target", () => {
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider
          viewHref={(f) => `https://app.example/view/${f.name}`}
        >
          <Opener target={ITEMS[0] as FileSource} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByText("open"));
    for (const name of ["Open in new tab", "Download"]) {
      const link = screen.getByRole("link", { name });
      expect(buttonCascaded(link, "contain", TOUCH), name).toBe("layout");
      expect(buttonCascaded(link, "content", AFTER), name).toBe('""');
      for (const side of ["min-width", "min-height"])
        expect(buttonPx(link, side, AFTER), `${name} ${side}`).toBe(
          px("var(--orz-spacing-touch)"),
        );
    }
  });
});

describe("AttachmentViewer, a comparison's side alone", () => {
  // happy-dom lays nothing out; the canvas measures as 800×600.
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  });
  afterEach(() => vi.restoreAllMocks());

  const shot = (label: string) => ({
    label,
    file: file(`${label}.png`, { mime: "image/png" }),
    size: { width: 400, height: 300 },
  });
  const PAIRS = [
    { before: shot("v1"), after: shot("v2") },
    { before: shot("v2"), after: shot("v3") },
  ];

  /** The sides on view: the panes side by side, or the layers not hidden. */
  const showing = () => {
    const layers = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="compare-layer"]'),
    ];
    const panes = [
      ...document.querySelectorAll<HTMLElement>('[data-slot="compare-pane"]'),
    ];
    return (
      layers.length > 0
        ? layers.filter((layer) => !layer.hasAttribute("inert"))
        : panes
    ).map(
      (element) =>
        readPart(element, layers.length > 0 ? "compare-layer" : "compare-pane")
          ?.side,
    );
  };

  function Openers() {
    const viewer = useAttachmentViewer();
    return (
      <>
        <button
          type="button"
          onClick={() => viewer?.openCompare(PAIRS, 0, { solo: "after" })}
        >
          alone
        </button>
        <button type="button" onClick={() => viewer?.openCompare(PAIRS, 0)}>
          both
        </button>
      </>
    );
  }

  it("opens on the side openCompare names, keeps it through paging, and forgets it on closing", () => {
    render(
      <AttachmentViewerProvider>
        <Openers />
      </AttachmentViewerProvider>,
    );
    fireEvent.click(screen.getByText("alone"));
    expect(showing()).toEqual(["after"]);
    fireEvent.click(screen.getByLabelText("Next comparison"));
    expect(showing()).toEqual(["after"]);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByText("both"));
    expect(showing()).toEqual(["before", "after"]);
  });

  it("opens on the state's side alone", () => {
    render(
      <AttachmentViewer
        state={{ compare: PAIRS, index: 0, solo: "before" }}
        onNavigate={() => {}}
        onClose={() => {}}
      />,
    );
    expect(showing()).toEqual(["before"]);
  });

  it("reads the state's side only as it opens", () => {
    const viewer = () => (
      <AttachmentViewer
        state={{ compare: PAIRS, index: 0, solo: "before" }}
        onNavigate={() => {}}
        onClose={() => {}}
      />
    );
    const { rerender } = render(viewer());
    fireEvent.click(
      screen.getByRole("button", { name: "Show only v1 400×300" }),
    );
    expect(showing()).toEqual(["before", "after"]);
    rerender(viewer());
    expect(showing()).toEqual(["before", "after"]);
  });
});
