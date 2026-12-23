import { ToolbarButton } from "@orz/ui/components/toolbar";
import { readPart } from "@orz/ui/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonCascaded, buttonPx, px } from "../../../ui/test/button-css.ts";
import { drawn, partCascaded, partPx } from "../../../ui/test/part-css.ts";
import { DocumentCard } from "../../src/attachment/index.ts";
import {
  type ContentSource,
  ContentTitleBarControls,
  ContentTitleBarCopy,
  ContentTitleBarMeta,
  type ContentView,
  useContentTitleBar,
  useContentView,
} from "../../src/index.ts";

// A Button draws from its CSS: what a coarse pointer gets is read from its cascade
// (button-css.ts), the ::after its hit area.
const TOUCH = { touch: true } as const;
const AFTER = { touch: true, after: true } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

/** Every element measures `height`, in a window 800px tall: past 1.5 times the cut at 600. */
function measure(height: number) {
  vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
    height,
  );
}

const bar = () => document.querySelector("[data-slot=content-collapse-bar]");

const SOURCE: ContentSource = { kind: "file", name: "a.t" };

/** Puts a "tool" button in the title bar lent for `SOURCE`, and lends it `copy` to copy. */
function Tool({ copy }: { copy?: string }) {
  const slot = useContentTitleBar(SOURCE);
  return slot ? (
    <>
      <ContentTitleBarControls slot={slot}>
        <ToolbarButton>tool</ToolbarButton>
      </ContentTitleBarControls>
      <ContentTitleBarCopy slot={slot} text={copy} />
    </>
  ) : null;
}

const HREF = "https://app.example/view/spec.md";

describe("DocumentCard", () => {
  it("draws the title bar's controls, header actions, download, expand and Copy in that order", async () => {
    const { container } = render(
      <DocumentCard
        name="spec.md"
        meta="1.5 KB"
        headerActions={<ToolbarButton>v3</ToolbarButton>}
        titleBarFor={SOURCE}
        href={HREF}
        downloadUrl="https://app.example/files/spec.md"
        onExpand={() => {}}
      >
        <Tool copy="# Spec" />
      </DocumentCard>,
    );
    const tool = await screen.findByRole("button", { name: "tool" });
    // A part of the header's own row, as the card's buttons are.
    expect(tool.parentElement?.dataset.slot).toBe("toolbar-row");
    const header = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    const labels = [...header.querySelectorAll("button, a")]
      .filter((el) => !el.closest("[data-toolbar-internal]"))
      .map((el) => el.getAttribute("aria-label") ?? el.textContent)
      // The name, which opens the viewer too.
      .slice(1);
    expect(labels).toEqual([
      "tool",
      "v3",
      "Download",
      "Open in the viewer",
      "Copy",
    ]);
    expect(screen.getByText("1.5 KB")).toBeTruthy();
    expect(header.querySelector("[data-slot=module-marker] svg")).not.toBe(
      null,
    );
  });

  it("draws no Copy while the body lends nothing to copy", async () => {
    render(
      <DocumentCard name="spec.md" titleBarFor={SOURCE}>
        <Tool />
      </DocumentCard>,
    );
    await screen.findByRole("button", { name: "tool" });
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("draws download and expand as small toolbar buttons, download still a link", () => {
    render(
      <DocumentCard
        name="spec.md"
        downloadUrl="https://app.example/files/spec.md"
        onExpand={() => {}}
      >
        body
      </DocumentCard>,
    );
    const download = screen.getByLabelText("Download");
    expect(download.tagName).toBe("A");
    expect(download.getAttribute("href")).toBe(
      "https://app.example/files/spec.md",
    );
    // With no address to link to, ⤢ is a button.
    const expand = screen.getByLabelText("Open in the viewer");
    expect(expand.tagName).toBe("BUTTON");
    for (const control of [download, expand]) {
      expect(control.dataset.slot).toBe("toolbar-button");
      expect(readPart(control, "button")?.size).toBe("icon-xs");
      // An icon button's hit area and the room it keeps beside it on touch:
      // its layout contained, a ::after of at least the touch spacing each
      // way, and the room as its margin on either side.
      expect(buttonCascaded(control, "contain", TOUCH)).toBe("layout");
      expect(buttonCascaded(control, "content", AFTER)).toBe('""');
      for (const side of ["min-width", "min-height"])
        expect(buttonPx(control, side, AFTER), side).toBe(
          px("var(--orz-spacing-touch)"),
        );
      for (const side of ["margin-left", "margin-right"])
        expect(buttonCascaded(control, side, TOUCH), side).toBe(
          "var(--orz-hit-room)",
        );
    }
  });

  it("links the name and the expand button to href, a plain click calling onExpand", () => {
    const onExpand = vi.fn();
    render(
      <DocumentCard name="spec.md" href={HREF} onExpand={onExpand}>
        body
      </DocumentCard>,
    );
    const name = screen.getByRole("link", { name: "spec.md" });
    const expand = screen.getByRole("link", { name: "Open in the viewer" });
    for (const link of [name, expand]) {
      expect(link.getAttribute("href")).toBe(HREF);
      expect(link.hasAttribute("aria-haspopup")).toBe(false);
    }
    expect(name.getAttribute("title")).toBe("spec.md");
    expect(fireEvent.click(expand)).toBe(false);
    expect(fireEvent.click(name)).toBe(false);
    expect(onExpand).toHaveBeenCalledTimes(2);
    // A modified click is the browser's: the link opens in a new tab.
    expect(fireEvent.click(name, { ctrlKey: true })).toBe(true);
    expect(onExpand).toHaveBeenCalledTimes(2);
  });

  it("calls onExpand from the expand button with no href, the name plain text", () => {
    const onExpand = vi.fn();
    render(
      <DocumentCard name="spec.md" onExpand={onExpand}>
        body
      </DocumentCard>,
    );
    fireEvent.click(screen.getByLabelText("Open in the viewer"));
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(screen.getByText("spec.md").tagName).toBe("SPAN");
    expect(screen.getByText("spec.md").getAttribute("title")).toBe("spec.md");
  });

  it("gives the name a hit area on touch, cut short only along its line", () => {
    render(
      <DocumentCard name="spec.md" href={HREF} onExpand={() => {}}>
        body
      </DocumentCard>,
    );
    const name = screen.getByRole("link", { name: "spec.md" });
    expect(partCascaded(name, "position")).toBe("relative");
    // A document it stands in underlines every link, 2px off.
    expect(partCascaded(name, "text-decoration-line")).toBe("none");
    expect(partCascaded(name, "text-underline-offset")).toBe("auto");
    expect(partCascaded(name, "overflow")).toBe("hidden");
    // Across, then down.
    expect(partCascaded(name, "overflow", TOUCH)).toBe("clip visible");
    const area = { pseudo: "::after", touch: true } as const;
    expect(partPx(name, "min-width", area)).toBe(
      px("var(--orz-spacing-touch)"),
    );
    expect(partPx(name, "min-height", area)).toBe(
      px("var(--orz-spacing-touch)"),
    );
    expect(
      partCascaded(name, "min-height", { pseudo: "::after" }),
    ).toBeUndefined();
  });

  it("names its header by the file and puts the name link in the arrow-key order", async () => {
    render(
      <DocumentCard name="spec.md" href={HREF} onExpand={() => {}}>
        body
      </DocumentCard>,
    );
    await act(async () => {});
    const header = screen.getByRole("toolbar", { name: "spec.md" });
    const name = screen.getByRole("link", { name: "spec.md" });
    // The header's one Tab stop, the first in its arrow-key order.
    expect(name.tabIndex).toBe(0);
    expect(
      screen.getByRole("link", { name: "Open in the viewer" }).tabIndex,
    ).toBe(-1);
    expect(header.contains(name)).toBe(true);
  });

  it("draws no expand controls without onExpand", () => {
    render(<DocumentCard name="spec.md">body</DocumentCard>);
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText("spec.md").tagName).toBe("SPAN");
  });

  it("links the name to href without onExpand, leaving the click to the browser", () => {
    render(
      <DocumentCard name="spec.md" href={HREF}>
        body
      </DocumentCard>,
    );
    const name = screen.getByRole("link", { name: "spec.md" });
    expect(name.getAttribute("href")).toBe(HREF);
    expect(fireEvent.click(name)).toBe(true);
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
  });

  it("opens from the name alone with onOpenName, drawing no expand controls", () => {
    measure(1000);
    const onOpenName = vi.fn();
    render(
      <DocumentCard name="spec.md" href={HREF} onOpenName={onOpenName}>
        body
      </DocumentCard>,
    );
    const name = screen.getByRole("link", { name: "spec.md" });
    expect(fireEvent.click(name)).toBe(false);
    expect(onOpenName).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Open in the viewer")).toBeNull();
    // A long body shows the rest in place: the bar does not lead to the viewer.
    expect(screen.queryByRole("button", { name: /in the viewer/ })).toBeNull();
  });

  it("opens a long body in the viewer from its bar", () => {
    measure(1000);
    const onExpand = vi.fn();
    render(
      <DocumentCard name="spec.md" onExpand={onExpand}>
        body
      </DocumentCard>,
    );
    const show = screen.getByRole("button", { name: "Show all in the viewer" });
    expect(show).toBe(bar());
    expect(show.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(show);
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Show less" })).toBeNull();
    expect(screen.queryByText("Show full document")).toBeNull();
  });

  it("shows the rest of a long body in place without onExpand", () => {
    measure(1000);
    render(<DocumentCard name="spec.md">body</DocumentCard>);
    const show = screen.getByRole("button", { name: "Show all" });
    expect(show.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(show);
    expect(show.getAttribute("aria-expanded")).toBe("true");
    expect(show.textContent).toBe("Show less");
  });

  it("names the lines the bar shows in place when given them", () => {
    measure(1000);
    render(
      <DocumentCard name="spec.ts" lines={312}>
        body
      </DocumentCard>,
    );
    expect(
      screen.getByRole("button", { name: "Show all 312 lines" }),
    ).toBeTruthy();
  });

  it("draws a short body whole, with no bar", () => {
    measure(500);
    render(<DocumentCard name="spec.md">body</DocumentCard>);
    expect(bar()).toBeNull();
  });

  it("puts className on the frame, and leaves its spacing to the document", () => {
    const { container } = render(
      <DocumentCard name="spec.md" className="marked">
        body
      </DocumentCard>,
    );
    const frame = container.firstElementChild as HTMLElement;
    expect(frame.dataset.slot).toBe("content-frame");
    expect(frame.classList.contains("marked")).toBe(true);
    expect(frame.classList.contains("my-2")).toBe(false);
  });

  it("pads its body, but not around a view that fills it", () => {
    render(
      <DocumentCard name="spec.md">
        <div data-content-flush="" data-testid="flush" />
      </DocumentCard>,
    );
    render(
      <DocumentCard name="notes.md">
        <div data-testid="padded" />
      </DocumentCard>,
    );
    // Drawn by CSS: the padding gives way to a flush child.
    const padding = (child: string) =>
      partCascaded(
        screen.getByTestId(child).parentElement as HTMLElement,
        "padding-top",
      );
    expect(padding("padded")).toBe(
      drawn("document-card-body", "p-3", "padding-top"),
    );
    expect(padding("flush")).toBe(
      drawn("document-card-body", "p-0", "padding-top"),
    );
  });

  it("says what the body lends for its meta after its own, beside the name", async () => {
    function Count() {
      const slot = useContentTitleBar(SOURCE);
      return slot ? (
        <ContentTitleBarMeta slot={slot}>12 lines</ContentTitleBarMeta>
      ) : null;
    }
    const { container, rerender } = render(
      <DocumentCard name="a.log" meta="1.0 KB" titleBarFor={SOURCE}>
        <Count />
      </DocumentCard>,
    );
    const meta = await screen.findByText("1.0 KB · 12 lines");
    const header = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    expect(meta.closest("[data-slot=toolbar-item]")).toBe(
      header.querySelector("[data-slot=toolbar-item]"),
    );
    rerender(
      <DocumentCard name="a.log" titleBarFor={SOURCE}>
        <Count />
      </DocumentCard>,
    );
    expect(screen.getByText("12 lines")).toBeTruthy();
    rerender(
      <DocumentCard name="a.log" meta="1.0 KB" titleBarFor={SOURCE}>
        {null}
      </DocumentCard>,
    );
    expect(screen.getByText("1.0 KB")).toBeTruthy();
    expect(screen.queryByText(/12 lines/)).toBeNull();
  });

  describe("opening the document in the view it shows", () => {
    /** Draws `SOURCE` in `initial`, reporting its view to the header it is lent. */
    function Viewed({ initial }: { initial: ContentView }) {
      const { view } = useContentView(SOURCE, { initial, rendered: true });
      return <span>{view}</span>;
    }

    it("hands onExpand the view from ⤢, the bar and the name", async () => {
      measure(1000);
      const onExpand = vi.fn();
      render(
        <DocumentCard
          name="spec.md"
          titleBarFor={SOURCE}
          href={HREF}
          onExpand={onExpand}
        >
          <Viewed initial="source" />
        </DocumentCard>,
      );
      await act(async () => {});
      fireEvent.click(screen.getByRole("link", { name: "Open in the viewer" }));
      fireEvent.click(
        screen.getByRole("button", { name: "Show all in the viewer" }),
      );
      fireEvent.click(screen.getByRole("link", { name: "spec.md" }));
      expect(onExpand.mock.calls).toEqual([
        [{ view: "source" }],
        [{ view: "source" }],
        [{ view: "source" }],
      ]);
    });

    it("hands onExpand no view when the body reports none", () => {
      const onExpand = vi.fn();
      render(
        <DocumentCard name="spec.md" titleBarFor={SOURCE} onExpand={onExpand}>
          <Tool />
        </DocumentCard>,
      );
      fireEvent.click(screen.getByLabelText("Open in the viewer"));
      expect(onExpand).toHaveBeenCalledWith({ view: undefined });
    });
  });
});
