import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { DownloadIcon, FileTextIcon } from "lucide-react";
import { type ComponentProps, createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DropdownMenu,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { LinkChip, LinkChipAction } from "../src/components/link-chip.tsx";
import { sel } from "../src/names/index.ts";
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
    expect(read("color")).toBe("var(--orz-primary-ink)");
    for (const looks of [pointed, held])
      expect(read("color", looks)).toBe("var(--orz-primary-ink-raised)");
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

describe("LinkChip action", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const download = (
    <LinkChipAction aria-label="Download notes">
      <DownloadIcon />
    </LinkChipAction>
  );
  const part = (name: Parameters<typeof sel>[0]) => {
    const found = document.querySelector(sel(name));
    if (found === null) throw new Error(`no ${name}`);
    return found;
  };
  const group = () => part("orz-link-chip-group");
  const action = () => part("orz-link-chip-action");

  /** Stands the chip's pieces on lines, as a browser lays them out, with the mark after the last. */
  function lay(...pieces: [left: number, top: number, width: number][]) {
    const rects = pieces.map(
      ([left, top, width]) => new DOMRect(left, top, width, 20),
    );
    const last = rects.at(-1) as DOMRect;
    vi.spyOn(screen.getByRole("link"), "getClientRects").mockReturnValue(
      rects as never,
    );
    vi.spyOn(
      part("orz-link-chip-end"),
      "getBoundingClientRect",
    ).mockReturnValue(new DOMRect(last.right, last.top, 0, 20));
    vi.spyOn(action() as HTMLElement, "offsetWidth", "get").mockReturnValue(22);
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(
      400,
    );
  }
  const enter = (init = {}) => fireEvent.pointerEnter(group(), init);

  it("draws one chip and nothing round it without one", () => {
    const { container, rerender } = render(<LinkChip href="#">a</LinkChip>);
    const alone = container.innerHTML;
    for (const none of [undefined, null, false]) {
      rerender(
        <LinkChip href="#" action={none}>
          a
        </LinkChip>,
      );
      expect(container.innerHTML).toBe(alone);
    }
    expect(container.firstElementChild).toBe(screen.getByRole("link"));
  });

  it("is a control of its own: a press on it is none on the link, whose props stay the link's", () => {
    const onLink = vi.fn((event) => event.preventDefault());
    const onAction = vi.fn();
    const ref = createRef<HTMLAnchorElement>();
    render(
      <LinkChip
        href="#"
        ref={ref}
        className="font-bold"
        title="notes.md"
        onClick={onLink}
        action={
          <LinkChipAction aria-label="More" onClick={onAction}>
            <DownloadIcon />
          </LinkChipAction>
        }
      >
        notes
      </LinkChip>,
    );
    const link = screen.getByRole("link", { name: "notes" });
    const button = screen.getByRole("button", { name: "More" });
    expect(ref.current).toBe(link);
    expect(link.classList).toContain("font-bold");
    expect(link.title).toBe("notes.md");
    expect(button.getAttribute("type")).toBe("button");
    fireEvent.click(button);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onLink).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(onLink).toHaveBeenCalledTimes(1);
  });

  it("with asChild, is the caller's link, drawn with no line of its own", () => {
    render(
      <LinkChip
        href="#"
        action={
          <LinkChipAction asChild aria-label="Download notes">
            <a href="/notes.md" download>
              <DownloadIcon />
            </a>
          </LinkChipAction>
        }
      >
        notes
      </LinkChip>,
    );
    const link = screen.getByRole("link", { name: "Download notes" });
    expect(link.getAttribute("href")).toBe("/notes.md");
    expect(link.hasAttribute("type")).toBe(false);
    expect(partCascaded(link, "text-decoration-line")).toBe("none");
  });

  // UI-292: what is laid out as a block, or can be selected, comes along with a copied sentence.
  it("puts nothing in the line that a copy of the sentence takes along", () => {
    render(
      <LinkChip href="#" icon={FileTextIcon} action={download}>
        notes
      </LinkChip>,
    );
    for (const touch of [false, true]) {
      for (const el of [group(), part("orz-link-chip-end")])
        expect(partCascaded(el, "display", { touch }) ?? "inline").toBe(
          "inline",
        );
      expect(partCascaded(action(), "display", { touch }) ?? "").not.toMatch(
        /flex|grid|^block/,
      );
      for (const el of [action(), part("orz-link-chip-ground")])
        expect(partCascaded(el, "user-select", { touch })).toBe("none");
      expect(
        partCascaded(action().firstElementChild as Element, "display", {
          touch,
        }),
      ).toBe("inline");
    }
  });

  const SHOWN = "--orz-link-chip-shown";
  const shown = (looks = {}) => partCascaded(group(), SHOWN, looks);

  it("waits for the pointer, then stands at the end of the chip's last line", () => {
    render(
      <LinkChip href="#" wrap action={download}>
        notes
      </LinkChip>,
    );
    lay([200, 0, 100], [10, 22, 60]);
    // Not placed, it has nowhere to stand, whatever the pointer does.
    expect(shown({ hover: true })).toBe("0");
    expect(document.querySelectorAll(sel("orz-link-chip-ground"))).toHaveLength(
      1,
    );
    enter();
    expect(shown()).toBe("0");
    expect(shown({ hover: true })).toBe("1");
    expect(partCascaded(action(), "opacity")).toBe(`var(${SHOWN})`);
    expect(partCascaded(action(), "position")).toBe("absolute");
    expect(group().hasAttribute("data-broken")).toBe(true);
    // One ground to a line, the last one's with the action.
    const grounds = [...document.querySelectorAll(sel("orz-link-chip-ground"))];
    expect(grounds.map((el) => el.hasAttribute("data-end"))).toEqual([
      false,
      true,
    ]);
    const start = (el: Element) =>
      (el as HTMLElement).style.getPropertyValue("--orz-link-chip-start");
    expect(start(grounds[0] as Element)).toBe("130px");
    expect(start(part("orz-link-chip-end"))).toBe("-60px");
    expect(group().hasAttribute("data-tucked")).toBe(false);
  });

  it("leaves the ground to the group, which draws the two as one", () => {
    render(
      <LinkChip href="#" action={download}>
        notes
      </LinkChip>,
    );
    lay([10, 0, 60]);
    const link = screen.getByRole("link");
    const own = (looks: object) => [
      partCascaded(link, "background-color", looks),
      partCascaded(link, "--orz-link-chip-past", looks),
      partCascaded(link, "--orz-link-chip-halo", looks),
    ];
    const held = { hover: true, active: true };
    expect(own(held)[0]).toBe("var(--orz-color-tone-3)");
    enter();
    for (const looks of [{ hover: true }, held])
      expect(own(looks)).toEqual(["#0000", "transparent", "transparent"]);
    // On touch the action stands beside the chip, and the chip draws its own.
    expect(own({ touch: true, active: true })[0]).toBe(
      "var(--orz-color-tone-3)",
    );
  });

  it("steps the ink of the two with their ground, wherever on them the pointer is", () => {
    render(
      <LinkChip href="#" action={download}>
        notes
      </LinkChip>,
    );
    lay([10, 0, 60]);
    enter();
    const ink = (looks = {}) =>
      partCascaded(group(), "--orz-link-chip-ink", looks);
    for (const el of [screen.getByRole("link"), action()])
      for (const looks of [{}, { hover: true }])
        expect(partCascaded(el, "color", looks)).toBe(
          "var(--orz-link-chip-ink)",
        );
    expect(ink()).toBe("var(--orz-primary-ink)");
    expect(ink({ hover: true })).toBe("var(--orz-primary-ink-raised)");
    // On touch, only as the link is held.
    expect(ink({ touch: true, hover: true })).toBe("var(--orz-primary-ink)");
    screen.getByRole("link").setAttribute("data-active", "");
    expect(ink({ touch: true })).toBe("var(--orz-primary-ink-raised)");
  });

  it("is tucked over the chip's own end where the line has no room for it", () => {
    render(
      <LinkChip href="#" action={download}>
        notes
      </LinkChip>,
    );
    lay([300, 0, 90]);
    enter();
    expect(group().hasAttribute("data-tucked")).toBe(true);
    expect(partCascaded(group(), "--orz-link-chip-room")).toBe("0px");
    expect(partCascaded(action(), "background-color")).toBe(
      "var(--orz-background)",
    );
  });

  it("stays away from a pointer that comes selecting text", () => {
    render(
      <LinkChip href="#" action={download}>
        notes
      </LinkChip>,
    );
    lay([10, 0, 60]);
    enter({ buttons: 1 });
    expect(shown({ hover: true })).toBe("0");
    enter();
    expect(shown({ hover: true })).toBe("1");
    enter({ buttons: 1 });
    expect(shown({ hover: true })).toBe("0");
  });

  it("shows for the focus on the link or on itself, and while its menu is open", () => {
    const menu = (open: boolean) => (
      <DropdownMenu open={open}>
        <LinkChip
          href="#"
          action={
            <DropdownMenuTrigger asChild>
              <LinkChipAction aria-label="More">
                <DownloadIcon />
              </LinkChipAction>
            </DropdownMenuTrigger>
          }
        >
          notes
        </LinkChip>
      </DropdownMenu>
    );
    const { rerender } = render(menu(false));
    lay([10, 0, 60]);
    fireEvent.focus(screen.getByRole("link"));
    expect(group().hasAttribute("data-placed")).toBe(true);
    expect(shown()).toBe("0");
    for (const inside of [screen.getByRole("link"), action()]) {
      // How part-css.ts marks a part focused from the keyboard, on one the part read holds.
      inside.setAttribute("data-focus-visible", "");
      expect(shown()).toBe("1");
      inside.removeAttribute("data-focus-visible");
    }
    rerender(menu(true));
    expect(action().getAttribute("aria-expanded")).toBe("true");
    expect(shown()).toBe("1");
    expect(partCascaded(action(), "--orz-link-chip-icon")).toBe("1");
    // A press on the arrow that goes on into the menu is no selection of text.
    enter({ buttons: 1 });
    expect(shown()).toBe("1");
  });

  it("stands in the line on touch, whole, and as wide as a finger hits there", () => {
    render(
      <LinkChip href="#" action={download}>
        notes
      </LinkChip>,
    );
    lay([10, 0, 60]);
    enter();
    const touch = { touch: true, hover: true };
    expect(shown(touch)).toBe("0");
    expect(partCascaded(action(), "opacity", touch)).toBeUndefined();
    expect(partCascaded(action(), "position", touch)).toBeUndefined();
    expect(partCascaded(action(), "width", touch)).toBe("24px");
    expect(
      partCascaded(action(), "--orz-link-chip-icon", touch),
    ).toBeUndefined();
    expect(partCascaded(group(), "white-space", touch)).toBe("nowrap");
    expect(partCascaded(screen.getByRole("link"), "max-width", touch)).toMatch(
      /^calc\(100% .*- 24px\)$/,
    );
  });

  // A table's cell is as wide as the chip and its margins, which take back its padding: the name
  // was cut with nothing beside it (UI-740). No widths are measured here; the `SizedByIt` story does.
  it("leaves a box sized by it the room its padding takes, and ends with that box", () => {
    render(
      <>
        <LinkChip href="#a">plain</LinkChip>
        <LinkChip href="#b" boxed>
          boxed
        </LinkChip>
        <LinkChip href="#c" wrap>
          wrapped
        </LinkChip>
        <LinkChip href="#d" action={download}>
          notes
        </LinkChip>
      </>,
    );
    const link = (name: string) => screen.getByRole("link", { name });
    const plain = link("plain");
    expect(partCascaded(plain, "margin-right")).toBe("max(-.22em, -100%)");
    expect(partCascaded(plain, "max-width")).toBe("calc(100% + .22em)");
    expect(partCascaded(link("boxed"), "max-width")).toBe("100%");
    expect(partCascaded(link("wrapped"), "max-width")).toBeUndefined();
    // The action's 24px and the gap before it come off that.
    expect(partCascaded(link("notes"), "max-width", { touch: true })).toBe(
      "calc(100% + .12em - 24px)",
    );
  });

  it("only fades in where less motion is asked for, and is left off paper", () => {
    render(
      <LinkChip href="#" action={download}>
        notes
      </LinkChip>,
    );
    const out = (looks = {}) =>
      partCascaded(group(), "--orz-link-chip-out", looks);
    expect(out()).toBe("0");
    expect(out({ reduce: true })).toBe("1");
    expect(shown({ reduce: true })).toBe("0");
    expect(
      partCascaded(part("orz-link-chip-end"), "visibility", { print: true }),
    ).toBe("hidden");
  });

  it("boxed, is a block of its own beside the chip's", () => {
    render(
      <LinkChip href="#" boxed action={download}>
        notes
      </LinkChip>,
    );
    expect(document.querySelector(sel("orz-link-chip-ground"))).toBeNull();
    expect(partCascaded(action(), "background-color")).toBe("var(--orz-card)");
    expect(partCascaded(action(), "--tw-shadow")).toBe(
      "var(--orz-shadow-raised)",
    );
  });
});
