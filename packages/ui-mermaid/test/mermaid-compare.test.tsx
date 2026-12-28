import { writeClipboard } from "@orz/ui/lib/clipboard";
import { AttachmentViewerProvider } from "@orz/ui-content/attachment";
import { sel as contentSel, readPart } from "@orz/ui-content/names";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MermaidCompare } from "../src/mermaid-compare.tsx";
import { sel } from "../src/names.ts";
import type { DiagramOptions, DiagramResult } from "../src/render.ts";

// The code views stand in for themselves: what is asserted is which one is
// drawn, and with what.
vi.mock("@orz/ui-code", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@orz/ui-code")>()),
  CodeBlock: ({ contents }: { contents: string }) => (
    <pre data-testid="code">{contents}</pre>
  ),
  CodeDiffBlock: ({ before, after }: { before: string; after: string }) => (
    <pre data-testid="fence-diff">{`${before}\n---\n${after}`}</pre>
  ),
}));

/** The cell of one side of a comparison, its label and its picture. */
const cell = (which: "before" | "after") =>
  contentSel(`orz-compare-cell--side-${which}`);

// The renderer is the seam, answering by source: each case picks the drawings
// and errors it needs. Nothing is loaded, so the comparison reads no model and
// colours by label.
const results = vi.hoisted(() => new Map<string, DiagramResult>());
const renderDiagram = vi.hoisted(() =>
  vi.fn(
    async (source: string, _options: DiagramOptions): Promise<DiagramResult> =>
      results.get(source) ?? { ok: false, error: "No diagram type detected" },
  ),
);
vi.mock("../src/render.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/render.ts")>()),
  renderDiagram,
}));
vi.mock("@orz/ui/lib/clipboard", () => ({
  writeClipboard: vi.fn(async () => true),
}));

const OLD = "flowchart LR\n  A[旧]";
const NEW = "flowchart LR\n  A[新]";
const OLD_SVG = '<svg id="m1" viewBox="0 0 552 328"><text>旧</text></svg>';
const NEW_SVG = '<svg id="m2" viewBox="0 0 1360 164"><text>新</text></svg>';
const PARSE_ERROR =
  "Parse error on line 2:\n...\n---^\nExpecting 'SQE', got 'PS'";

beforeEach(() => {
  results.clear();
  results.set(OLD, { ok: true, svg: OLD_SVG, width: 552, height: 328 });
  results.set(NEW, { ok: true, svg: NEW_SVG, width: 1360, height: 164 });
  renderDiagram.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

function mount(node: ReactNode = <MermaidCompare before={OLD} after={NEW} />) {
  return render(node).container;
}

const drawn = (container: HTMLElement) =>
  container.querySelectorAll(`${sel("orz-mermaid-drawing")} svg`);

describe("MermaidCompare", () => {
  it("draws both versions side by side, with no mode control", async () => {
    const container = mount();
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    expect(renderDiagram.mock.calls.map(([source]) => source).sort()).toEqual(
      [NEW, OLD].sort(),
    );
    expect(screen.queryByTestId("fence-diff")).toBeNull();
    expect(container.querySelector('[aria-label="Comparison"]')).toBeNull();
    expect(
      [...container.querySelectorAll('[data-slot="compare-label-name"]')].map(
        (el) => el.textContent,
      ),
    ).toEqual(["Before", "After"]);
  });

  it("is headed by its marker, and by the filename given", async () => {
    const container = mount(<MermaidCompare before={OLD} after={NEW} />);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    // From the first frame, while the source diff stands in.
    expect(head).not.toBeNull();
    expect(head.querySelector(".lucide-workflow")).not.toBeNull();
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    expect(container.querySelector("[data-slot=content-header]")).toBe(head);

    const titled = mount(
      <MermaidCompare before={OLD} after={NEW} title="flow.mmd" />,
    );
    await waitFor(() => expect(drawn(titled)).toHaveLength(2));
    const name = within(
      titled.querySelector("[data-slot=content-header]") as HTMLElement,
    ).getByText("flow.mmd");
    expect(name.getAttribute("title")).toBe("flow.mmd");
  });

  it("tags its sides with the labels given", async () => {
    const container = mount(
      <MermaidCompare
        before={OLD}
        after={NEW}
        labels={{ before: "v1", after: "v2" }}
        title="flow.mmd"
      />,
    );
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    expect(
      [...container.querySelectorAll('[data-slot="compare-label-name"]')].map(
        (el) => el.textContent,
      ),
    ).toEqual(["v1", "v2"]);
    expect(screen.getByText("flow.mmd")).toBeTruthy();
  });

  it("labels each side's size in whole pixels, as a viewBox's fractions round", async () => {
    results.set(OLD, { ok: true, svg: OLD_SVG, width: 639.3125, height: 190 });
    const container = mount();
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    expect(
      [...container.querySelectorAll('[data-slot="compare-label"]')].map(
        (label) => label.lastElementChild?.textContent,
      ),
    ).toEqual(["639×190", "1360×164"]);
  });

  it("switches to the source diff and back", async () => {
    const container = mount();
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    const toggle = screen.getByRole("button", { name: "Source" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByTestId("fence-diff").textContent).toBe(
      `${OLD}\n---\n${NEW}`,
    );
    expect(drawn(container)).toHaveLength(0);
    // Its name never changes with its state: held down while the source shows.
    expect(toggle.textContent).toBe("Source");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(drawn(container)).toHaveLength(2);
    expect(screen.queryByTestId("fence-diff")).toBeNull();
  });

  it("shows the side that does not parse as its error and source", async () => {
    results.set(OLD, { ok: false, error: PARSE_ERROR });
    const container = mount();
    await waitFor(() => expect(drawn(container)).toHaveLength(1));
    const old = container.querySelector(cell("before")) as HTMLElement;
    expect(
      within(old).getByText("Parse error on line 2: Expecting 'SQE', got 'PS'"),
    ).toBeTruthy();
    expect(within(old).getByTestId("code").textContent).toBe(OLD);
    expect(
      container.querySelector(
        `${cell("after")} ${sel("orz-mermaid-drawing")} svg`,
      ),
    ).not.toBeNull();
  });

  it("is the source diff with the error above it when neither parses", async () => {
    results.set(OLD, { ok: false, error: PARSE_ERROR });
    results.set(NEW, { ok: false, error: "No diagram type detected" });
    const container = mount();
    const error = await screen.findByText("No diagram type detected");
    const diff = screen.getByTestId("fence-diff");
    expect(
      error.compareDocumentPosition(diff) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(drawn(container)).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
  });

  it("is the source diff until both renders are back", async () => {
    renderDiagram.mockImplementation(() => new Promise(() => {}));
    try {
      const container = mount();
      expect(await screen.findByTestId("fence-diff")).toBeTruthy();
      expect(drawn(container)).toHaveLength(0);
      expect(screen.queryByRole("button", { name: "Source" })).toBeNull();
    } finally {
      renderDiagram.mockImplementation(
        async (source: string) =>
          results.get(source) ?? {
            ok: false,
            error: "No diagram type detected",
          },
      );
    }
  });

  it("colours what changed, read off pele's model of each side", async () => {
    const actual =
      await vi.importActual<typeof import("../src/render.ts")>(
        "../src/render.ts",
      );
    renderDiagram.mockImplementation(actual.renderDiagram);
    vi.spyOn(SVGGraphicsElement.prototype, "getBBox").mockReturnValue(
      new DOMRect(0, 0, 1, 1),
    );
    const before = "flowchart LR\n  a[Ask] --> b[Answer]\n  b --> c[Close]";
    const container = mount(
      <MermaidCompare before={before} after={`${before}\n  a --> c`} />,
    );
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    const after = container.querySelector(cell("after")) as Element;
    expect(
      [...after.querySelectorAll("g.pele-edge[data-change=added]")].map((g) =>
        g.getAttribute("data-id"),
      ),
    ).toEqual(["L_a_c_0"]);
    expect(
      container.querySelectorAll(`${cell("before")} [data-change]`),
    ).toHaveLength(0);
  });

  describe("in a side narrower than the wider drawing at 75%", () => {
    const FLOW_BEFORE = `flowchart LR
  open[Open] --> review{Review}
  review -- approve --> merged[Merged]
  review -- request changes --> open`;
    const FLOW_AFTER = `flowchart LR
  open[Open] --> review{Review}
  review -- approve --> queue[Merge queue]
  queue --> merged[Merged]
  review -- request changes --> open`;
    /** Each side's drawing as `[width, height]` off its SVG. */
    const shapes = (root: Element) =>
      [...root.querySelectorAll(`${sel("orz-mermaid-drawing")} svg`)].map(
        (svg) => [
          Number(svg.getAttribute("width")),
          Number(svg.getAttribute("height")),
        ],
      );

    beforeEach(async () => {
      const actual =
        await vi.importActual<typeof import("../src/render.ts")>(
          "../src/render.ts",
        );
      renderDiagram.mockImplementation(actual.renderDiagram);
      vi.spyOn(SVGGraphicsElement.prototype, "getBBox").mockReturnValue(
        new DOMRect(0, 0, 1, 1),
      );
    });

    it("lays both out again within the side, turned top to bottom alike", async () => {
      // Each side's cell, as the comparison's grid gives it: 1000px less
      // padding and the gap, halved.
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        482,
      );
      const container = mount(
        <MermaidCompare before={FLOW_BEFORE} after={FLOW_AFTER} />,
      );
      await waitFor(() => expect(drawn(container)).toHaveLength(2));
      const sides = shapes(container);
      for (const [width = 0, height = 0] of sides) {
        expect(height).toBeGreaterThan(width);
        expect(width).toBeLessThanOrEqual(480);
      }
      // Their sizes are the drawings', and what changed is still coloured.
      expect(
        [...container.querySelectorAll('[data-slot="compare-label"]')].map(
          (label) => label.lastElementChild?.textContent,
        ),
      ).toEqual(sides.map(([width, height]) => `${width}×${height}`));
      expect(
        container.querySelector(
          `${cell("after")} g.pele-node[data-id="queue"][data-change=added]`,
        ),
      ).not.toBeNull();
    });

    // Asked for the width they were laid out to, a row would shrink with them, and they with the row.
    it("asks for the pair's width as written, whatever a side is", async () => {
      const asked = async (side: number) => {
        cleanup();
        vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
          side,
        );
        const container = mount(
          <MermaidCompare before={FLOW_BEFORE} after={FLOW_AFTER} />,
        );
        await waitFor(() => expect(drawn(container)).toHaveLength(2));
        return container
          .querySelector<HTMLElement>('[data-slot="media-compare"]')
          ?.style.getPropertyValue("--orz-compare-pictures");
      };
      const roomy = await asked(1200);
      expect(roomy).toMatch(/^\d{3,}(\.\d+)?px$/);
      expect(await asked(280)).toBe(roomy);
    });

    it("keeps both as written in a side they fit", async () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        1200,
      );
      const container = mount(
        <MermaidCompare before={FLOW_BEFORE} after={FLOW_AFTER} />,
      );
      await waitFor(() => expect(drawn(container)).toHaveLength(2));
      for (const [width = 0, height = 0] of shapes(container))
        expect(width).toBeGreaterThan(height);
    });

    it("opens the pair as written in the viewer", async () => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        482,
      );
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
        600,
      );
      const container = mount(
        <AttachmentViewerProvider>
          <MermaidCompare before={FLOW_BEFORE} after={FLOW_AFTER} />
        </AttachmentViewerProvider>,
      );
      await waitFor(() => expect(drawn(container)).toHaveLength(2));
      for (const [width = 0, height = 0] of shapes(container))
        expect(height).toBeGreaterThan(width);
      fireEvent.click(
        screen.getAllByRole("button", {
          name: "Open in the viewer",
        })[0] as HTMLElement,
      );
      const dialog = await screen.findByRole("dialog");
      const viewer = shapes(dialog);
      expect(viewer).toHaveLength(2);
      for (const [width = 0, height = 0] of viewer)
        expect(width).toBeGreaterThan(height);
      expect(
        dialog.querySelector('g.pele-node[data-id="queue"][data-change=added]'),
      ).not.toBeNull();
    });

    describe("with a side shown alone", () => {
      // A pane side by side is the narrow cell; the stage's cell, round a
      // side alone, has the whole column: 1000px less the padding.
      beforeEach(() => {
        vi.spyOn(
          HTMLElement.prototype,
          "clientWidth",
          "get",
        ).mockImplementation(function (this: HTMLElement) {
          const part = readPart(this, "compare-cell");
          return part !== null && part.side === undefined ? 976 : 482;
        });
        vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
          600,
        );
      });
      const label = (root: ParentNode, which: "before" | "after") =>
        root.querySelector<HTMLElement>(
          contentSel(`orz-compare-label--side-${which}`),
        ) as HTMLElement;

      it("lays both out again to the whole column", async () => {
        const container = mount(
          <MermaidCompare before={FLOW_BEFORE} after={FLOW_AFTER} />,
        );
        await waitFor(() => expect(drawn(container)).toHaveLength(2));
        for (const [width = 0, height = 0] of shapes(container))
          expect(height).toBeGreaterThan(width);
        const after = label(container, "after");
        expect(after.tagName).toBe("BUTTON");
        expect(after.getAttribute("aria-pressed")).toBe("false");
        fireEvent.click(after);
        expect(label(container, "after").getAttribute("aria-pressed")).toBe(
          "true",
        );
        await waitFor(() => {
          for (const [width = 0, height = 0] of shapes(container))
            expect(width).toBeGreaterThan(height);
        });
      });

      it("opens the viewer from the stage on that side alone, as written", async () => {
        const onStateChange = vi.fn();
        const container = mount(
          <AttachmentViewerProvider onStateChange={onStateChange}>
            <MermaidCompare before={FLOW_BEFORE} after={FLOW_AFTER} />
          </AttachmentViewerProvider>,
        );
        await waitFor(() => expect(drawn(container)).toHaveLength(2));
        fireEvent.click(label(container, "after"));
        fireEvent.click(
          container.querySelector(
            '[data-slot="compare-stage"] > button[data-slot="compare-box"]',
          ) as HTMLElement,
        );
        expect(onStateChange).toHaveBeenLastCalledWith(
          expect.objectContaining({ index: 0, solo: "after" }),
        );
        const dialog = await screen.findByRole("dialog");
        for (const [width = 0, height = 0] of shapes(dialog))
          expect(width).toBeGreaterThan(height);
        expect(
          [
            ...dialog.querySelectorAll<HTMLElement>(
              '[data-slot="compare-layer"]:not([inert])',
            ),
          ].map((layer) => readPart(layer, "compare-layer")?.side),
        ).toEqual(["after"]);
        expect(label(dialog, "after").getAttribute("aria-pressed")).toBe(
          "true",
        );
      });
    });
  });

  it("opens nothing outside a viewer", async () => {
    const container = mount();
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    expect(screen.queryByRole("button", { name: "Open in the viewer" })).toBe(
      null,
    );
  });

  it("opens both, drawn, in the viewer from either picture or the header", async () => {
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    const container = mount(
      <AttachmentViewerProvider>
        <MermaidCompare before={OLD} after={NEW} title="flow.mmd" />
      </AttachmentViewerProvider>,
    );
    await waitFor(() => expect(drawn(container)).toHaveLength(2));
    const opens = screen.getAllByRole("button", { name: "Open in the viewer" });
    // The header's ⤢, after Source, and the two pictures.
    expect(opens).toHaveLength(3);
    const head = container.querySelector(
      "[data-slot=content-header]",
    ) as HTMLElement;
    const commands = within(head)
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      .filter((name) => !name?.startsWith("More actions"));
    expect(commands).toEqual(["Source", "Open in the viewer"]);
    fireEvent.click(opens[0] as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading").textContent).toBe("flow.mmd");
    expect(
      dialog.querySelectorAll(
        `[data-slot="compare-drawing"] ${sel("orz-mermaid-drawing")} svg`,
      ),
    ).toHaveLength(2);
    // Side by side is a drawing's only mode.
    expect(dialog.querySelector('[aria-label="Comparison"]')).toBeNull();
  });

  describe("in the viewer", () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        800,
      );
      vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(
        600,
      );
    });

    it("names the diagrams' type in the footer, and copies either side's source", async () => {
      const container = mount(
        <AttachmentViewerProvider>
          <MermaidCompare before={OLD} after={NEW} title="flow.mmd" />
        </AttachmentViewerProvider>,
      );
      await waitFor(() => expect(drawn(container)).toHaveLength(2));
      fireEvent.click(
        screen.getAllByRole("button", {
          name: "Open in the viewer",
        })[0] as HTMLElement,
      );
      const dialog = await screen.findByRole("dialog");
      const footer = dialog.lastElementChild as HTMLElement;
      expect(within(footer).getByText("mermaid · flowchart")).toBeTruthy();
      await act(async () => {
        fireEvent.click(
          within(footer).getByRole("button", {
            name: "Copy the source of Before",
          }),
        );
      });
      expect(writeClipboard).toHaveBeenLastCalledWith(OLD);
      await act(async () => {
        fireEvent.click(
          within(footer).getByRole("button", {
            name: "Copy the source of After",
          }),
        );
      });
      expect(writeClipboard).toHaveBeenLastCalledWith(NEW);
    });

    it("pages through every comparison below the provider", async () => {
      const container = mount(
        <AttachmentViewerProvider>
          <MermaidCompare before={OLD} after={NEW} title="first.mmd" />
          <MermaidCompare before={OLD} after={NEW} title="second.mmd" />
        </AttachmentViewerProvider>,
      );
      await waitFor(() => expect(drawn(container)).toHaveLength(4));
      const opens = screen.getAllByRole("button", {
        name: "Open in the viewer",
      });
      // Each comparison's ⤢ in its header, then its two pictures.
      fireEvent.click(opens[3] as HTMLElement);
      const dialog = await screen.findByRole("dialog");
      const heading = () => within(dialog).getByRole("heading").textContent;
      expect(heading()).toBe("second.mmd");
      expect(within(dialog).getByText("2 / 2")).toBeTruthy();
      fireEvent.click(
        within(dialog).getByRole("button", { name: "Previous comparison" }),
      );
      expect(heading()).toBe("first.mmd");
    });
  });
});
