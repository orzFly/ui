import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  PreviewCard,
  PreviewCardDescription,
  PreviewCardLabel,
  PreviewCardLink,
  PreviewCardPicture,
  PreviewCardTitle,
} from "../src/components/preview-card.tsx";
import { drawn, partCascaded } from "./part-css.ts";

/** What a keyboard can reach inside an element, as the browser decides it from the markup. */
const focusable = (root: Element) =>
  [
    ...root.querySelectorAll<HTMLElement>(
      "a[href], button, input, select, textarea, [tabindex]",
    ),
  ].filter((el) => el.tabIndex >= 0);

function Mail({ title }: { title?: React.ReactNode }) {
  return (
    <PreviewCard data-testid="card">
      <PreviewCardPicture>
        <img src="mail.svg" alt="" width={1440} height={900} />
      </PreviewCardPicture>
      {title ?? (
        <PreviewCardTitle>
          <PreviewCardLink href="/demos/mail/">Mail</PreviewCardLink>
        </PreviewCardTitle>
      )}
      <PreviewCardLabel>Kabushiki light</PreviewCardLabel>
      <PreviewCardDescription>A whole mail client</PreviewCardDescription>
    </PreviewCard>
  );
}

/** The link's pseudo-element covers the card it is placed against. */
function expectCovers(link: Element) {
  for (const [property, from] of [
    ["position", "after:absolute"],
    ["inset", "after:inset-0"],
  ] as const)
    expect(partCascaded(link, property, { pseudo: "::after" }), property).toBe(
      drawn("preview-card-link", from, property, { pseudo: "::after" }),
    );
}

describe("PreviewCard", () => {
  it("takes the keyboard on its link alone, the picture hidden from assistive technology", () => {
    render(<Mail />);
    const card = screen.getByTestId("card");
    expect(focusable(card)).toEqual([
      screen.getByRole("link", { name: "Mail" }),
    ]);
    const picture = card.querySelector("[data-slot=preview-card-picture]");
    expect(picture?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Mail");
  });

  it("spreads the link over the whole card, and rings the picture when the link has the focus", () => {
    render(<Mail />);
    const card = screen.getByTestId("card");
    expect(partCascaded(card, "position")).toBe(
      drawn("preview-card", "relative", "position"),
    );
    const link = screen.getByRole("link", { name: "Mail" });
    expectCovers(link);
    const picture = card.querySelector("[data-slot=preview-card-picture]");
    if (!picture) throw new Error("no picture");
    expect(partCascaded(picture, "outline-style")).toBeUndefined();
  });

  // The ring reads the link's focus from the card: the link takes it here before anything is
  // read, as happy-dom keeps what a `:has()` matched when an element inside it changes.
  it("rings the picture while its link has the keyboard's focus", () => {
    render(<Mail />);
    screen
      .getByRole("link", { name: "Mail" })
      .setAttribute("data-focus-visible", "");
    const picture = screen
      .getByTestId("card")
      .querySelector("[data-slot=preview-card-picture]");
    if (!picture) throw new Error("no picture");
    for (const property of ["outline-style", "outline-width", "outline-color"])
      expect(partCascaded(picture, property), property).toBe(
        drawn("preview-card-picture", "focus-ring", property),
      );
  });

  it("steps the picture's edge toward the words and underlines the name under the pointer", () => {
    render(<Mail />);
    const card = screen.getByTestId("card");
    const picture = card.querySelector("[data-slot=preview-card-picture]");
    const link = screen.getByRole("link", { name: "Mail" });
    if (!picture) throw new Error("no picture");
    expect(partCascaded(picture, "border-color", { hover: true })).toBe(
      drawn("preview-card-picture", "border-input", "border-color"),
    );
    expect(partCascaded(link, "text-decoration-line", { hover: true })).toBe(
      drawn("preview-card-link", "underline", "text-decoration-line"),
    );
    // Neither on touch, where nothing hovers.
    expect(
      partCascaded(picture, "border-color", { hover: true, touch: true }),
    ).toBeUndefined();
    expect(
      partCascaded(link, "text-decoration-line", { hover: true, touch: true }),
    ).toBeUndefined();
    // The picture is drawn at the frame's width, its own proportions, as a block.
    const img = picture.querySelector("img");
    if (!img) throw new Error("no img");
    for (const [property, from] of [
      ["width", "w-full"],
      ["height", "h-auto"],
      ["display", "block"],
    ] as const)
      expect(partCascaded(img, property), property).toBe(
        drawn("preview-card-picture", `[&_img]:${from}`, property, {
          inside: "img",
        }),
      );
  });

  it("takes another heading level and a router's link through asChild", () => {
    render(
      <Mail
        title={
          <PreviewCardTitle asChild>
            <h2>
              <PreviewCardLink asChild>
                <a href="/demos/mail/" data-router="">
                  Mail
                </a>
              </PreviewCardLink>
            </h2>
          </PreviewCardTitle>
        }
      />,
    );
    const heading = screen.getByRole("heading", { level: 2 });
    expect(heading.dataset.slot).toBe("preview-card-title");
    const link = screen.getByRole("link", { name: "Mail" });
    expect(link.dataset.slot).toBe("preview-card-link");
    expect(link.hasAttribute("data-router")).toBe(true);
    expectCovers(link);
  });
});
