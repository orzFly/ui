import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { FileTextIcon } from "lucide-react";
import { type ComponentProps, createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { LinkChip } from "../src/components/link-chip.tsx";
import { drawnIconSize } from "./icon-size.ts";
import { drawn, partCascaded } from "./part-css.ts";

const THEME = readFileSync(join(import.meta.dirname, "../theme.css"), "utf8");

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

  it("has no line and no ground until the pointer brings one up, past its box", () => {
    render(<LinkChip href="#">plain</LinkChip>);
    const link = screen.getByRole("link");
    const read = (property: string, looks = {}) =>
      partCascaded(link, property, looks);
    for (const looks of [{}, { hover: true }, { active: true }])
      expect(read("text-decoration-line", looks)).toBe("none");

    const PAST = "--orz-link-chip-past";
    const HALO = "--orz-link-chip-halo";
    expect(read("background-color")).toBeUndefined();
    expect([read(PAST), read(HALO)]).toEqual(["transparent", "transparent"]);

    const pointed = { hover: true };
    expect(read("background-color", pointed)).toBe("var(--orz-color-tone-2)");
    expect(read(PAST, pointed)).toBe("var(--orz-color-tone-2)");
    expect(read(HALO, pointed)).toBe("transparent");

    const held = { hover: true, active: true };
    expect(read("background-color", held)).toBe("var(--orz-color-tone-3)");
    expect(read(HALO, held)).toBe("var(--orz-color-tone-1)");

    // The words keep their place: the padding is given back by the margin, and what is past it is a
    // shadow.
    expect(read("margin-left")).toBe(`-${read("padding-left")}`);
    expect(read("box-shadow")).toContain("var(--orz-link-chip-reach)");
  });

  it("goes to the ground held in the same strength all over, over the halo and off it", () => {
    render(<LinkChip href="#">plain</LinkChip>);
    const past = partCascaded(
      screen.getByRole("link"),
      "--orz-link-chip-past",
      { active: true },
    );
    const share = Number(/([\d.]+)%/.exec(past ?? "")?.[1]) / 100;
    const tone = (step: number) =>
      Number(
        new RegExp(
          `--orz-color-tone-${step}: color-mix\\(\\s*in oklab,\\s*var\\(--orz-foreground\\) ([\\d.]+)%`,
        ).exec(THEME)?.[1],
      ) / 100;
    expect(1 - (1 - share) * (1 - tone(1))).toBeCloseTo(tone(3), 3);
  });

  it("has a ring round the words and nothing past it when focused from the keyboard", () => {
    render(<LinkChip href="#">plain</LinkChip>);
    const link = screen.getByRole("link");
    for (const looks of [{}, { hover: true }, { active: true }]) {
      const focused = { ...looks, focusVisible: true };
      expect(partCascaded(link, "--orz-link-chip-past", focused)).toBe(
        "transparent",
      );
      expect(partCascaded(link, "--orz-link-chip-halo", focused)).toBe(
        "transparent",
      );
      expect(partCascaded(link, "outline-color", focused)).toBe(
        "var(--orz-ring)",
      );
    }
  });

  it("boxed, has no line either, and nothing past its block", () => {
    render(
      <LinkChip href="#" boxed>
        plain
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    for (const looks of [{}, { hover: true }, { active: true }]) {
      expect(partCascaded(link, "text-decoration-line", looks)).toBe("none");
      expect(partCascaded(link, "--orz-link-chip-past", looks)).toBe(undefined);
    }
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

  it("reaches less far, with no halo, while it is broken over two lines", () => {
    const onPointerEnter = vi.fn();
    render(
      <LinkChip href="#" wrap onPointerEnter={onPointerEnter}>
        a label long enough to wrap
      </LinkChip>,
    );
    const link = screen.getByRole("link");
    const pieces = vi.spyOn(link, "getClientRects");
    const reach = () => partCascaded(link, "--orz-link-chip-reach");
    const enterWith = (count: number) => {
      pieces.mockReturnValue(
        Array.from({ length: count }, () => new DOMRect()) as never,
      );
      fireEvent.pointerEnter(link);
    };
    enterWith(2);
    expect(onPointerEnter).toHaveBeenCalledTimes(1);
    expect(link.hasAttribute("data-broken")).toBe(true);
    expect(reach()).toBe("1.5px");
    expect(
      partCascaded(link, "--orz-link-chip-halo", { hover: true, active: true }),
    ).toBe("transparent");
    enterWith(1);
    expect(link.hasAttribute("data-broken")).toBe(false);
    expect(reach()).toBe("4px");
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
