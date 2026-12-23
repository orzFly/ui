import { writeClipboard } from "@orz/ui/lib/clipboard";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type ContentSource,
  ContentTitleBar,
  ContentTitleBarOutlet,
  useContentTitleBarSlot,
} from "@orz/ui-content";
import {
  AttachmentViewerProvider,
  attachmentCard,
  type FileSource,
} from "@orz/ui-content/attachment";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partCascaded } from "../../ui/test/part-css.ts";
import { MARKDOWN_RENDER_MAX_CHARS, markdownContent } from "../src/index.ts";

vi.mock("@orz/ui/lib/clipboard", () => ({ writeClipboard: vi.fn() }));

beforeEach(() => {
  vi.mocked(writeClipboard).mockReset().mockResolvedValue(true);
});

/** Stands in for `codeContent`: what draws the markdown as written. */
const source: ContentRenderer = {
  name: "source",
  accepts: (s) => s.kind === "file",
  Component: ({ source: s }) => (
    <pre data-testid="source">{s.kind === "file" ? s.name : ""}</pre>
  ),
};

const RENDERERS = [markdownContent(), source];

const doc = (text: string): ContentSource => ({
  kind: "file",
  name: "notes.md",
  load: async () => text,
});

/** A surface lending its title bar, as the viewer and the embed card do. */
function Surface({ file }: { file: ContentSource }) {
  const slot = useContentTitleBarSlot();
  return (
    <ContentRenderers renderers={RENDERERS}>
      <div data-testid="bar">
        <ContentTitleBarOutlet slot={slot} />
        <ContentTitleBarOutlet slot={slot} part="copy" />
      </div>
      <ContentTitleBar source={file} slot={slot}>
        <Content source={file} placement="viewer" />
      </ContentTitleBar>
    </ContentRenderers>
  );
}

const settle = () => act(async () => {});
const toggle = () => screen.getByRole("button", { name: "Source" });
const copies = () =>
  screen.getByTestId("bar").querySelectorAll("button[aria-label=Copy]");

async function copyFromBar() {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy" }));
  });
}

describe("markdownContent's source toggle", () => {
  it("sits in the lent title bar and swaps the rendered document for its source", async () => {
    render(<Surface file={doc("# Title")} />);
    await settle();
    expect(screen.getByRole("heading", { name: "Title" })).toBeTruthy();
    expect(screen.getByTestId("bar").contains(toggle())).toBe(true);
    expect(toggle().getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(toggle());
    expect(screen.getByTestId("source").textContent).toBe("notes.md");
    expect(screen.queryByRole("heading")).toBeNull();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle());
    expect(screen.getByRole("heading", { name: "Title" })).toBeTruthy();
  });

  it("keeps its name in either view", async () => {
    render(<Surface file={doc("# Title")} />);
    await settle();
    const before = toggle();
    fireEvent.click(before);
    expect(toggle()).toBe(before);
    expect(before.textContent).toBe("Source");
  });

  it("lends one Copy of the markdown as written, in either view", async () => {
    render(<Surface file={doc("# Title\n\nBody.")} />);
    await settle();
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenLastCalledWith("# Title\n\nBody.");

    fireEvent.click(toggle());
    expect(copies()).toHaveLength(1);
    await copyFromBar();
    expect(writeClipboard).toHaveBeenLastCalledWith("# Title\n\nBody.");
  });

  it("draws the source edge to edge, and the rendered document inset", async () => {
    render(<Surface file={doc("# Title")} />);
    await settle();
    const rendered = screen.getByRole("heading", { name: "Title" });
    expect(rendered.closest("[data-content-flush]")).toBeNull();

    fireEvent.click(toggle());
    expect(
      screen
        .getByTestId("source")
        .parentElement?.hasAttribute("data-content-flush"),
    ).toBe(true);
  });

  it("opens a document over the limit as its source, and renders it on request", async () => {
    const large = `# Big\n\n${"x".repeat(MARKDOWN_RENDER_MAX_CHARS)}`;
    render(<Surface file={doc(large)} />);
    await settle();
    expect(screen.getByTestId("source")).toBeTruthy();
    expect(screen.getByText("Too large to render automatically.")).toBeTruthy();
    expect(screen.queryByRole("heading")).toBeNull();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle());
    expect(screen.getByRole("heading", { name: "Big" })).toBeTruthy();
  });

  it("shares the viewer's pane between the note and the code below it", async () => {
    render(<Surface file={doc("x".repeat(MARKDOWN_RENDER_MAX_CHARS + 1))} />);
    await settle();
    const note = screen.getByText("Too large to render automatically.");
    const root = note.parentElement;
    expect(root?.hasAttribute("data-content-flush")).toBe(true);
    expect(partCascaded(root as Element, "height")).toBe(
      "var(--orz-attachment-pane-height, 100%)",
    );
    expect(partCascaded(note, "flex-shrink")).toBe("0");
    // The code is handed what the note leaves, as the pane's height.
    const code = screen.getByTestId("source").parentElement;
    expect(code?.parentElement).toBe(root);
    expect(partCascaded(code as Element, "flex-grow")).toBe("1");
    expect(partCascaded(code as Element, "--orz-attachment-pane-height")).toBe(
      "100cqh",
    );
  });

  it("draws no toggle and no frame for a small document no surface lends a title bar", async () => {
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Content source={doc("# Title")} placement="document" />
      </ContentRenderers>,
    );
    await settle();
    expect(screen.getByRole("heading", { name: "Title" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
    expect(container.querySelector("[data-slot=content-frame]")).toBeNull();
  });

  it("frames a large document no surface lends a title bar, Source and Copy in its header", async () => {
    const text = "x".repeat(MARKDOWN_RENDER_MAX_CHARS + 1);
    const { container } = render(
      <ContentRenderers renderers={RENDERERS}>
        <Content source={doc(text)} placement="document" />
      </ContentRenderers>,
    );
    await settle();
    const header = container.querySelector(
      "[data-slot=content-frame] [data-slot=content-header]",
    );
    expect(header?.textContent).toContain("notes.md");
    expect(header?.contains(toggle())).toBe(true);
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    const copy = header?.querySelector<HTMLElement>("button[aria-label=Copy]");
    expect(copy).toBeTruthy();
    await act(async () => {
      if (copy) fireEvent.click(copy);
    });
    expect(writeClipboard).toHaveBeenLastCalledWith(text);
    // The code fills the frame; only the note keeps an inset.
    expect(
      screen
        .getByTestId("source")
        .parentElement?.hasAttribute("data-content-flush"),
    ).toBe(true);
  });
});

describe("markdownContent in the view it was opened in", () => {
  const file = (name: string): FileSource => ({
    kind: "file",
    name,
    size: 7,
    load: async () => "# Notes",
  });
  const FILES = [file("a.md"), file("b.md")];

  function Page() {
    return (
      <ContentRenderers renderers={[attachmentCard(), ...RENDERERS]}>
        <AttachmentViewerProvider
          group={(f) => ({ items: FILES, index: FILES.indexOf(f) })}
        >
          <Content source={FILES[0] as FileSource} placement="document" />
        </AttachmentViewerProvider>
      </ContentRenderers>
    );
  }

  it("opens the viewer on the source when the card shows it, and pages to the next rendered", async () => {
    const { container } = render(<Page />);
    await settle();
    const card = container.querySelector(
      "[data-slot=content-frame]",
    ) as HTMLElement;
    fireEvent.click(within(card).getByRole("button", { name: "Source" }));
    fireEvent.click(within(card).getByLabelText("Open in the viewer"));
    await settle();
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("button", { name: "Source" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(within(dialog).getByTestId("source").textContent).toBe("a.md");
    fireEvent.click(within(dialog).getByLabelText("Next attachment"));
    await settle();
    expect(within(dialog).queryByTestId("source")).toBeNull();
    expect(within(dialog).getByRole("heading", { name: "Notes" })).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText("Previous attachment"));
    await settle();
    expect(within(dialog).queryByTestId("source")).toBeNull();
  });

  it("opens the viewer rendered when the card shows the document rendered", async () => {
    const { container } = render(<Page />);
    await settle();
    const card = container.querySelector(
      "[data-slot=content-frame]",
    ) as HTMLElement;
    fireEvent.click(within(card).getByLabelText("Open in the viewer"));
    await settle();
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog)
        .getByRole("button", { name: "Source" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(within(dialog).queryByTestId("source")).toBeNull();
  });
});
