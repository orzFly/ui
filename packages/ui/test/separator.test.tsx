import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Separator } from "../src/components/separator.tsx";
import { drawn, partCascaded } from "./part-css.ts";

describe("Separator", () => {
  it("draws a word between two lines, read as the word alone", () => {
    const { container } = render(<Separator label="or" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.slot).toBe("separator");
    expect(root.hasAttribute("data-label")).toBe(true);
    expect(root.getAttribute("role")).toBeNull();
    expect(screen.queryByRole("separator")).toBeNull();
    const parts = [...root.children].map(
      (part) => (part as HTMLElement).dataset.slot,
    );
    expect(parts).toEqual([
      "separator-line",
      "separator-label",
      "separator-line",
    ]);
    for (const line of root.querySelectorAll("[data-slot=separator-line]")) {
      expect(line.getAttribute("aria-hidden")).toBe("true");
    }
    expect(root.textContent).toBe("or");
  });

  it("keeps its class with a label", () => {
    const { container } = render(<Separator label="or" className="my-2" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.classList.contains("my-2")).toBe(true);
  });

  it("draws as it always has without a label", () => {
    const { container } = render(
      <>
        <Separator />
        <Separator orientation="vertical" />
        <Separator decorative={false} className="my-2" />
      </>,
    );
    expect(container.innerHTML).toBe(
      [
        '<div data-orientation="horizontal" role="none" data-slot="separator" class="orz-separator orz-separator--orientation-horizontal"></div>',
        '<div data-orientation="vertical" role="none" data-slot="separator" class="orz-separator orz-separator--orientation-vertical"></div>',
        '<div data-orientation="horizontal" role="separator" data-slot="separator" class="orz-separator orz-separator--orientation-horizontal my-2"></div>',
      ].join(""),
    );
    const [across, down] = container.children;
    if (!across || !down) throw new Error("no separators");
    expect(partCascaded(across, "height")).toBe("1px");
    expect(partCascaded(across, "width")).toBe("100%");
    expect(partCascaded(down, "width")).toBe("1px");
    expect(partCascaded(down, "align-self")).toBe("stretch");
    for (const rule of [across, down])
      expect(partCascaded(rule, "background-color")).toBe(
        drawn("separator", "bg-border", "background-color"),
      );
  });

  it("draws a labelled one as a row of its two halves and the word, the halves as the rule", () => {
    const { container } = render(<Separator label="or" />);
    const root = container.firstElementChild as HTMLElement;
    expect(partCascaded(root, "display")).toBe("flex");
    expect(partCascaded(root, "height")).toBeUndefined();
    expect(partCascaded(root, "background-color")).toBeUndefined();
    for (const line of root.querySelectorAll("[data-slot=separator-line]")) {
      expect(partCascaded(line, "height")).toBe("1px");
      // It grows and shrinks with the row, which the rule's own `shrink-0` would undo.
      expect(partCascaded(line, "flex")).toBe("1");
      expect(partCascaded(line, "flex-shrink")).toBeUndefined();
      expect(partCascaded(line, "background-color")).toBe(
        drawn("separator", "bg-border", "background-color"),
      );
    }
  });
});
