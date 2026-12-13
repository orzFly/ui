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

const classes = (el: Element | null) => el?.className.split(/\s+/) ?? [];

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
    expect(classes(screen.getByTestId("card"))).toContain("relative");
    const link = screen.getByRole("link", { name: "Mail" });
    expect(classes(link)).toEqual(
      expect.arrayContaining(["after:absolute", "after:inset-0"]),
    );
    const picture = screen
      .getByTestId("card")
      .querySelector("[data-slot=preview-card-picture]");
    expect(classes(picture)).toContain(
      "[:where([data-slot=preview-card]):has([data-slot=preview-card-link]:focus-visible)_&]:focus-ring",
    );
    // Under raymond the focus rectangle goes round the name instead.
    expect(classes(link)).toContain("raymond:focus-visible:focus-ring");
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
    expect(classes(link)).toContain("after:inset-0");
  });
});
