import { ToolbarButton } from "@orz/ui/components/toolbar";
import { readPart } from "@orz/ui/names";
import { render, screen } from "@testing-library/react";
import { FileIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
import { ContentFrame, ContentHeader } from "../../src/attachment/index.ts";

const classes = (el: Element | null) => el?.className.split(/\s+/) ?? [];

const header = (container: HTMLElement) =>
  container.querySelector("[data-slot=content-header]") as HTMLElement;

describe("ContentFrame", () => {
  it("draws the card's colour in the hairline rule, handing it down", () => {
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
      ["--tw-ring-shadow", "ring-1"],
      ["--tw-ring-color", "ring-border"],
      ["background-color", "bg-card"],
      ["--background", "[--background:var(--card)]"],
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
    expect(header(container).dataset.frameBar).toBe("top");
    const frame = container.firstElementChild as Element;
    expect(partCascaded(frame, "--tw-shadow")).toBe(
      drawn("frame", "shadow-lift", "--tw-shadow"),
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
    expect(classes(name)).toEqual(
      expect.arrayContaining([
        "font-mono",
        "font-semibold",
        "text-foreground",
        "truncate",
        "min-w-0",
      ]),
    );
    expect(name.getAttribute("title")).toBe("compose.yaml");
    // The name says what the language would.
    expect(screen.queryByText("yaml")).toBeNull();
  });

  it("sets an author's own words in the body face", () => {
    render(
      <ContentHeader icon={<FileIcon />} name="Deploy run" mono={false} />,
    );
    const name = screen.getByText("Deploy run");
    expect(classes(name)).toContain("font-semibold");
    expect(classes(name)).not.toContain("font-mono");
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
    expect(classes(name ?? null)).toEqual(
      expect.arrayContaining([
        "truncate",
        "touch:overflow-x-clip",
        "touch:overflow-y-visible",
      ]),
    );
  });

  it("draws the language in place of a name, muted and at the regular weight", () => {
    render(<ContentHeader icon={<FileIcon />} lang="patch" />);
    const lang = screen.getByText("patch");
    expect(classes(lang)).toEqual(
      expect.arrayContaining([
        "font-mono",
        "font-normal",
        "text-muted-foreground",
      ]),
    );
    expect(classes(lang)).not.toContain("text-foreground");
    expect(classes(lang)).not.toContain("font-semibold");
  });

  it("draws meta after the name, untruncated", () => {
    render(<ContentHeader icon={<FileIcon />} name="a.md" meta="1.5 KB" />);
    const meta = screen.getByText("1.5 KB");
    expect(classes(meta)).toEqual(
      expect.arrayContaining(["shrink-0", "tabular-nums"]),
    );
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
    expect(classes(item)).toContain("shrink-0");
    expect(classes(item)).not.toContain("flex-1");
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
    expect(classes(header(container))).toContain("text-muted-foreground");
  });

  it("is a row tall, a hit area tall on touch", () => {
    const { container } = render(<ContentHeader icon={<FileIcon />} />);
    expect(classes(header(container))).toEqual(
      expect.arrayContaining([
        "min-h-row",
        "touch:min-h-touch",
        "border-b",
        "select-none",
      ]),
    );
  });

  it("is a lit band whose commands step their keys from it", () => {
    const { container } = render(<ContentHeader icon={<FileIcon />} />);
    expect(classes(header(container))).toEqual(
      expect.arrayContaining([
        "bg-key",
        "border-border",
        "shadow-lid",
        "[--frame-band:oklch(from_var(--card)_calc(l_+_var(--step-key))_var(--ground-c,c)_var(--ground-h,h))]",
        "*:[--card:var(--frame-band)]",
      ]),
    );
    expect(classes(header(container))).not.toContain("bg-muted");
  });
});
