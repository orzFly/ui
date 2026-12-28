import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { partCascaded } from "../../../ui/test/part-css.ts";
import {
  AttachmentLink,
  AttachmentLinkDownload,
  AttachmentViewerProvider,
  type FileSource,
} from "../../src/attachment/index.ts";
import { ContentRenderers } from "../../src/index.ts";
import { file, stubText } from "./fixtures.tsx";

const RENDERERS = [stubText];

function renderLink(target: FileSource, boxed?: boolean) {
  render(
    <ContentRenderers renderers={RENDERERS}>
      <AttachmentViewerProvider
        viewHref={(f) => `https://app.example/view/${f.name}`}
      >
        <AttachmentLink file={target} boxed={boxed} />
      </AttachmentViewerProvider>
    </ContentRenderers>,
  );
  return screen.getByRole("link");
}

const NOTES = file("notes.txt", { size: 10 });

describe("AttachmentLink", () => {
  it("draws a deleted file as the deleted mark, named by the file", () => {
    const { container } = render(
      <AttachmentLink file={{ ...NOTES, deleted: true }} className="marked">
        the notes
      </AttachmentLink>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    const mark = container.firstElementChild as HTMLElement;
    expect(mark.dataset.attachmentDeleted).toBe("");
    expect(mark.textContent).toBe("notes.txtdeleted");
    expect(mark.classList).toContain("marked");
    expect(mark.querySelector("[title]")).toBeNull();
    expect(mark.hasAttribute("title")).toBe(false);
  });

  it("links a pending file at its url, and leaves the click to the browser", () => {
    const link = renderLink({ ...NOTES, pending: true });
    expect(link.getAttribute("href")).toBe(
      "https://app.example/files/notes.txt",
    );
    expect(link.textContent).toBe("notes.txt");
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("is an anchor to viewHref, labelled and titled with the name", () => {
    const link = renderLink(NOTES);
    expect(link.getAttribute("href")).toBe(
      "https://app.example/view/notes.txt",
    );
    expect(link.getAttribute("title")).toBe("notes.txt");
    expect(link.textContent).toBe("notes.txt");
  });

  it("draws the button of a file with no address with a link's cursor, and an anchor as it is", () => {
    const { url: _, ...unaddressed } = NOTES;
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <AttachmentLink file={unaddressed} />
          <AttachmentLink file={file("log.txt", { size: 10 })} />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    const button = screen.getByRole("button", { name: "notes.txt" });
    expect(partCascaded(button, "cursor")).toBe("pointer");
    expect(partCascaded(button, "text-align")).toBe("start");
    expect(
      partCascaded(screen.getByRole("link", { name: "log.txt" }), "cursor"),
    ).toBeUndefined();
  });

  it("points at url outside a provider", () => {
    render(<AttachmentLink file={NOTES}>the notes</AttachmentLink>);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe(
      "https://app.example/files/notes.txt",
    );
    expect(link.textContent).toBe("the notes");
    // Nothing to open: a plain click stays the browser's.
    expect(fireEvent.click(link)).toBe(true);
  });

  it("opens the viewer on a plain click", () => {
    const link = renderLink(NOTES);
    expect(fireEvent.click(link)).toBe(false);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByTestId("stub").textContent).toBe("stub:notes.txt");
  });

  // happy-dom's click moves no focus, as Safari's does not on a link.
  it("takes the focus back when the viewer it opened closes (UI-249)", async () => {
    const link = renderLink(NOTES);
    fireEvent.pointerDown(link);
    fireEvent.click(link);
    expect(screen.getByRole("dialog")).toBeTruthy();

    fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

    await waitFor(() => expect(document.activeElement).toBe(link));
  });

  it.each(["ctrlKey", "metaKey", "shiftKey", "altKey"])(
    "leaves a %s click to the browser",
    (modifier) => {
      const link = renderLink(NOTES);
      expect(fireEvent.click(link, { [modifier]: true })).toBe(true);
      expect(screen.queryByRole("dialog")).toBeNull();
    },
  );

  it("never hijacks a click on a file the viewer cannot draw", () => {
    const link = renderLink(file("bundle.zip", { size: 10 }));
    expect(fireEvent.click(link)).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("draws no href for a file with nowhere to point", () => {
    render(<AttachmentLink file={{ kind: "file", name: "gone.txt" }} />);
    const anchor = screen.getByText("gone.txt").closest("a");
    expect(anchor?.hasAttribute("href")).toBe(false);
  });

  describe("a file with no address", () => {
    const load = async () => "notes";

    function renderBare(target: FileSource) {
      render(
        <ContentRenderers renderers={RENDERERS}>
          <AttachmentViewerProvider>
            <AttachmentLink file={target} boxed />
          </AttachmentViewerProvider>
        </ContentRenderers>,
      );
    }

    it("is a button the keyboard reaches, which opens the viewer", () => {
      renderBare({ kind: "file", name: "notes.txt", size: 10, load });
      expect(screen.queryByRole("link")).toBeNull();
      const button = screen.getByRole("button", { name: "notes.txt" });
      expect(button.getAttribute("type")).toBe("button");
      // Still the chip, icon and all.
      expect(button.dataset.slot).toBe("link-chip");
      expect(button.getAttribute("title")).toBe("notes.txt");
      expect(button.querySelector("svg")).toBeTruthy();
      button.focus();
      expect(document.activeElement).toBe(button);

      fireEvent.click(button);
      expect(screen.getByRole("dialog")).toBeTruthy();
      expect(screen.getByTestId("stub").textContent).toBe("stub:notes.txt");
    });

    it("stays an inert anchor when the viewer cannot draw it", () => {
      renderBare({ kind: "file", name: "bundle.zip", size: 10, load });
      expect(screen.queryByRole("button")).toBeNull();
      const anchor = screen.getByText("bundle.zip").closest("a");
      expect(anchor?.hasAttribute("href")).toBe(false);
    });
  });

  // The chip's look draws a boxed chip's skin, and a plain one's underline on hover
  // (@orz/ui's css/link-chip.css), by these.
  it("wears the skin only when boxed", () => {
    const link = renderLink(NOTES, true);
    expect(link.classList.contains("orz-link-chip")).toBe(true);
    expect(link.hasAttribute("data-boxed")).toBe(true);
  });

  it("underlines on hover when not boxed", () => {
    const link = renderLink(NOTES, false);
    expect(link.classList.contains("orz-link-chip")).toBe(true);
    expect(link.hasAttribute("data-boxed")).toBe(false);
  });

  it("wears the file's type icon", () => {
    const link = renderLink(file("bundle.zip"));
    expect(
      link.querySelector("svg")?.classList.contains("lucide-file-archive"),
    ).toBe(true);
  });
});

describe("AttachmentLinkDownload", () => {
  const drawn = (target: FileSource) =>
    render(
      <ContentRenderers renderers={RENDERERS}>
        <AttachmentViewerProvider>
          <AttachmentLink
            file={target}
            action={<AttachmentLinkDownload file={target} />}
          />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );

  it("saves the file under its name, and opens nothing", () => {
    drawn({ ...NOTES, downloadUrl: "https://app.example/save/notes.txt" });
    const download = screen.getByRole("link", { name: "Download notes.txt" });
    expect(download.getAttribute("href")).toBe(
      "https://app.example/save/notes.txt",
    );
    expect(download.getAttribute("download")).toBe("notes.txt");
    fireEvent.click(download);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "notes.txt" }));
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("saves from the file's own address where it has no other", () => {
    drawn(NOTES);
    expect(
      screen
        .getByRole("link", { name: "Download notes.txt" })
        .getAttribute("href"),
    ).toBe("https://app.example/files/notes.txt");
  });

  it("is not drawn beside a file with nowhere to save it from", () => {
    const { url: _, ...unaddressed } = NOTES;
    drawn(unaddressed);
    expect(screen.getByRole("button", { name: "notes.txt" })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("is not drawn beside a deleted file", () => {
    drawn({ ...NOTES, deleted: true });
    expect(screen.queryByRole("link")).toBeNull();
  });
});
