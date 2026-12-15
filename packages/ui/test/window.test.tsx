import { render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it } from "vitest";
import { Pane } from "../src/components/pane.tsx";
import { Window, WindowTitleBar } from "../src/components/window.tsx";

const classes = (element: React.ReactElement) => {
  const { container } = render(element);
  return (container.firstElementChild as HTMLElement).className.split(/\s+/);
};
const windowClasses = (props: ComponentProps<typeof Window>) =>
  classes(<Window {...props} />);

describe("Window", () => {
  it("frames only a window, dropping the frame on the edge it is docked against", () => {
    expect(windowClasses({})).toEqual(
      expect.arrayContaining(["rounded-overlay", "border"]),
    );
    expect(
      windowClasses({ docked: { initial: "fill", md: "bottom" } }),
    ).toEqual(
      expect.arrayContaining([
        "rounded-none",
        "border-0",
        "md:rounded-b-none",
        "md:border-b-0",
      ]),
    );
    expect(classes(<Pane />).join(" ")).not.toMatch(/rounded|border/);
  });

  it("hands a window's fill down as the ground", () => {
    expect(windowClasses({})).toContain("[--background:var(--popover)]");
    expect(classes(<Pane />).join(" ")).not.toMatch(/--background/);
  });

  it("is a window by its slot", () => {
    const { container } = render(<Window />);
    const window = container.firstElementChild as HTMLElement;
    expect(window.dataset.slot).toBe("window");
    expect(window.hasAttribute("data-variant")).toBe(false);
  });
});

describe("WindowTitleBar", () => {
  it("rules itself off from the window it heads", () => {
    expect(classes(<WindowTitleBar />)).toContain("border-b");
  });
});
