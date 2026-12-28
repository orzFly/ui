import { frameBarClass } from "@orz/ui/components/frame";
import { ToolbarButton } from "@orz/ui/components/toolbar";
import { writeClipboard } from "@orz/ui/lib/clipboard";
import { readPart } from "@orz/ui/names";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buttonCascaded } from "../../ui/test/button-css.ts";
import { drawn, partCascaded, putAway } from "../../ui/test/part-css.ts";
import { FenceFrame, useInFenceFrame } from "../src/fence-frame.tsx";

// Its own toast on a failure is @orz/ui's to test; the frame only has to
// claim nothing when it fails.
vi.mock("@orz/ui/lib/clipboard", () => ({ writeClipboard: vi.fn() }));

beforeEach(() => {
  vi.mocked(writeClipboard).mockReset().mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const TEXT = "const a = 1;\nconst b = 2;";

const slot = (root: Element, name: string) =>
  root.querySelector(`[data-slot=${name}]`);

/** The lucide glyph an element draws, read off its own class. */
const glyph = (el: Element | null | undefined) =>
  [...(el?.querySelector("svg")?.classList ?? [])].find(
    (c) => c.startsWith("lucide-") && c !== "lucide-icon",
  );

function liveText(container: HTMLElement): string {
  return container.querySelector("[aria-live]")?.textContent ?? "";
}

/** Blob URLs for a Download, each made as `blob:x`; the spy that sees them freed. */
function blobs() {
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
  return { revoke };
}

/** A strip's least height under a finger: a hit area, and the lip between it and the block. */
const LID_ON_TOUCH =
  "calc(var(--orz-spacing-touch, 36px) + var(--orz-spacing-lip, .3125rem))";

describe("FenceFrame", () => {
  it("draws a block whose one command is Copy with a chip where the pointer hovers, and the header band elsewhere", () => {
    const { container } = render(
      <FenceFrame text={TEXT} lang="ts">
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    const tools = slot(container, "fence-tools");
    expect(slot(tools as Element, "fence-lang")?.textContent).toBe("ts");
    const copy = screen.getByRole("button", { name: "Copy" });
    // Copy takes the strip's colour, as it takes a header's: a ghost button mixes its ink from the
    // one around it.
    expect(partCascaded(copy, "color")).toMatch(/\bcurrentcolor\b/i);
    // The strip is no bar: Copy keeps its size.
    expect(readPart(copy, "button")?.size).toBe("icon-xs");
    expect(slot(container, "content-header")).toBeNull();
  });

  describe("its strip", () => {
    const draw = () => {
      const { container } = render(
        <FenceFrame text={TEXT} lang="ts">
          <pre>{TEXT}</pre>
        </FenceFrame>,
      );
      const tools = slot(container, "fence-tools") as Element;
      return { frame: slot(container, "fence-frame") as Element, tools };
    };

    it("is a chip over the corner where the pointer hovers, up only while the block is hovered or holds the focus", () => {
      const { frame, tools } = draw();
      expect(partCascaded(tools, "position")).toBe("absolute");
      // On the right on a page read from the right too: code starts at the left on any (UI-725).
      expect(partCascaded(tools, "right")).toBe(".25rem");
      expect(partCascaded(tools, "inset-inline-end")).toBeUndefined();
      expect(partCascaded(tools, "background-color")).toBe(
        "var(--orz-popover)",
      );
      expect(partCascaded(tools, "--orz-card")).toBe("var(--orz-popover)");
      // Off the code by a shadow alone, whose first layer is a ring: it has no border of its own.
      expect(partCascaded(tools, "--tw-shadow")).toBe(
        "var(--orz-shadow-raised-hover)",
      );
      expect(partCascaded(tools, "border-top-width")).toBeUndefined();
      expect(partCascaded(tools, "min-height")).toBeUndefined();
      expect(partCascaded(tools, "opacity")).toBe("0");
      frame.setAttribute("data-hover", "");
      expect(partCascaded(tools, "opacity")).toBe("1");
      frame.removeAttribute("data-hover");
      frame.setAttribute("data-focus-within", "");
      expect(partCascaded(tools, "opacity")).toBe("1");
    });

    it("is the band a header is where nothing hovers, a hit area tall", () => {
      const { tools } = draw();
      const band = document.createElement("div");
      band.className = frameBarClass("top");
      const touch = { touch: true };
      for (const property of [
        "border-bottom-width",
        "padding-top",
        "padding-bottom",
        "box-shadow",
        "font-size",
        "color",
        "--orz-frame-band",
      ])
        expect(partCascaded(tools, property, touch), property).toBe(
          partCascaded(band, property, touch),
        );
      // The floor of the groove the block stands in, whose corners it cuts.
      expect(partCascaded(tools, "background-color", touch)).toBe(
        "var(--orz-color-groove)",
      );
      const corners = { ...touch, pseudo: "::before" } as const;
      for (const property of ["top", "height", "background-image"])
        expect(partCascaded(tools, property, corners), property).toBe(
          partCascaded(band, property, corners),
        );
      expect(partCascaded(tools, "position", touch)).toBe("relative");
      expect(partCascaded(tools, "opacity", touch)).toBeUndefined();
      expect(partCascaded(tools, "min-height", touch)).toBe(LID_ON_TOUCH);
      // Copy stands on the band as a header's commands do.
      const copy = tools.querySelector("button") as Element;
      expect(partCascaded(copy, "--orz-card", touch)).toBe(
        "var(--orz-frame-band)",
      );
      // The frame clips 2px past Copy there, as past what stands on any lid (UI-608).
      const ring = (touch: boolean) =>
        partCascaded(copy, "outline-offset", { touch, focusVisible: true });
      expect(ring(true)).toBe("0");
      expect(ring(false)).toBe("var(--orz-focus-offset)");
    });

    it("says what the block is by its tag alone, in the UI's face, and is not printed", () => {
      const { tools } = draw();
      const marker = slot(tools, "module-marker") as Element;
      expect(putAway(marker)).toBe(true);
      expect(putAway(marker, { touch: true })).toBe(true);
      expect(
        partCascaded(slot(tools, "fence-lang") as Element, "font-family"),
      ).toBeUndefined();
      expect(putAway(tools)).toBe(false);
      expect(putAway(tools, { print: true })).toBe(true);
    });
  });

  it("names an untagged block `text`", () => {
    const { container } = render(
      <FenceFrame text={TEXT}>
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    expect(slot(container, "fence-lang")?.textContent).toBe("text");
  });

  it("copies the text and says so on the button for 1.5 s", async () => {
    vi.useFakeTimers();
    const { container } = render(
      <FenceFrame text={TEXT} lang="ts">
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    const copy = screen.getByRole("button", { name: "Copy" });
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(writeClipboard).toHaveBeenCalledWith(TEXT);
    expect(copy.hasAttribute("data-copied")).toBe(true);
    expect(liveText(container)).toBe("Copied");

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(copy.hasAttribute("data-copied")).toBe(false);
    expect(liveText(container)).toBe("");
  });

  it("claims nothing when there is no clipboard", async () => {
    vi.mocked(writeClipboard).mockResolvedValue(false);
    const { container } = render(
      <FenceFrame text={TEXT}>
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    const copy = screen.getByRole("button", { name: "Copy" });
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(copy.hasAttribute("data-copied")).toBe(false);
    expect(liveText(container)).toBe("");
  });

  it("cuts a collapsible block behind a bar that names its lines and shows them in place", () => {
    const { container } = render(
      <FenceFrame text={TEXT} collapsible>
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    const bar = screen.getByRole("button", { name: "Show all 2 lines" });
    expect(bar.dataset.slot).toBe("content-collapse-bar");
    expect(slot(container, "content-collapse")?.textContent).toBe(TEXT);
    // No scroller to tab to, and no Expand above.
    expect(container.querySelector("[tabindex]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Expand" })).toBeNull();

    fireEvent.click(bar);
    expect(bar.getAttribute("aria-expanded")).toBe("true");
    expect(bar.textContent).toBe("Show less");
  });

  it("has no bar when not collapsible", () => {
    render(
      <FenceFrame text={TEXT}>
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });

  it("measures a block whose length is not known up front", () => {
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
      1000,
    );
    render(
      <FenceFrame text={TEXT} collapsible="measure">
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    // A measured block is not counted in lines.
    expect(screen.getByRole("button", { name: "Show all" })).toBeTruthy();
  });

  it("opens the block from ⤢ given onOpen, its bar still showing the rest in place", () => {
    const onOpen = vi.fn();
    const { container } = render(
      <FenceFrame text={TEXT} lang="ts" collapsible onOpen={onOpen}>
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    // A command past Copy heads the block, on every pointer.
    expect(slot(container, "content-header")).not.toBeNull();
    expect(slot(container, "fence-tools")).toBeNull();
    const open = screen.getByRole("button", { name: "Open in the viewer" });
    expect(open.hasAttribute("aria-haspopup")).toBe(false);
    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledTimes(1);
    const bar = screen.getByRole("button", { name: "Show all 2 lines" });
    fireEvent.click(bar);
    expect(bar.getAttribute("aria-expanded")).toBe("true");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("sends its bar to the viewer given openOnCut, with no ⤢ of its own", () => {
    const openOnCut = vi.fn();
    render(
      <FenceFrame text={TEXT} collapsible openOnCut={openOnCut}>
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    expect(
      screen.queryByRole("button", { name: "Open in the viewer" }),
    ).toBeNull();
    const bar = screen.getByRole("button", { name: "Show all in the viewer" });
    expect(bar.getAttribute("aria-haspopup")).toBe("dialog");
    fireEvent.click(bar);
    expect(openOnCut).toHaveBeenCalledTimes(1);
    expect(bar.hasAttribute("aria-expanded")).toBe(false);
  });

  it("heads a named block with its name as text, and a Download of it freed on unmount", () => {
    const { revoke } = blobs();
    const { container, unmount } = render(
      <FenceFrame text={TEXT} lang="yaml" title="compose.yaml">
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    const head = slot(container, "content-header");
    if (head === null) throw new Error("no header");
    expect(partCascaded(head, "user-select")).toBe(
      drawn("frame-bar", "select-none", "user-select"),
    );
    expect(slot(container, "fence-tools")).toBeNull();
    // The name names; it never downloads.
    const name = [...(head?.querySelectorAll("[title]") ?? [])].find(
      (el) => el.textContent === "compose.yaml",
    );
    expect(name?.getAttribute("title")).toBe("compose.yaml");
    for (const [property, from] of [
      ["font-family", "font-mono"],
      ["font-weight", "font-semibold"],
    ] as const)
      expect(partCascaded(name as Element, property), property).toBe(
        drawn("toolbar-item-text", from, property),
      );
    expect(head?.querySelector("a")?.textContent).not.toBe("compose.yaml");
    const download = screen.getByRole("link", { name: "Download" });
    expect(download.getAttribute("download")).toBe("compose.yaml");
    expect(download.getAttribute("href")).toBe("blob:x");
    expect(head?.contains(download)).toBe(true);
    // A code file's icon, in the module marker.
    expect(glyph(slot(head as Element, "module-marker"))).toBe(
      "lucide-file-code-corner",
    );
    // The filename says what the tag would.
    expect(
      [...container.querySelectorAll("span")].some(
        (span) => span.textContent === "yaml",
      ),
    ).toBe(false);
    expect(screen.getByRole("button", { name: "Copy" })).toBeTruthy();

    unmount();
    expect(revoke).toHaveBeenCalledWith("blob:x");
  });

  it("links a file's name and ⤢ to its address, and downloads the file from where it lives", () => {
    const { revoke } = blobs();
    const onOpen = vi.fn();
    const { container } = render(
      <FenceFrame
        text={TEXT}
        title="fix.patch"
        href="https://app.example/files/fix.patch"
        downloadUrl="https://app.example/raw/fix.patch"
        onOpen={onOpen}
      >
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    const head = slot(container, "content-header") as HTMLElement;
    const name = screen.getByRole("link", { name: "fix.patch" });
    expect(head.contains(name)).toBe(true);
    expect(name.getAttribute("href")).toBe(
      "https://app.example/files/fix.patch",
    );
    expect(name.getAttribute("title")).toBe("fix.patch");
    // A plain click opens the viewer rather than leaving the page.
    fireEvent.click(name);
    expect(onOpen).toHaveBeenCalledTimes(1);
    const open = screen.getByRole("link", { name: "Open in the viewer" });
    expect(open.getAttribute("href")).toBe(
      "https://app.example/files/fix.patch",
    );
    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledTimes(2);
    // The file itself, not a blob of the text.
    const download = screen.getByRole("link", { name: "Download" });
    expect(download.getAttribute("href")).toBe(
      "https://app.example/raw/fix.patch",
    );
    expect(download.getAttribute("download")).toBe("fix.patch");
    expect(revoke).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("stands its commands in one order, Copy last and a part of the header's row", async () => {
    blobs();
    render(
      <FenceFrame
        text={TEXT}
        title="compose.yaml"
        onOpen={() => {}}
        actions={<ToolbarButton type="button" aria-label="Wrap lines" />}
      >
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    await act(async () => {});
    const head = screen.getByRole("toolbar", { name: "compose.yaml" });
    const row = head.querySelector("[data-slot=toolbar-row]");
    const order = ["Wrap lines", "Download", "Open in the viewer", "Copy"];
    expect(
      [...(row?.children ?? [])]
        .map((el) => el.getAttribute("aria-label"))
        .filter((name) => name !== null && order.includes(name)),
    ).toEqual(order);
    const copy = screen.getByRole("button", { name: "Copy" });
    expect(copy.parentElement).toBe(row);
    // At the header's size, as its other commands are.
    expect(readPart(copy, "button")?.size).toBe("icon-xs");
    // Its tooltip says what it does; no title doubles it.
    expect(copy.hasAttribute("title")).toBe(false);
    expect(
      screen
        .getByRole("button", { name: "Open in the viewer" })
        .hasAttribute("title"),
    ).toBe(false);
    // One Tab stop in the header, the first of its commands.
    expect(screen.getByRole("button", { name: "Wrap lines" }).tabIndex).toBe(0);
    expect(copy.tabIndex).toBe(-1);
  });

  it("draws no strip, and no Copy, when it is given no text", () => {
    const { container } = render(
      <FenceFrame lang="ts">
        <pre>{TEXT}</pre>
      </FenceFrame>,
    );
    expect(slot(container, "fence-tools")).toBeNull();
    expect(slot(container, "content-header")).toBeNull();
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("heads a block given an icon, naming it by its tag, muted", () => {
    const { container } = render(
      <FenceFrame icon={<svg data-testid="icon" />} lang="patch">
        <div />
      </FenceFrame>,
    );
    const head = slot(container, "content-header");
    expect(
      slot(head as Element, "module-marker")?.contains(
        screen.getByTestId("icon"),
      ),
    ).toBe(true);
    const lang = screen.getByText("patch");
    expect(head?.contains(lang)).toBe(true);
    for (const [property, from] of [
      ["font-family", "font-mono"],
      ["font-weight", "font-normal"],
      ["color", "text-muted-foreground"],
    ] as const)
      expect(partCascaded(lang, property), property).toBe(
        drawn("toolbar-item-text", from, property),
      );
    expect(slot(container, "fence-tools")).toBeNull();
  });

  it("picks its marker from its tag, or from its title's extension", () => {
    const { container } = render(
      <>
        <FenceFrame text={TEXT} lang="diff">
          <div />
        </FenceFrame>
        <FenceFrame text={TEXT} title="notes.md">
          <div />
        </FenceFrame>
      </>,
    );
    expect(
      glyph(slot(slot(container, "fence-tools") as Element, "module-marker")),
    ).toBe("lucide-file-diff");
    expect(
      glyph(
        slot(slot(container, "content-header") as Element, "module-marker"),
      ),
    ).toBe("lucide-file-text");
  });

  it("leaves its controls' hit areas whole inside the frame on touch", () => {
    blobs();
    const { container } = render(
      <>
        <FenceFrame text={TEXT} lang="ts">
          <div />
        </FenceFrame>
        <FenceFrame text={TEXT} title="a.ts">
          <div />
        </FenceFrame>
      </>,
    );
    // A hit area tall and the lip under it, in either strip; the buttons' own
    // room keeps them in from the side.
    expect(
      partCascaded(slot(container, "fence-tools") as Element, "min-height", {
        touch: true,
      }),
    ).toBe(LID_ON_TOUCH);
    const head = slot(container, "content-header");
    if (head === null) throw new Error("no header");
    expect(partCascaded(head, "min-height", { touch: true })).toBe(
      "calc(var(--orz-spacing-touch) + var(--orz-spacing-lip))",
    );
    expect(partCascaded(head, "padding-right", { touch: true })).toBe(
      partCascaded(head, "padding-right"),
    );
    // The header's rulers measure a text button too, out of sight.
    for (const button of container.querySelectorAll("button")) {
      if (button.closest("[data-toolbar-internal]")) continue;
      // Its margin is the room on either side, as a Button's CSS draws it.
      for (const side of ["margin-left", "margin-right"])
        expect(buttonCascaded(button, side, { touch: true }), side).toBe(
          "var(--orz-hit-room)",
        );
    }
  });

  it("tells its content it is framed", () => {
    function Probe() {
      return <span data-testid="probe">{String(useInFenceFrame())}</span>;
    }
    render(
      <>
        <Probe />
        <FenceFrame>
          <Probe />
        </FenceFrame>
      </>,
    );
    expect(screen.getAllByTestId("probe").map((el) => el.textContent)).toEqual([
      "false",
      "true",
    ]);
  });
});
