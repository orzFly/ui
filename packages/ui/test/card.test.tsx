import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Card,
  CardHeader,
  CardTitle,
  ModuleMarker,
} from "../src/components/card.tsx";

const classesOf = (el: Element | null) => el?.className.split(/\s+/) ?? [];

describe("Card", () => {
  // A hidden overflow makes the card a scroll container, which a flex column
  // squashes to its padding (UI-265); clip draws the same without that.
  it("clips its overflow rather than hiding it, and still narrows", () => {
    const { container } = render(<Card>Card 1</Card>);
    const classes = container.firstElementChild?.classList;
    expect(classes?.contains("overflow-clip")).toBe(true);
    expect(classes?.contains("overflow-hidden")).toBe(false);
    expect(classes?.contains("min-w-0")).toBe(true);
  });

  // Under raymond the frame, the card's own ::before, runs through the
  // header's middle. It cannot read a height the header sets on itself, so a
  // header made taller (UI-422: a pull request comment's, 36px) is set on the
  // card, and the header and the frame both read it there.
  it("holds the header's least height, which the header and the frame both read", () => {
    const { container } = render(
      <Card className="[--card-header-h:--spacing(9)]">
        <CardHeader>
          <CardTitle>Title</CardTitle>
        </CardHeader>
      </Card>,
    );
    const card = classesOf(container.querySelector("[data-slot=card]"));
    expect(card).toContain("[--card-header-h:--spacing(9)]");
    expect(card).not.toContain("[--card-header-h:var(--spacing-row)]");
    expect(card).toContain(
      "raymond:has-[>[data-slot=card-header]]:before:top-[calc(var(--card-header-h)/2)]",
    );
    const header = classesOf(
      container.querySelector("[data-slot=card-header]"),
    );
    expect(header).toContain("min-h-[var(--card-header-h,var(--spacing-row))]");
  });

  it("makes the header a row tall unless told otherwise", () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
        </CardHeader>
      </Card>,
    );
    expect(classesOf(container.querySelector("[data-slot=card]"))).toContain(
      "[--card-header-h:var(--spacing-row)]",
    );
  });
});

const INK =
  "oklch(from_color-mix(in_oklab,var(--intent),var(--foreground)_35%)_clamp(var(--tint-ink-least),l,var(--tint-ink-most))_c_h)";

describe("Card in an intent", () => {
  const card = (intent?: "success" | "warning" | "danger") => {
    const { container } = render(
      <Card intent={intent}>
        <CardHeader icon={<svg />}>
          <CardTitle>Nightly backup</CardTitle>
        </CardHeader>
      </Card>,
    );
    return container.querySelector<HTMLElement>("[data-slot=card]");
  };

  it("edges itself in the status colour, washes its body and tints its header and footer, the title in the ink", () => {
    const el = card("danger");
    expect(el?.dataset.intent).toBe("danger");
    expect(classesOf(el)).toEqual(
      expect.arrayContaining([
        "[--intent:var(--destructive)]",
        "border",
        "border-intent-edge",
        "bg-intent-wash",
        "[--background:color-mix(in_oklab,var(--intent)_var(--share-wash),var(--card))]",
        "*:data-[slot=card-header]:bg-intent-tint",
        "*:data-[slot=card-header]:border-intent-edge",
        `*:data-[slot=card-header]:[--muted-foreground:${INK}]`,
        "*:data-[slot=card-footer]:bg-intent-tint",
        "*:data-[slot=card-footer]:border-intent-edge",
        `*:data-[slot=card-footer]:[--muted-foreground:${INK}]`,
        "**:data-[slot=card-title]:text-intent-ink",
      ]),
    );
    expect(classesOf(el)).not.toContain("bg-card");
    expect(classesOf(el)).not.toContain("[--background:var(--card)]");
  });

  it("writes the legend and its marker in the status colour under raymond, and nothing else", () => {
    expect(classesOf(card("warning"))).toEqual(
      expect.arrayContaining([
        "[--intent:var(--warning)]",
        "raymond:bg-card",
        "raymond:[--background:var(--card)]",
        "raymond:*:data-[slot=card-header]:bg-transparent",
        "raymond:*:data-[slot=card-header]:border-transparent",
        "raymond:*:data-[slot=card-footer]:bg-transparent",
        "raymond:*:data-[slot=card-footer]:border-transparent",
        "raymond:**:data-[slot=card-title]:text-(--intent)",
        "raymond:[&>[data-slot=card-header]>[data-slot=module-marker]]:text-(--intent)",
      ]),
    );
  });

  it("draws none of it without one", () => {
    const el = card();
    expect(el?.hasAttribute("data-intent")).toBe(false);
    expect(el?.className).not.toContain("intent");
    expect(classesOf(el)).toContain("bg-card");
  });
});

describe("ModuleMarker", () => {
  // The default style draws nothing for a marker with no icon; the element
  // stays, so a style can draw a mark of its own on it.
  it("marks itself empty without an icon", () => {
    const { container } = render(<ModuleMarker />);
    const marker = container.querySelector("[data-slot=module-marker]");
    expect(marker?.hasAttribute("data-empty")).toBe(true);
  });

  it("is not empty with an icon", () => {
    const { container } = render(<ModuleMarker icon={<svg />} />);
    const marker = container.querySelector("[data-slot=module-marker]");
    expect(marker?.hasAttribute("data-empty")).toBe(false);
  });
});
