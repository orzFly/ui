import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Banner } from "../src/components/banner.tsx";

describe("Banner", () => {
  it("draws itself wherever it stands, ruled off along its foot, reading nothing off its parent", () => {
    const { container } = render(<Banner />);
    const banner = container.firstElementChild as HTMLElement;
    expect(banner.dataset.slot).toBe("banner");
    expect(banner.className.split(/\s+/)).toEqual([
      "bg-card/95",
      "backdrop-blur",
      "supports-[backdrop-filter]:bg-card/80",
      "border-b",
    ]);
  });
});
