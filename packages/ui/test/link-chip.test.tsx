import { render, screen } from "@testing-library/react";
import { FileTextIcon } from "lucide-react";
import { type ComponentProps, createRef } from "react";
import { describe, expect, it } from "vitest";
import { LinkChip } from "../src/components/link-chip.tsx";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded } from "./part-css.ts";

/** Whether each class sets on `el`'s part what the cascade gives it, property by property. */
function drawsAs(
  el: Element,
  classes: string,
  properties: string[],
  query: Parameters<typeof partCascaded>[2] = {},
) {
  for (const property of properties)
    expect(partCascaded(el, property, query), `${classes} ${property}`).toBe(
      drawn("link-chip", classes, property, query),
    );
}

describe("LinkChip", () => {
  it("is an anchor that truncates its own label", () => {
    render(<LinkChip href="https://app.example/a">notes</LinkChip>);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("https://app.example/a");
    expect(link.getAttribute("data-slot")).toBe("link-chip");
    expect(partCascaded(link, "text-overflow")).toBe("ellipsis");
    expect((link.lastElementChild as HTMLElement).textContent).toBe("notes");
  });

  // UI-292: a flex or grid chip makes each of its children a block, which
  // Chromium copies on a line of its own.
  it("lays out nothing inside it as a block", () => {
    render(<LinkChip href="#">notes</LinkChip>);
    expect(partCascaded(screen.getByRole("link"), "display")).toBe(
      "inline-block",
    );
  });

  // ui-codemirror's staged token draws the same box and icon, in its own CSS:
  // its tests compare the two (staged-token-atoms.test.tsx).
  it("draws one line cut at its end, a block when boxed, and an icon on its line", () => {
    render(
      <LinkChip href="#" boxed icon={FileTextIcon}>
        notes
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    drawsAs(
      link,
      "inline-block max-w-full text-ellipsis align-baseline -my-[2px] leading-[1.2] whitespace-nowrap",
      [
        "display",
        "max-width",
        "text-overflow",
        "white-space",
        "line-height",
        "margin-top",
        "vertical-align",
      ],
    );
    drawsAs(
      link,
      "rounded-[min(var(--orz-radius-chip),6px)] bg-card px-[0.36em] py-[2px] shadow-raised no-underline",
      [
        "border-radius",
        "background-color",
        "padding-left",
        "padding-top",
        "--tw-shadow",
        "text-decoration-line",
      ],
    );
    drawsAs(link, "hover:shadow-raised-hover", ["--tw-shadow"], {
      hover: true,
    });
    drawsAs(link, "active:shadow-raised-held", ["--tw-shadow"], {
      active: true,
    });
    const icon = link.querySelector("svg");
    if (!icon) throw new Error("no icon");
    expect(drawnIconSize(icon)).toBe("size-[1em]");
    for (const property of ["display", "vertical-align", "margin-right"])
      expect(partCascaded(icon, property), property).toBe(
        drawn("link-chip-icon", "inline align-top me-[0.28em]", property),
      );
  });

  it("is underlined until the pointer brings its key up, unless boxed", () => {
    const { rerender } = render(<LinkChip href="#">plain</LinkChip>);
    const link = screen.getByRole("link");
    expect(partCascaded(link, "text-decoration-line")).toBe("underline");
    expect(partCascaded(link, "background-color")).toBeUndefined();
    drawsAs(
      link,
      "hover:bg-tone-2 hover:decoration-transparent",
      ["background-color", "text-decoration-color"],
      { hover: true },
    );
    // The key's room is always there, given back by the margin.
    expect(partCascaded(link, "margin-left")).toBe(
      `-${partCascaded(link, "padding-left")}`,
    );
    rerender(
      <LinkChip href="#" boxed>
        plain
      </LinkChip>,
    );
    expect(link.hasAttribute("data-boxed")).toBe(true);
    for (const looks of [{}, { hover: true }])
      expect(partCascaded(link, "text-decoration-line", looks)).toBe("none");
  });

  it("draws the icon before the label", () => {
    render(
      <LinkChip href="#" icon={FileTextIcon}>
        notes
      </LinkChip>,
    );
    const icon = screen.getByRole("link").firstElementChild as Element;
    expect(icon.tagName.toLowerCase()).toBe("svg");
    expect(partCascaded(icon, "vertical-align")).toBe("top");
    expect(drawnIconSize(icon)).toBe("size-[1em]");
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
    expect(link.hasAttribute("data-boxed")).toBe(true);
    expect(link.classList.contains("font-medium")).toBe(true);
    expect(link.querySelector("svg")).not.toBeNull();
    expect((link.lastElementChild as HTMLElement).textContent).toBe("Issue 7");
  });
});

describe("LinkChip wrap", () => {
  it("is an inline box whose label breaks with the text around it", () => {
    render(
      <LinkChip href="#" icon={FileTextIcon} wrap>
        a label long enough to wrap
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    expect(link.hasAttribute("data-wrap")).toBe(true);
    drawsAs(link, "inline whitespace-nowrap box-decoration-clone", [
      "display",
      "white-space",
      "box-decoration-break",
    ]);
    expect(partCascaded(link, "text-overflow")).toBeUndefined();
    const label = link.lastElementChild as HTMLElement;
    expect(partCascaded(label, "white-space")).toBe("normal");
    const icon = link.querySelector("svg");
    if (!icon) throw new Error("no icon");
    expect(partCascaded(icon, "vertical-align")).toBe("-.125em");
  });

  // An inline box is drawn round the font's ascent and descent, so padding above or below would lay
  // one line's piece over the last's.
  it("has no padding above or below when boxed", () => {
    render(
      <LinkChip href="#" wrap boxed>
        notes
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    expect(link.hasAttribute("data-boxed")).toBe(true);
    expect(partCascaded(link, "border-width")).toBeUndefined();
    expect(partCascaded(link, "padding-top")).toBeUndefined();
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
    expect(link.hasAttribute("data-wrap")).toBe(true);
    expect(partCascaded(link, "display")).toBe("inline");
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
      expect(partCascaded(el, "display") ?? "inline").not.toMatch(
        /^(inline-)?(block|flex|grid)$/,
      );
  });
});
