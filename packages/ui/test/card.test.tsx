import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
  ModuleMarker,
} from "../src/components/card.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../src/components/tabs.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration, px } from "./part-css.ts";

const slot = (container: Element, name: string) => {
  const el = container.querySelector(`[data-slot=${name}]`);
  if (el === null) throw new Error(`no ${name}`);
  return el;
};

/** The header's least height in px, its `var()`s read off the card that sets them. */
const headerPx = (card: Element, header: Element) =>
  px(partCascaded(header, "min-height") ?? "", (name) =>
    partCascaded(card, name),
  );

describe("Card", () => {
  // A hidden overflow makes the card a scroll container, which a flex column
  // squashes to its padding (UI-265); clip draws the same without that.
  it("clips its overflow rather than hiding it, and still narrows", () => {
    const { container } = render(<Card>Card 1</Card>);
    const card = slot(container, "card");
    expect(partCascaded(card, "overflow")).toBe(
      drawn("card", "overflow-clip", "overflow"),
    );
    expect(partCascaded(card, "overflow")).not.toBe(
      drawn("card", "overflow-hidden", "overflow"),
    );
    expect(partCascaded(card, "min-width")).toBe(
      drawn("card", "min-w-0", "min-width"),
    );
  });

  // A header made taller (UI-422: a pull request comment's, 36px) is set on
  // the card, and the header reads it there.
  it("holds the header's least height, which the header reads", () => {
    const { container } = render(
      <Card className="[--orz-card-header-h:--spacing(9)]">
        <CardHeader>
          <CardTitle>Title</CardTitle>
        </CardHeader>
      </Card>,
    );
    const card = slot(container, "card");
    expect(partDeclaration(card, "--orz-card-header-h")?.layer).toBe(
      "utilities",
    );
    expect(partCascaded(card, "--orz-card-header-h")).toBe(
      drawn(
        "card",
        "[--orz-card-header-h:--spacing(9)]",
        "--orz-card-header-h",
      ),
    );
    const header = slot(container, "card-header");
    expect(partCascaded(header, "min-height")).toContain(
      "var(--orz-card-header-h",
    );
    expect(headerPx(card, header)).toBe(36);
  });

  it("makes the header a row tall unless told otherwise", () => {
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
        </CardHeader>
      </Card>,
    );
    const card = slot(container, "card");
    expect(partCascaded(card, "--orz-card-header-h")).toBe(
      drawn(
        "card",
        "[--orz-card-header-h:var(--orz-spacing-row)]",
        "--orz-card-header-h",
      ),
    );
    expect(headerPx(card, slot(container, "card-header"))).toBe(
      px("var(--orz-spacing-row)"),
    );
  });

  it("gives its padding at the top to a header and at the foot to a footer, and spaces a small card closer", () => {
    const { container } = render(
      <>
        <Card data-testid="bare">Body</Card>
        <Card size="sm">
          <CardHeader>
            <CardTitle>Title</CardTitle>
          </CardHeader>
          <CardFooter>Done</CardFooter>
        </Card>
      </>,
    );
    const [bare, small] = container.querySelectorAll("[data-slot=card]");
    if (!bare || !small) throw new Error("no cards");
    expect(readPart(small, "card")).toEqual({ size: "sm" });
    for (const side of ["padding-top", "padding-bottom"]) {
      expect(partCascaded(bare, side), side).toBe(
        drawn("card", "py-(--orz-card-spacing)", side),
      );
      expect(partCascaded(small, side), side).toBe(drawn("card", "py-0", side));
    }
    expect(partCascaded(bare, "--orz-card-spacing")).toBe(
      drawn("card", "[--orz-card-spacing:--spacing(3)]", "--orz-card-spacing"),
    );
    expect(partCascaded(small, "--orz-card-spacing")).toBe(
      drawn("card", "[--orz-card-spacing:--spacing(2)]", "--orz-card-spacing"),
    );
  });

  // A pane tab set as the card's whole content is its head and body: the strip its top row, the
  // panel running to its foot. Any other set stands in the card's padding.
  it("gives its padding at the top and the foot to a pane tab set it holds, and keeps it round any other set", () => {
    const { container } = render(
      <>
        <Card>
          <Tabs variant="pane" defaultValue="people">
            <TabsList aria-label="Members">
              <TabsTrigger value="people">People</TabsTrigger>
            </TabsList>
            <TabsContent value="people">Alice, Bob and Carol.</TabsContent>
          </Tabs>
        </Card>
        <Card>
          <Tabs defaultValue="daily">
            <TabsList aria-label="Report period">
              <TabsTrigger value="daily">Daily</TabsTrigger>
            </TabsList>
            <TabsContent value="daily">The daily report.</TabsContent>
          </Tabs>
        </Card>
      </>,
    );
    const [pane, plain] = container.querySelectorAll("[data-slot=card]");
    if (!pane || !plain) throw new Error("no cards");
    for (const side of ["padding-top", "padding-bottom"]) {
      expect(partCascaded(pane, side), side).toBe(drawn("card", "py-0", side));
      expect(partCascaded(plain, side), side).toBe(
        drawn("card", "py-(--orz-card-spacing)", side),
      );
    }
  });
});

const INK =
  "oklch(from_color-mix(in_oklab,var(--orz-intent),var(--orz-foreground)_35%)_clamp(var(--orz-tint-ink-least),l,var(--orz-tint-ink-most))_c_h)";

describe("Card in an intent", () => {
  const card = (intent?: "success" | "warning" | "danger") => {
    const { container } = render(
      <Card intent={intent}>
        <CardHeader icon={<svg />}>
          <CardTitle>Nightly backup</CardTitle>
        </CardHeader>
        <CardContent>The last run left no archive.</CardContent>
        <CardFooter>Restore</CardFooter>
      </Card>,
    );
    return {
      el: slot(container, "card"),
      header: slot(container, "card-header"),
      content: slot(container, "card-content"),
      footer: slot(container, "card-footer"),
      title: slot(container, "card-title"),
    };
  };

  it("is a groove in the status colour, its content a block of the card's own in it, the title in the ink", () => {
    const { el, header, content, footer, title } = card("danger");
    expect(readPart(el, "card")).toEqual({ size: "default", intent: "danger" });
    for (const [property, classes] of [
      ["--orz-intent", "[--orz-intent:var(--orz-destructive)]"],
      ["background-color", "bg-(--orz-groove-tint)"],
      ["--tw-shadow", "shadow-groove"],
      ["--orz-background", "[--orz-background:var(--orz-groove-tint)]"],
      ["padding-left", "px-lip"],
      // Its header and its footer are the groove's two ends.
      ["padding-top", "pt-0"],
      ["padding-bottom", "pb-0"],
    ] as const)
      expect(partCascaded(el, property), property).toBe(
        drawn("card", classes, property),
      );
    for (const [part, el] of [
      ["card-header", header],
      ["card-footer", footer],
    ] as const) {
      expect(partCascaded(el, "--orz-muted-foreground"), part).toBe(
        drawn(
          part,
          `[--orz-muted-foreground:${INK}]`,
          "--orz-muted-foreground",
        ),
      );
      expect(partCascaded(el, "background-color"), part).toBeUndefined();
    }
    for (const [property, classes] of [
      ["background-color", "bg-card"],
      ["--orz-background", "[--orz-background:var(--orz-card)]"],
      ["--tw-shadow", "shadow-raised"],
    ] as const)
      expect(partCascaded(content, property), property).toBe(
        drawn("card-content", classes, property),
      );
    // The block takes what a grid row stretches the card by.
    expect(partCascaded(content, "flex-grow")).toBe("1");
    // The footer keeps to the card's foot.
    expect(partCascaded(footer, "margin-top")).toBe(
      drawn("card-footer", "mt-auto", "margin-top"),
    );
    expect(partCascaded(title, "color")).toBe(
      drawn("card-title", "text-intent-ink", "color"),
    );
    expect(partCascaded(el, "background-color")).not.toBe(
      drawn("card", "bg-card", "background-color"),
    );
    expect(partCascaded(el, "--orz-background")).not.toBe(
      drawn("card", "[--orz-background:var(--orz-card)]", "--orz-background"),
    );
  });

  it("draws each status in its own colour", () => {
    for (const [intent, colour] of [
      ["success", "success"],
      ["warning", "warning"],
      ["danger", "destructive"],
    ] as const) {
      const { el } = card(intent);
      expect(partCascaded(el, "--orz-intent"), intent).toBe(
        `var(--orz-${colour})`,
      );
    }
  });

  it("draws none of it without one", () => {
    const { el, header, footer, title } = card();
    expect(readPart(el, "card")).toEqual({ size: "default" });
    expect(el.className).not.toContain("intent");
    expect(partCascaded(el, "--orz-intent")).toBeUndefined();
    expect(partCascaded(el, "background-color")).toBe(
      drawn("card", "bg-card", "background-color"),
    );
    expect(partCascaded(el, "--orz-background")).toBe(
      drawn("card", "[--orz-background:var(--orz-card)]", "--orz-background"),
    );
    expect(partCascaded(header, "background-color")).toBeUndefined();
    expect(partCascaded(footer, "background-color")).toBeUndefined();
    expect(partCascaded(footer, "margin-top")).toBeUndefined();
    expect(partCascaded(title, "color")).toBe(
      drawn("card-title", "text-card-foreground", "color"),
    );
  });

  it("leaves a card set in it its own colours", () => {
    const { container } = render(
      <Card intent="danger">
        <Card data-testid="inner">
          <CardHeader>
            <CardTitle>Step</CardTitle>
          </CardHeader>
        </Card>
      </Card>,
    );
    const inner = container.querySelector("[data-testid=inner]");
    if (!inner) throw new Error("no inner card");
    expect(partCascaded(slot(inner, "card-title"), "color")).toBe(
      drawn("card-title", "text-card-foreground", "color"),
    );
    expect(
      partCascaded(slot(inner, "card-header"), "background-color"),
    ).toBeUndefined();
    expect(partCascaded(inner, "background-color")).toBe(
      drawn("card", "bg-card", "background-color"),
    );
  });
});

describe("ModuleMarker", () => {
  it("draws nothing without an icon", () => {
    const { container } = render(<ModuleMarker />);
    expect(container.querySelector("[data-slot=module-marker]")).toBeNull();
  });

  it("draws its icon, at the marker's size", () => {
    const { container } = render(<ModuleMarker icon={<svg />} />);
    const marker = container.querySelector("[data-slot=module-marker]");
    const icon = marker?.querySelector("svg");
    if (!marker || !icon) throw new Error("no icon");
    for (const property of ["width", "height"]) {
      expect(partCascaded(marker, property), property).toBe(
        drawn("module-marker", "size-4", property),
      );
      expect(partCascaded(icon, property), property).toBe(
        drawn("module-marker", "[&_svg]:size-3.5", property, {
          inside: "svg",
        }),
      );
    }
  });
});
