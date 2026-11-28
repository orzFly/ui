import { render, screen } from "@testing-library/react";
import { FileTextIcon } from "lucide-react";
import { type ComponentProps, createRef } from "react";
import { describe, expect, it } from "vitest";
import {
  LinkChip,
  RICH_CHIP_ICON,
  RICH_CHIP_SKIN,
  RICH_CHIP_STRUCTURE,
  RICH_CHIP_WRAP,
  RICH_CHIP_WRAP_ICON,
  RICH_CHIP_WRAP_LABEL,
} from "../src/components/link-chip.tsx";

const SKIN = RICH_CHIP_SKIN.split(" ")[0] as string;

describe("LinkChip", () => {
  it("is an anchor that truncates its own label", () => {
    render(<LinkChip href="https://app.example/a">notes</LinkChip>);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://app.example/a");
    expect(link.getAttribute("data-slot")).toBe("link-chip");
    expect(link.classList.contains("text-ellipsis")).toBe(true);
    expect((link.lastElementChild as HTMLElement).textContent).toBe("notes");
  });

  // UI-292: a flex or grid chip makes each of its children a block, which
  // Chromium copies on a line of its own.
  it("lays out nothing inside it as a block", () => {
    const display = RICH_CHIP_STRUCTURE.split(" ").filter((c) =>
      /^(inline-)?(block|flex|grid)$/.test(c),
    );
    expect(display).toEqual(["inline-block"]);
  });

  it("underlines on hover unless boxed", () => {
    const { rerender } = render(<LinkChip href="#">plain</LinkChip>);
    const link = screen.getByRole("link");
    expect(link.classList.contains("hover:underline")).toBe(true);
    expect(link.classList.contains(SKIN)).toBe(false);
    rerender(
      <LinkChip href="#" boxed>
        plain
      </LinkChip>,
    );
    expect(link.classList.contains(SKIN)).toBe(true);
    expect(link.classList.contains("hover:underline")).toBe(false);
  });

  it("draws the icon before the label", () => {
    render(
      <LinkChip href="#" icon={FileTextIcon}>
        notes
      </LinkChip>,
    );
    const icon = screen.getByRole("link").firstElementChild as Element;
    expect(icon.tagName.toLowerCase()).toBe("svg");
    expect(icon.getAttribute("class")).toContain(RICH_CHIP_ICON);
  });

  it("with asChild, renders the child element as the chip", () => {
    function RouterLink({
      to,
      ...props
    }: ComponentProps<"a"> & { to: string }) {
      return <a data-router href={`/app${to}`} {...props} />;
    }
    render(
      <LinkChip asChild boxed icon={FileTextIcon} className="font-medium">
        <RouterLink to="/issues/7">Issue 7</RouterLink>
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    expect(link.hasAttribute("data-router")).toBe(true);
    expect(link.getAttribute("href")).toBe("/app/issues/7");
    expect(link.classList.contains(SKIN)).toBe(true);
    expect(link.classList.contains("font-medium")).toBe(true);
    expect(link.querySelector("svg")).not.toBeNull();
    expect((link.lastElementChild as HTMLElement).textContent).toBe("Issue 7");
  });
});

describe("LinkChip wrap", () => {
  const classes = (el: Element) =>
    (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

  it("is an inline box whose label breaks with the text around it", () => {
    render(
      <LinkChip href="#" icon={FileTextIcon} wrap>
        a label long enough to wrap
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    for (const name of RICH_CHIP_WRAP.split(" "))
      expect(classes(link)).toContain(name);
    expect(classes(link)).not.toContain("inline-block");
    expect(classes(link)).not.toContain("text-ellipsis");
    const label = link.lastElementChild as HTMLElement;
    expect(label.className).toBe(RICH_CHIP_WRAP_LABEL);
    expect(link.querySelector("svg")?.getAttribute("class")).toContain(
      RICH_CHIP_WRAP_ICON,
    );
  });

  it("drops the skin's block padding when boxed", () => {
    render(
      <LinkChip href="#" wrap boxed>
        notes
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    expect(classes(link)).toContain(SKIN);
    expect(classes(link)).toContain("py-0");
    expect(classes(link)).not.toContain("py-px");
  });

  it("keeps the caller's parts of the label as they are", () => {
    render(
      <LinkChip href="#" wrap>
        <span className="whitespace-nowrap select-all">T-12</span>{" "}
        <span className="select-none">Remember the zoom</span>
      </LinkChip>,
    );
    const label = screen.getByRole("link").lastElementChild as HTMLElement;
    expect(label.textContent).toBe("T-12 Remember the zoom");
    expect([...label.children].map((part) => part.className)).toEqual([
      "whitespace-nowrap select-all",
      "select-none",
    ]);
  });

  it("with asChild, wraps the child element and hands it to the caller's ref", () => {
    const ref = createRef<HTMLAnchorElement>();
    render(
      <LinkChip asChild wrap ref={ref} icon={FileTextIcon}>
        <a data-router href="/issues/7">
          Issue 7
        </a>
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    expect(link.hasAttribute("data-router")).toBe(true);
    for (const name of RICH_CHIP_WRAP.split(" "))
      expect(classes(link)).toContain(name);
    expect(ref.current).toBe(link);
  });

  it("hands its anchor to the caller's ref", () => {
    const ref = createRef<HTMLAnchorElement>();
    render(
      <LinkChip href="#" wrap ref={ref}>
        notes
      </LinkChip>,
    );
    expect(ref.current).toBe(screen.getByRole("link"));
  });

  // UI-292: anything laid out as a block is copied on a line of its own.
  it("lays out nothing in it as a block", () => {
    render(
      <LinkChip href="#" icon={FileTextIcon} boxed wrap>
        notes
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    for (const el of [link, ...link.querySelectorAll("*")])
      expect(
        classes(el).filter((name) =>
          /^(inline-)?(block|flex|grid)$/.test(name),
        ),
      ).toEqual([]);
  });
});
