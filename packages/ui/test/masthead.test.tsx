import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Masthead } from "../src/components/masthead.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { partClass } from "../src/names/index.ts";
import { drawn, partCascaded } from "./part-css.ts";

describe("Masthead", () => {
  it("draws the bar opaque in the shell's colour, which it hands down, fading as a theme changes", () => {
    const { container } = render(
      <Masthead>
        <span>Mail</span>
      </Masthead>,
    );
    const bar = container.firstElementChild as HTMLElement;
    expect(bar.dataset.slot).toBe("masthead");
    expect(bar.hasAttribute("data-variant")).toBe(false);
    expect(bar.className).toBe(partClass("masthead"));
    for (const [property, classes] of [
      ["background-color", "bg-sidebar"],
      ["color", "text-sidebar-foreground"],
      ["transition-property", "transition-colors"],
      ["transition-duration", "duration-200"],
      ["transition-timing-function", "ease-out"],
    ])
      expect(partCascaded(bar, property), property).toBe(
        drawn("masthead", classes, property),
      );
    expect(partCascaded(bar, "--orz-background")).toBe("var(--orz-sidebar)");
    // Its ground is all it changes for what it holds: a control on it is drawn as on the page.
    const child = bar.firstElementChild as Element;
    for (const token of ["--orz-card", "--orz-foreground", "--orz-input"])
      expect(partCascaded(child, token), token).toBeUndefined();
  });

  it("is the caller's element with asChild, its classes after the bar's", () => {
    const { container } = render(
      <Masthead asChild className="sticky top-0 h-14">
        <header>Mail</header>
      </Masthead>,
    );
    const bar = container.firstElementChild as HTMLElement;
    expect(bar.tagName).toBe("HEADER");
    expect(bar.dataset.slot).toBe("masthead");
    expect(bar.className).toBe(`${partClass("masthead")} sticky top-0 h-14`);
  });

  it("hands down a floor for what is cut into it, a step off its own colour", () => {
    const { container } = render(<Masthead />);
    const bar = container.firstElementChild as HTMLElement;
    expect(partCascaded(bar, "--orz-color-groove")).toContain(
      "var(--orz-sidebar)",
    );
  });

  it("draws the current tab on it as anywhere, a block", () => {
    const { getByText } = render(
      <Masthead>
        <TabNav aria-label="Sections">
          <TabNavLink href="#mail" current>
            Mail
          </TabNavLink>
        </TabNav>
      </Masthead>,
    );
    const link = getByText("Mail").closest("a") as Element;
    expect(partCascaded(link, "background-color")).toBe(
      drawn(
        "tab-nav-link",
        "bg-[var(--orz-color-current,var(--orz-card))]",
        "background-color",
      ),
    );
    expect(partCascaded(link, "background-image")).toBeUndefined();
  });
});
