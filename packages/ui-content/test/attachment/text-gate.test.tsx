import { Button } from "@orz/ui/components/button";
import { readPart } from "@orz/ui/names";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { drawnIconSize } from "../../../ui/test/icon-size.ts";
import { drawn, partCascaded } from "../../../ui/test/part-css.ts";
import {
  AttachmentViewerProvider,
  attachmentCard,
  ContentTextGate,
  type FileSource,
  TEXT_PREVIEW_HARD_MAX_BYTES,
  TEXT_PREVIEW_MAX_BYTES,
  useAttachmentViewer,
} from "../../src/attachment/index.ts";
import {
  Content,
  type ContentRenderer,
  ContentRenderers,
  type Placement,
} from "../../src/index.ts";
import { file } from "./fixtures.tsx";

/** Draws `.gate` and `.html` files as text behind the gate, as a renderer's source view does. */
const gated: ContentRenderer = {
  name: "gated",
  accepts: (source) =>
    source.kind === "file" && /\.(gate|html)$/.test(source.name),
  Component: ({ source, placement }) =>
    source.kind === "file" ? (
      <ContentTextGate file={source} placement={placement}>
        <span data-testid="text">text of {source.name}</span>
      </ContentTextGate>
    ) : null,
};

function gate(
  target: FileSource,
  placement: Placement,
  props: { size?: number; refuse?: boolean } = {},
) {
  return render(
    <ContentTextGate file={target} placement={placement} {...props}>
      <span data-testid="text">text</span>
    </ContentTextGate>,
  );
}

const text = () => screen.queryByTestId("text");

describe("ContentTextGate", () => {
  it("draws what it holds for text within the auto-preview size", () => {
    for (const placement of ["document", "viewer"] as const) {
      const { unmount } = gate(file("a.html", { size: 10 }), placement);
      expect(text()).not.toBeNull();
      unmount();
    }
  });

  it("asks in a card's row past the auto-preview size, then draws it", () => {
    const { container } = gate(
      file("a.html", { size: TEXT_PREVIEW_MAX_BYTES + 1 }),
      "document",
    );
    expect(text()).toBeNull();
    expect(
      screen.getByText("Large files aren't previewed automatically."),
    ).toBeTruthy();
    // A line of the card's body, not a pane.
    expect(container.querySelector("svg")).toBeNull();
    const preview = screen.getByRole("button", { name: "Preview anyway" });
    expect(readPart(preview, "button")?.variant).toBe("outline");
    expect(readPart(preview, "button")?.size).toBe("sm");
    fireEvent.click(preview);
    expect(text()).not.toBeNull();
  });

  it("asks for text of unknown size", () => {
    for (const placement of ["document", "viewer"] as const) {
      const { unmount } = gate(file("a.html"), placement);
      expect(
        screen.getByText(
          "Files of unknown size aren't previewed automatically.",
        ),
      ).toBeTruthy();
      expect(text()).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "Preview anyway" }));
      expect(text()).not.toBeNull();
      unmount();
    }
  });

  it("refuses in a card past the hard limit, with nothing to ask", () => {
    gate(file("a.html", { size: TEXT_PREVIEW_HARD_MAX_BYTES + 1 }), "document");
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    expect(text()).toBeNull();
  });

  it("lays out a line in a card and a column in the viewer, and a refusal in a card as a paragraph", () => {
    const layout = (
      size: number,
      placement: Placement,
      property = "display",
    ) => {
      const { container, unmount } = gate(file("a.html", { size }), placement);
      const value = partCascaded(
        container.firstElementChild as Element,
        property,
      );
      unmount();
      return value;
    };
    const ask = TEXT_PREVIEW_MAX_BYTES + 1;
    const refuse = TEXT_PREVIEW_HARD_MAX_BYTES + 1;
    expect(layout(ask, "document")).toBe("flex");
    expect(layout(ask, "document", "flex-wrap")).toBe("wrap");
    expect(layout(refuse, "document")).toBeUndefined();
    expect(layout(refuse, "viewer", "flex-direction")).toBe("column");
    // A document it stands in gives a paragraph a margin.
    expect(layout(refuse, "document", "margin-bottom")).toBe(
      drawn("content-text-gate", "m-0", "margin-bottom"),
    );
    expect(layout(refuse, "document", "color")).toBe(
      drawn("content-text-gate", "text-muted-foreground", "color"),
    );
  });

  it("draws the viewer's icon at 32px, whatever holds the pane", () => {
    const pane = (
      <ContentTextGate file={file("a.html")} placement="viewer" refuse />
    );
    const { container } = render(
      <>
        {pane}
        <Button asChild>
          <div>{pane}</div>
        </Button>
      </>,
    );
    expect(
      [...container.querySelectorAll("svg")].map((icon) => drawnIconSize(icon)),
    ).toEqual(["size-8", "size-8"]);
  });

  it("asks and refuses in the viewer as a pane", () => {
    const { container, unmount } = gate(
      file("a.html", { size: TEXT_PREVIEW_MAX_BYTES + 1 }),
      "viewer",
    );
    expect(container.querySelector("svg")).not.toBeNull();
    expect(
      screen.getByText("Large files aren't previewed automatically."),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Preview anyway" }));
    expect(text()).not.toBeNull();
    unmount();
    gate(file("a.html", { size: TEXT_PREVIEW_HARD_MAX_BYTES + 1 }), "viewer");
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(screen.getByText("Previews stop at 10 MB.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("weighs `size` over the file's own", () => {
    gate(file("a.eml"), "document", { size: TEXT_PREVIEW_MAX_BYTES + 1 });
    expect(
      screen.getByText("Large files aren't previewed automatically."),
    ).toBeTruthy();
  });

  it("draws the too-large note whatever the size with `refuse`", () => {
    const { unmount } = gate(file("a.eml", { size: 10 }), "document", {
      refuse: true,
    });
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(text()).toBeNull();
    unmount();
    // Past a limit of its caller's, not the text's: none is named.
    gate(file("a.eml", { size: 10 }), "viewer", { refuse: true });
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
    expect(screen.queryByText(/Previews stop at/)).toBeNull();
  });

  it("weighs by the limits of the card around it", () => {
    render(
      <ContentRenderers
        renderers={[attachmentCard({ maxBytes: 10, hardMaxBytes: 20 }), gated]}
      >
        <Content source={file("a.html", { size: 11 })} placement="document" />
        <Content source={file("b.html", { size: 21 })} placement="document" />
      </ContentRenderers>,
    );
    expect(
      screen.getByText("Large files aren't previewed automatically."),
    ).toBeTruthy();
    expect(screen.getByText("This file is too large to preview.")).toBeTruthy();
  });

  it("weighs by the viewer's limits, and passes what the opening says the reader agreed to", () => {
    const big = file("big.gate", { size: 11 });
    function Open({ agreed }: { agreed: boolean }) {
      const viewer = useAttachmentViewer();
      return (
        <button
          type="button"
          onClick={() => viewer?.show(big, { previewAnyway: agreed })}
        >
          {agreed ? "agreed" : "open"}
        </button>
      );
    }
    render(
      <ContentRenderers renderers={[gated]}>
        <AttachmentViewerProvider
          textPreviewMaxBytes={10}
          textPreviewHardMaxBytes={20}
        >
          <Open agreed={false} />
          <Open agreed />
        </AttachmentViewerProvider>
      </ContentRenderers>,
    );
    fireEvent.click(screen.getByText("open"));
    let dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByText("Large files aren't previewed automatically."),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByText("agreed"));
    dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("text").textContent).toBe(
      "text of big.gate",
    );
  });
});
