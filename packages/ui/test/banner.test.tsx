import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Banner } from "../src/components/banner.tsx";
import { partClass } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";

describe("Banner", () => {
  it("draws itself wherever it stands, in the shell's colour with no rule along its foot, reading nothing off its parent", () => {
    const { container } = render(<Banner />);
    const banner = container.firstElementChild as HTMLElement;
    expect(banner.dataset.slot).toBe("banner");
    expect(banner.className).toBe(partClass("banner"));
    const drawsOf = (property: string, classes: string) => {
      const won = partDeclaration(banner, property);
      // Its own rule, which no ancestor's class or slot selects.
      expect(won?.selector, property).toBe(".orz-banner");
      expect(won?.value, property).toBe(drawn("banner", classes, property));
    };
    drawsOf("backdrop-filter", "backdrop-blur");
    drawsOf("--tw-backdrop-blur", "backdrop-blur");
    // Where it can blur what scrolls under it, it lets more through.
    drawsOf(
      "background-color",
      "bg-sidebar/95 supports-[backdrop-filter]:bg-sidebar/88",
    );
    expect(partCascaded(banner, "background-color")).not.toBe(
      drawn("banner", "bg-sidebar/95", "background-color"),
    );
    expect(partCascaded(banner, "border-bottom-width")).toBeUndefined();
    expect(partCascaded(banner, "--orz-background")).toBe("var(--orz-sidebar)");
  });
});
