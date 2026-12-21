import { Toolbar, ToolbarButton } from "@orz/ui/components/toolbar";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import { readPart } from "@orz/ui/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { FileIcon } from "lucide-react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubToolbarLayout } from "../../../ui/test/stub-toolbar-layout.ts";
import {
  ContentCopy,
  ContentDownload,
  ContentHeader,
  ContentName,
  ContentOpen,
  ContentSourceToggle,
} from "../../src/attachment/index.ts";

vi.mock("@orz/ui/lib/clipboard", () => ({ writeClipboard: vi.fn() }));

beforeEach(() => {
  vi.mocked(writeClipboard).mockReset().mockResolvedValue(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const HREF = "https://app.example/view/ci.yaml";

/** The lucide glyph an element draws, read off its own class. */
const glyph = (el: Element) =>
  [...(el.querySelector("svg")?.classList ?? [])].find(
    (c) => c.startsWith("lucide-") && c !== "lucide-icon",
  );

describe("ContentCopy", () => {
  it("is a Copy button of its own outside a bar, at the chip's size", async () => {
    render(<ContentCopy text="const a = 1;" />);
    const copy = screen.getByRole("button", { name: "Copy" });
    expect(readPart(copy, "button")?.size).toBe("icon-xs");
    expect(glyph(copy)).toBe("lucide-copy");
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(writeClipboard).toHaveBeenCalledWith("const a = 1;");
  });

  it("takes the bar's size in a bar", () => {
    render(
      <Toolbar size="xs" pane={false} aria-label="bar">
        <ContentCopy text="x" />
      </Toolbar>,
    );
    expect(
      readPart(screen.getByRole("button", { name: "Copy" }), "button")?.size,
    ).toBe("icon-xs");
  });

  it("reads a function's text at the press", async () => {
    let text = "before";
    render(<ContentCopy text={() => text} />);
    text = "after";
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy" }));
    });
    expect(writeClipboard).toHaveBeenCalledWith("after");
  });
});

describe("ContentDownload", () => {
  it("is a link that downloads the file at its address", () => {
    render(<ContentDownload href={HREF} name="ci.yaml" />);
    const link = screen.getByRole("link", { name: "Download" });
    expect(link.getAttribute("href")).toBe(HREF);
    expect(link.getAttribute("download")).toBe("ci.yaml");
    expect(glyph(link)).toBe("lucide-download");
  });

  it("saves text as a file of its own, freed when it goes", () => {
    const create = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:app.example/1");
    const revoke = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(() => {});
    const { unmount } = render(
      <ContentDownload text={"a: 1"} name="ci.yaml" />,
    );
    const link = screen.getByRole("link", { name: "Download" });
    expect(link.getAttribute("href")).toBe("blob:app.example/1");
    expect(link.getAttribute("download")).toBe("ci.yaml");
    expect(create).toHaveBeenCalledTimes(1);
    unmount();
    expect(revoke).toHaveBeenCalledWith("blob:app.example/1");
  });
});

describe("ContentOpen", () => {
  it("is a link to the block whose plain click opens the viewer", () => {
    const onOpen = vi.fn();
    render(<ContentOpen href={HREF} onOpen={onOpen} />);
    const open = screen.getByRole("link", { name: "Open in the viewer" });
    expect(open.getAttribute("href")).toBe(HREF);
    expect(open.hasAttribute("aria-haspopup")).toBe(false);
    expect(glyph(open)).toBe("lucide-maximize-2");
    expect(fireEvent.click(open)).toBe(false);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("leaves a modified click to the browser", () => {
    const onOpen = vi.fn();
    render(<ContentOpen href={HREF} onOpen={onOpen} />);
    const open = screen.getByRole("link", { name: "Open in the viewer" });
    expect(fireEvent.click(open, { ctrlKey: true })).toBe(true);
    expect(fireEvent.click(open, { button: 1 })).toBe(true);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("is a button without an address", () => {
    const onOpen = vi.fn();
    render(<ContentOpen onOpen={onOpen} />);
    const open = screen.getByRole("button", { name: "Open in the viewer" });
    expect(open.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

describe("ContentSourceToggle", () => {
  it("keeps its name either way, held down while the source shows", () => {
    const onToggle = vi.fn();
    const { rerender } = render(
      <ContentSourceToggle on={false} onToggle={onToggle} />,
    );
    const toggle = screen.getByRole("button", { name: "Source" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(glyph(toggle)).toBe("lucide-code");
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);

    rerender(<ContentSourceToggle on onToggle={onToggle} />);
    expect(
      screen
        .getByRole("button", { name: "Source" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("is a ghost key of the bar, its word one that hides to fit", () => {
    render(
      <Toolbar size="xs" pane={false} aria-label="bar">
        <ContentSourceToggle on onToggle={() => {}} />
      </Toolbar>,
    );
    const toggle = screen.getByRole("button", { name: "Source" });
    expect(readPart(toggle, "button")?.variant).toBe("ghost");
    expect(toggle.querySelector("[data-slot=toolbar-label]")?.textContent).toBe(
      "Source",
    );
  });
});

describe("the commands' order into the ⋯", () => {
  it("sets a view's tools, Download and ⤢ away before Source, and Copy last", async () => {
    const layout = stubToolbarLayout(1000);
    try {
      render(
        <Toolbar size="xs" pane={false} aria-label="bar">
          <ToolbarButton aria-label="Wrap lines">
            <FileIcon />
          </ToolbarButton>
          <ContentSourceToggle on={false} onToggle={() => {}} />
          <ContentDownload href={HREF} name="ci.yaml" />
          <ContentOpen href={HREF} onOpen={() => {}} />
          <ContentCopy text="a: 1" />
        </Toolbar>,
      );
      await act(async () => {});
      const parts = [
        ...document.querySelectorAll<HTMLElement>(
          "[data-slot=toolbar-row] > [data-slot=toolbar-button]",
        ),
      ];
      const name = (el: HTMLElement) =>
        el.getAttribute("aria-label") ?? el.textContent;
      // Each part, by the widest bar it no longer stands in.
      const gone = new Map<string, number>();
      for (let width = 400; width >= 0; width -= 4) {
        await layout.resize(width);
        for (const part of parts) {
          if (part.hasAttribute("data-overflowed") && !gone.has(name(part)))
            gone.set(name(part), width);
        }
      }
      const order = [...gone].sort((a, b) => b[1] - a[1]).map(([n]) => n);
      expect(order[0]).toBe("Download");
      expect(order.slice(1, 3).sort()).toEqual(
        ["Open in the viewer", "Wrap lines"].sort(),
      );
      expect(order.slice(3)).toEqual(["Source", "Copy"]);
    } finally {
      layout.restore();
    }
  });
});

describe("ContentName", () => {
  it("links to the block, opening the viewer on a plain click, whole in its title", () => {
    const onOpen = vi.fn();
    render(
      <ContentName href={HREF} onOpen={onOpen}>
        ci.yaml
      </ContentName>,
    );
    const name = screen.getByRole("link", { name: "ci.yaml" });
    expect(name.getAttribute("href")).toBe(HREF);
    expect(name.getAttribute("title")).toBe("ci.yaml");
    expect(fireEvent.click(name)).toBe(false);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(fireEvent.click(name, { metaKey: true })).toBe(true);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("follows its link where nothing opens it in place", () => {
    render(<ContentName href={HREF}>ci.yaml</ContentName>);
    expect(fireEvent.click(screen.getByRole("link"))).toBe(true);
  });

  it("is plain text without an address, never a download", () => {
    const { container } = render(
      <ContentName href="" onOpen={() => {}}>
        ci.yaml
      </ContentName>,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.querySelector("[download]")).toBeNull();
    expect(screen.getByText("ci.yaml").getAttribute("title")).toBe("ci.yaml");
  });

  it("stands in the header's name, which the arrow keys reach", () => {
    render(
      <ContentHeader
        icon={<FileIcon />}
        name={
          <ContentName href={HREF} onOpen={() => {}}>
            ci.yaml
          </ContentName>
        }
      />,
    );
    const name = screen.getByRole("link", { name: "ci.yaml" });
    expect(name.parentElement?.dataset.slot).toBe("toolbar-item-text");
    expect(screen.getByRole("toolbar", { name: "ci.yaml" })).toBeTruthy();
  });
});
