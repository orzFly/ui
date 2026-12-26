import { ToolbarButton } from "@orz/ui/components/toolbar";
import { readPart } from "@orz/ui/names";
import { render, screen } from "@testing-library/react";
import { FileIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import { drawn, partCascaded, partPx } from "../../../ui/test/part-css.ts";
import { ContentFrame, ContentHeader } from "../../src/attachment/index.ts";

/** Holds each property of a header's text to the class it was written in. */
function expectDrawn(
  el: Element,
  looks: readonly (readonly [property: string, from: string])[],
) {
  for (const [property, from] of looks)
    expect(partCascaded(el, property), property).toBe(
      drawn("toolbar-item-text", from, property),
    );
}

const header = (container: HTMLElement) =>
  container.querySelector("[data-slot=content-header]") as HTMLElement;

describe("ContentFrame", () => {
  it("draws a block in the card's colour in a groove, handing the colour down", () => {
    const { container } = render(
      <ContentFrame className="marked" data-testid="frame">
        body
      </ContentFrame>,
    );
    const frame = screen.getByTestId("frame");
    expect(frame).toBe(container.firstElementChild);
    expect(frame.dataset.slot).toBe("content-frame");
    expect(readPart(frame, "frame")).toEqual({});
    expect(frame.classList).toContain("marked");
    for (const [property, from] of [
      ["border-top-width", "border-(length:--orz-spacing-lip)"],
      ["background-color", "bg-card"],
      ["--orz-background", "[--orz-background:var(--orz-card)]"],
      ["overflow", "overflow-clip"],
    ] as const)
      expect(partCascaded(frame, property), property).toBe(
        drawn("frame", from, property),
      );
  });

  it("is a Frame, its header the frame's lid", () => {
    const { container } = render(
      <ContentFrame>
        <ContentHeader icon={<FileIcon />} name="a.md" />
      </ContentFrame>,
    );
    expect(readPart(header(container), "frame-bar")).toEqual({ side: "top" });
    // Under the header the block's corners are the groove's floor, not the block's colour.
    const frame = container.firstElementChild as Element;
    expect(partCascaded(frame, "--orz-frame-lid")).toBe(
      "var(--orz-frame-floor)",
    );
  });

  it("takes a caller's data-slot", () => {
    const { container } = render(
      <ContentFrame data-slot="fence-frame">body</ContentFrame>,
    );
    expect(container.querySelector("[data-slot=fence-frame]")).not.toBeNull();
  });
});

describe("ContentHeader", () => {
  it("draws the icon in the module marker", () => {
    const { container } = render(
      <ContentHeader icon={<FileIcon data-testid="icon" />} name="a.ts" />,
    );
    const marker = header(container).querySelector("[data-slot=module-marker]");
    expect(marker?.contains(screen.getByTestId("icon"))).toBe(true);
  });

  it("draws a name in monospace and semibold in the text colour, truncated, whole in its title", () => {
    render(
      <ContentHeader icon={<FileIcon />} name="compose.yaml" lang="yaml" />,
    );
    const name = screen.getByText("compose.yaml");
    expectDrawn(name, [
      ["font-family", "font-mono"],
      ["font-weight", "font-semibold"],
      ["color", "text-foreground"],
    ]);
    // Cut short on one line, as the toolbar draws an item's text.
    for (const [property, value] of [
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["white-space", "nowrap"],
      ["text-overflow", "ellipsis"],
    ] as const)
      expect(partCascaded(name, property), property).toBe(value);
    expect(name.getAttribute("title")).toBe("compose.yaml");
    // The name says what the language would.
    expect(screen.queryByText("yaml")).toBeNull();
  });

  it("sets an author's own words in the body face", () => {
    render(
      <ContentHeader icon={<FileIcon />} name="Deploy run" mono={false} />,
    );
    const name = screen.getByText("Deploy run");
    expectDrawn(name, [["font-weight", "font-semibold"]]);
    expect(partCascaded(name, "font-family")).toBeUndefined();
  });

  it("leaves the title to a name that is not text", () => {
    render(
      <ContentHeader
        icon={<FileIcon />}
        name={<a href="#compose.yaml">compose.yaml</a>}
      />,
    );
    const name = screen.getByRole("link").parentElement;
    expect(name?.hasAttribute("title")).toBe(false);
  });

  it("cuts the name short only along its line on touch, leaving a link's hit area in it whole", () => {
    render(
      <ContentHeader
        icon={<FileIcon />}
        name={<a href="#compose.yaml">compose.yaml</a>}
      />,
    );
    const name = screen.getByRole("link").parentElement;
    expect(name?.dataset.slot).toBe("toolbar-item-text");
    const text = name as HTMLElement;
    expect(partCascaded(text, "text-overflow")).toBe("ellipsis");
    expect(partCascaded(text, "overflow")).toBe("hidden");
    // Across, then down.
    expect(partCascaded(text, "overflow", { touch: true })).toBe(
      "clip visible",
    );
  });

  it("draws the language in place of a name, muted and at the regular weight", () => {
    render(<ContentHeader icon={<FileIcon />} lang="patch" />);
    const lang = screen.getByText("patch");
    expectDrawn(lang, [
      ["font-family", "font-mono"],
      ["font-weight", "font-normal"],
      ["color", "text-muted-foreground"],
    ]);
  });

  it("draws meta after the name, untruncated", () => {
    render(<ContentHeader icon={<FileIcon />} name="a.md" meta="1.5 KB" />);
    const meta = screen.getByText("1.5 KB");
    expect(partCascaded(meta, "flex-shrink")).toBe("0");
    expectDrawn(meta, [["--tw-numeric-spacing", "tabular-nums"]]);
    expect(screen.getByText("a.md").nextElementSibling).toBe(meta);
  });

  it("is a toolbar named by the name, which holds the marker, name and meta in one item", () => {
    render(
      <ContentHeader icon={<FileIcon />} name="a.md" meta="1.5 KB">
        <ToolbarButton aria-label="Copy">
          <FileIcon />
        </ToolbarButton>
      </ContentHeader>,
    );
    const bar = screen.getByRole("toolbar", { name: "a.md" });
    expect(bar.dataset.slot).toBe("content-header");
    const item = screen.getByText("a.md").closest("[data-slot=toolbar-item]");
    expect(item?.querySelector("[data-slot=module-marker]")).not.toBeNull();
    expect(item?.contains(screen.getByText("1.5 KB"))).toBe(true);
  });

  it("leaves a focused link's ring room inside the name's cut, and gives it back to the row", () => {
    render(<ContentHeader icon={<FileIcon />} name="a.md" />);
    const name = screen.getByText("a.md");
    // The ring's width and its offset, 2px each.
    for (const side of ["top", "right", "bottom", "left"]) {
      expect(partPx(name, `padding-${side}`), side).toBe(4);
      expect(partPx(name, `margin-${side}`), side).toBe(-4);
    }
  });

  it("is named by the language without a name, and by nothing without either", () => {
    const { unmount } = render(<ContentHeader icon={<FileIcon />} lang="ts" />);
    expect(screen.getByRole("toolbar", { name: "ts" })).toBeTruthy();
    unmount();
    const { container } = render(<ContentHeader icon={<FileIcon />} />);
    expect(header(container).hasAttribute("aria-labelledby")).toBe(false);
  });

  it("holds a marker with no name beside it at its width, the room after it a spacer's", () => {
    const { container, unmount } = render(
      <ContentHeader icon={<FileIcon />}>
        <ToolbarButton aria-label="Copy">
          <FileIcon />
        </ToolbarButton>
      </ContentHeader>,
    );
    const item = header(container)
      .querySelector("[data-slot=module-marker]")
      ?.closest("[data-slot=toolbar-item]") as HTMLElement;
    expect(item.hasAttribute("data-flex")).toBe(false);
    expect(partCascaded(item, "flex-shrink")).toBe("0");
    expect(partCascaded(item, "flex-grow")).toBeUndefined();
    const spacer = header(container).querySelector(
      "[data-slot=toolbar-spacer]",
    );
    expect(spacer).not.toBeNull();
    expect(
      item.compareDocumentPosition(spacer as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    unmount();
    // Named, the name's item takes the room itself.
    const named = render(<ContentHeader icon={<FileIcon />} name="a.md" />);
    expect(
      header(named.container).querySelector("[data-slot=toolbar-spacer]"),
    ).toBeNull();
  });

  it("puts its commands in its row as they are, in its colour for them", () => {
    const { container } = render(
      <ContentHeader icon={<FileIcon />} name="a.md">
        <ToolbarButton aria-label="Copy">
          <FileIcon />
        </ToolbarButton>
      </ContentHeader>,
    );
    const end = screen.getByRole("button", { name: "Copy" }).parentElement;
    expect(end?.dataset.slot).toBe("toolbar-row");
    // Muted on the strip, which the buttons take until hovered.
    expect(partCascaded(header(container), "color")).toBe(
      drawn("frame-bar", "text-muted-foreground", "color"),
    );
  });

  it("is a row tall, on touch a hit area and the lip under it", () => {
    const { container } = render(
      <ContentFrame>
        <ContentHeader icon={<FileIcon />} />
        <div>body</div>
      </ContentFrame>,
    );
    const bar = header(container);
    for (const [property, from] of [
      ["min-height", "min-h-row"],
      ["padding-bottom", "p-lip"],
      ["user-select", "select-none"],
    ] as const)
      expect(partCascaded(bar, property), property).toBe(
        drawn("frame-bar", from, property),
      );
    expect(partCascaded(bar, "min-height", { touch: true })).toBe(
      "calc(var(--orz-spacing-touch) + var(--orz-spacing-lip))",
    );
  });

  it("has its words in the middle of the groove where no block is under it", () => {
    const { container } = render(
      <ContentFrame>
        <ContentHeader icon={<FileIcon />} name="a.md" />
      </ContentFrame>,
    );
    const bar = header(container);
    expect(partCascaded(bar, "padding-bottom")).toBe(
      partCascaded(bar, "padding-top"),
    );
  });

  it("is the groove itself, whose commands stand on it as blocks of the card's colour", () => {
    const { container } = render(<ContentHeader icon={<FileIcon />} />);
    const bar = header(container);
    for (const [property, value] of [
      ["background-color", "var(--orz-frame-floor)"],
      ["--orz-frame-floor", "var(--orz-color-groove)"],
      ["--orz-frame-band", "var(--orz-card)"],
      ["border-bottom-width", undefined],
    ] as const)
      expect(partCascaded(bar, property), property).toBe(value);
    const row = bar.querySelector(":scope > [data-slot=toolbar-row]");
    if (row === null) throw new Error("no row");
    expect(partCascaded(row, "--orz-card")).toBe("var(--orz-frame-band)");
  });
});
