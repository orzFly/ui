import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Separator } from "../src/components/separator.tsx";

describe("Separator", () => {
  it("draws a word between two lines, read as the word alone", () => {
    const { container } = render(<Separator label="or" />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.slot).toBe("separator");
    expect(root.dataset.purpose).toBe("group");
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

  it("keeps its purpose and its class with a label", () => {
    const { container } = render(
      <Separator label="or" purpose="row" className="my-2" />,
    );
    const root = container.firstElementChild as HTMLElement;
    expect(root.dataset.purpose).toBe("row");
    expect(root.classList.contains("my-2")).toBe(true);
  });

  it("draws as it always has without a label", () => {
    const { container } = render(
      <>
        <Separator />
        <Separator orientation="vertical" purpose="row" />
        <Separator decorative={false} className="my-2" />
      </>,
    );
    expect(container.innerHTML).toBe(
      [
        '<div data-orientation="horizontal" role="none" data-slot="separator" data-purpose="group" class="shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch raymond:data-horizontal:shadow-[0_1px_var(--3d-highlight)] raymond:data-vertical:shadow-[1px_0_var(--3d-highlight)]"></div>',
        '<div data-orientation="vertical" role="none" data-slot="separator" data-purpose="row" class="shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch raymond:bg-transparent"></div>',
        '<div data-orientation="horizontal" role="separator" data-slot="separator" data-purpose="group" class="shrink-0 bg-border data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch raymond:data-horizontal:shadow-[0_1px_var(--3d-highlight)] raymond:data-vertical:shadow-[1px_0_var(--3d-highlight)] my-2"></div>',
      ].join(""),
    );
  });
});
