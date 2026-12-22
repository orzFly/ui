import { act, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbMenu,
  BreadcrumbMenuLink,
  BreadcrumbMenuSub,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbText,
} from "../src/components/breadcrumb.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { partClass, readPart } from "../src/names/index.ts";
import { buttonCascaded, buttonDeclaration } from "./button-css.ts";
import { drawn, partCascaded, partDeclaration, partPx } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";
import { tokenPx } from "./touch-lengths.ts";

// What the breadcrumb look draws, read from its CSS (part-css.ts) and held to the classes it was
// written in: its names at the root's size, a list drawn flush, its separators and their icons,
// what it draws on its Buttons and its menus, and the turn of a separator button's ›, which the
// style probe cannot force (it puts no state on an ancestor). Each case renders a tree of its
// own: happy-dom keeps a selector's match after an ancestor's class changes.

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000, "breadcrumb-list");
  // A floating menu, not a phone's sheet.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});
const TOUCH = { touch: true } as const;
const SIZES = ["xs", "sm", "default"] as const;
type Size = (typeof SIZES)[number];

/**
 * A path at `size`: a link with a menu, a level of words with a menu, a link
 * with a plain separator, the page.
 */
function Path({
  size,
  label = size ?? "auto",
  ...props
}: Omit<React.ComponentProps<typeof Breadcrumb>, "size"> & {
  size?: Size;
  label?: string;
}) {
  return (
    <Breadcrumb aria-label={label} size={size} {...props}>
      <BreadcrumbItem>
        <BreadcrumbLink href="#guides">Guides {label}</BreadcrumbLink>
        <BreadcrumbMenu label={`Pages in guides ${label}`}>
          <BreadcrumbMenuLink href="#setup">Setup</BreadcrumbMenuLink>
          <BreadcrumbMenuSub label="Patterns" current>
            <BreadcrumbMenuLink href="#forms" current>
              Forms
            </BreadcrumbMenuLink>
          </BreadcrumbMenuSub>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbText>Patterns {label}</BreadcrumbText>
        <BreadcrumbMenu label={`Pages in patterns ${label}`}>
          <BreadcrumbMenuLink href="#forms" current>
            Forms
          </BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbLink href="#forms">Forms {label}</BreadcrumbLink>
        <BreadcrumbSeparator />
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>Fields {label}</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  );
}

const within = (root: Element, slot: string) => {
  const el = root.querySelector(`[data-slot="${slot}"]`);
  if (el === null) throw new Error(`no ${slot}`);
  return el;
};
const nav = (label: string) => screen.getByRole("navigation", { name: label });
const trigger = (label: string) =>
  screen.getByRole("button", { name: label }) as HTMLElement;

describe("Breadcrumb's look", () => {
  it("draws a name in the UI's words with 6px either side, in the smaller size at xs and sm", async () => {
    render(
      <div>
        {SIZES.map((size) => (
          <Path key={size} size={size} />
        ))}
      </div>,
    );
    await settle();
    for (const size of SIZES) {
      const root = nav(size);
      expect(readPart(root, "breadcrumb")?.size).toBe(size);
      const type = size === "default" ? "text-ui" : "text-ui-sm";
      for (const slot of ["breadcrumb-text", "breadcrumb-page"] as const) {
        const name = within(root, slot);
        for (const [property, from] of [
          ["font-size", type],
          ["line-height", type],
          ["padding-left", "px-1.5"],
          ["padding-right", "px-1.5"],
          ["display", "inline-flex"],
          ["align-items", "items-center"],
        ] as const)
          expect(
            partCascaded(name, property),
            `${size} ${slot} ${property}`,
          ).toBe(drawn(slot, from, property));
        // Measured unwrapped and at its width.
        for (const [property, value] of [
          ["white-space", "nowrap"],
          ["flex-shrink", "0"],
        ] as const) {
          const won = partDeclaration(name, property);
          expect(won?.value, `${size} ${slot} ${property}`).toBe(value);
          expect(won?.layer, `${size} ${slot} ${property}`).toBe("orz.base");
        }
      }
      const text = within(root, "breadcrumb-text");
      const page = within(root, "breadcrumb-page");
      expect(partCascaded(text, "font-weight")).toBe(
        drawn("breadcrumb-text", "font-medium", "font-weight"),
      );
      expect(partCascaded(text, "color")).toBe(
        drawn("breadcrumb-text", "text-muted-foreground", "color"),
      );
      expect(partCascaded(page, "font-weight")).toBe(
        drawn("breadcrumb-page", "font-semibold", "font-weight"),
      );
      expect(partCascaded(page, "color")).toBe(
        drawn("breadcrumb-page", "text-foreground", "color"),
      );
      // A level and the … lie across the line's middle, at their width.
      for (const slot of ["breadcrumb-item", "breadcrumb-overflow"]) {
        const el = within(root, slot);
        expect(partCascaded(el, "display"), slot).toBe("flex");
        expect(partCascaded(el, "align-items"), slot).toBe("center");
        expect(partCascaded(el, "flex-shrink"), slot).toBe("0");
      }
    }
  });

  it("lays its list out as one line across its middle, reaching past the start by a name's room when flush", async () => {
    render(
      <>
        <Path label="flush" flush />
        <Path label="plain" />
      </>,
    );
    await settle();
    const flush = within(nav("flush"), "breadcrumb-list");
    const plain = within(nav("plain"), "breadcrumb-list");
    expect(flush.hasAttribute("data-flush")).toBe(true);
    expect(plain.hasAttribute("data-flush")).toBe(false);
    for (const list of [flush, plain]) {
      for (const [property, value] of [
        ["display", "flex"],
        ["position", "relative"],
        ["min-width", "0"],
      ] as const) {
        const won = partDeclaration(list, property);
        expect(won?.value, property).toBe(value);
        expect(won?.layer, property).toBe("orz.base");
      }
      expect(partCascaded(list, "align-items")).toBe("center");
    }
    expect(partCascaded(flush, "margin-left")).toBe(
      drawn("breadcrumb-list", "-ms-1.5", "margin-left"),
    );
    expect(partCascaded(plain, "margin-left")).toBeUndefined();
  });

  it("draws a separator as wide as a separator button and its › as a button of its size draws an icon, which an icon's own size replaces", async () => {
    render(
      <>
        {SIZES.map((size) => (
          <Path key={size} size={size} />
        ))}
        <Breadcrumb aria-label="own">
          <BreadcrumbItem>
            <BreadcrumbLink href="#a">A</BreadcrumbLink>
            <BreadcrumbSeparator>
              <svg className="size-5" aria-hidden />
            </BreadcrumbSeparator>
          </BreadcrumbItem>
        </Breadcrumb>
      </>,
    );
    await settle();
    const icon = { xs: "size-3", sm: "size-3.5", default: "size-4" } as const;
    for (const size of SIZES) {
      const separator = within(nav(size), "breadcrumb-separator");
      const width = partDeclaration(separator, "width");
      expect(width?.value, size).toBe(
        drawn("breadcrumb-separator", size === "xs" ? "w-4" : "w-5", "width"),
      );
      expect(width?.layer, size).toBe("orz.base");
      expect(partCascaded(separator, "flex-shrink"), size).toBe("0");
      for (const [property, from] of [
        ["display", "inline-flex"],
        ["align-items", "items-center"],
        ["justify-content", "justify-center"],
        ["color", "text-muted-foreground"],
      ] as const)
        expect(partCascaded(separator, property), `${size} ${property}`).toBe(
          drawn("breadcrumb-separator", from, property),
        );
      const svg = separator.querySelector("svg") as Element;
      for (const property of ["width", "height"]) {
        const won = partDeclaration(svg, property);
        expect(won?.value, `${size} ${property}`).toBe(
          drawn("breadcrumb-separator", icon[size], property),
        );
        expect(won?.layer).toBe("orz.context");
        // One class: a badge's own icon rule, `.orz-badge > svg`, outweighs it.
        expect(won?.weight).toEqual([0, 1, 0]);
      }
    }
    const own = within(nav("own"), "breadcrumb-separator").querySelector(
      "svg",
    ) as Element;
    expect(partCascaded(own, "width")).toBe(
      drawn("breadcrumb-separator", "size-5", "width"),
    );
  });

  it("tightens a level's link to its words over its Button's own room, at every size", async () => {
    render(
      <div>
        {SIZES.map((size) => (
          <Path key={size} size={size} />
        ))}
      </div>,
    );
    await settle();
    for (const size of SIZES) {
      const link = within(nav(size), "breadcrumb-link");
      expect(readPart(link, "button")).toEqual({ variant: "ghost", size });
      for (const side of ["padding-left", "padding-right"]) {
        const won = buttonDeclaration(link, side);
        expect(won?.value, `${size} ${side}`).toBe(
          drawn("breadcrumb-link", "px-1.5", side),
        );
        expect(won?.layer, `${size} ${side}`).toBe("orz.context");
      }
      // Not squeezed, it keeps the width a Button keeps.
      expect(link.hasAttribute("data-squeeze")).toBe(false);
      expect(buttonCascaded(link, "flex-shrink")).toBe("0");
    }
  });

  it("lets a squeezed name give its width up down to nothing, on touch down to the touch spacing", () => {
    // Before it is measured every name is squeezed.
    const host = document.createElement("div");
    host.innerHTML = renderToString(<Path size="sm" />);
    document.body.append(host);
    try {
      for (const slot of [
        "breadcrumb-link",
        "breadcrumb-text",
        "breadcrumb-page",
      ]) {
        const name = within(host, slot);
        expect(name.hasAttribute("data-squeeze"), slot).toBe(true);
        expect(partCascaded(name, "min-width"), slot).toBe("0");
        expect(partCascaded(name, "flex-shrink"), slot).toBe("1");
        expect(partCascaded(name, "min-width", TOUCH), slot).toMatch(
          /^var\(--spacing-touch\b/,
        );
        expect(partPx(name, "min-width", TOUCH), slot).toBe(
          tokenPx("spacing-touch")[0],
        );
      }
      // On a link, over the Button's own width and shrink, as a caller's class did.
      const link = within(host, "breadcrumb-link");
      for (const property of ["min-width", "flex-shrink"])
        expect(buttonDeclaration(link, property)?.layer, property).toBe(
          "orz.context",
        );
    } finally {
      host.remove();
    }
  });
});

describe("Breadcrumb's separator button", () => {
  it("is narrow, 20px, 16px on an icon-xs Button, which it reads off its own size", async () => {
    render(
      <div>
        {SIZES.map((size) => (
          <Path key={size} size={size} />
        ))}
      </div>,
    );
    await settle();
    const icon = { xs: "icon-xs", sm: "icon-sm", default: "icon" } as const;
    for (const size of SIZES) {
      const button = trigger(`Pages in guides ${size}`);
      expect(readPart(button, "button")?.size).toBe(icon[size]);
      for (const touch of [false, true]) {
        const won = buttonDeclaration(button, "width", { touch });
        expect(won?.value, `${size} touch ${touch}`).toBe(
          drawn(
            "breadcrumb-menu-trigger",
            size === "xs" ? "w-4" : "w-5",
            "width",
          ),
        );
        expect(won?.layer).toBe("orz.context");
      }
    }
  });

  it("rests quiet and takes the ghost's foreground under the pointer and while its menu is open", async () => {
    render(<Path size="sm" />);
    await settle();
    const button = trigger("Pages in guides sm");
    const quiet = drawn(
      "breadcrumb-menu-trigger",
      "text-muted-foreground",
      "color",
    );
    const lit = drawn("breadcrumb-menu-trigger", "text-foreground", "color");
    expect(buttonCascaded(button, "color")).toBe(quiet);
    expect(buttonCascaded(button, "color", { hover: true })).toBe(lit);
    expect(buttonCascaded(button, "color", { touch: true, hover: true })).toBe(
      quiet,
    );
    fireEvent.keyDown(button, { key: "Enter" });
    await settle();
    expect(button.getAttribute("aria-expanded")).toBe("true");
    expect(buttonCascaded(button, "color")).toBe(lit);
  });

  it("stays quiet on a frame's lid in an intent, where its link takes the lid's foreground", async () => {
    render(
      <div className={partClass("frame-bar", { intent: "warning" })}>
        <Path label="lid" />
      </div>,
    );
    await settle();
    const button = trigger("Pages in guides lid");
    expect(buttonCascaded(button, "color")).toBe(
      drawn("breadcrumb-menu-trigger", "text-muted-foreground", "color"),
    );
    const link = within(nav("lid"), "breadcrumb-link");
    expect(buttonDeclaration(link, "color")?.selector).toContain(
      "frame-bar--intent",
    );
  });

  // The style probe forces a state on the part it reads, never on its level or its button: these
  // hold the turn the screenshots alone would show. Each state is set on a tree of its own before
  // anything in it is read, as happy-dom keeps a match after an ancestor changes.
  /** A default path's first separator button, its ›, its level and the next level's ›, after `state`. */
  async function turnTree(
    state: (parts: {
      button: HTMLElement;
      item: Element;
      list: Element;
    }) => void | Promise<void>,
  ) {
    const view = render(<Path size="default" />);
    await settle();
    const button = within(
      view.container,
      "breadcrumb-menu-trigger",
    ) as HTMLElement;
    const item = button.closest("[data-slot=breadcrumb-item]") as Element;
    const next = item.nextElementSibling as Element;
    const list = within(view.container, "breadcrumb-list");
    await state({ button, item, list });
    return {
      button,
      icon: within(button, "breadcrumb-menu-icon"),
      other: within(next, "breadcrumb-menu-icon"),
      link: within(item, "breadcrumb-link"),
      unmount: view.unmount,
    };
  }

  it("turns its › while its level is under the pointer, on the keyboard's focus and while its menu is open, and never on touch", async () => {
    const turned = drawn("breadcrumb-menu-icon", "rotate-90", "rotate");
    const rest = await turnTree(() => {});
    expect(readPart(rest.icon, "breadcrumb-menu-icon")).toEqual({});
    expect(partCascaded(rest.icon, "rotate")).toBeUndefined();
    rest.unmount();

    // Its level under the pointer: the link, not the button.
    const hovered = await turnTree(({ item }) => {
      item.setAttribute("data-hover", "");
    });
    const won = partDeclaration(hovered.icon, "rotate");
    expect(won?.value).toBe(turned);
    expect(won?.selector).toContain("orz-breadcrumb-item");
    expect(won?.layer).toBe("orz.default");
    expect(partCascaded(hovered.icon, "rotate", TOUCH)).toBeUndefined();
    // Another level's › stays.
    expect(partCascaded(hovered.other, "rotate")).toBeUndefined();
    hovered.unmount();

    const focused = await turnTree(({ button }) => {
      button.setAttribute("data-focus-visible", "");
    });
    expect(partCascaded(focused.icon, "rotate")).toBe(turned);
    expect(partCascaded(focused.icon, "rotate", TOUCH)).toBe(turned);
    focused.unmount();

    const open = await turnTree(async ({ button }) => {
      fireEvent.keyDown(button, { key: "Enter" });
      await settle();
    });
    expect(open.button.getAttribute("aria-expanded")).toBe("true");
    expect(partCascaded(open.icon, "rotate")).toBe(turned);
    expect(partCascaded(open.icon, "rotate", TOUCH)).toBe(turned);
    expect(partCascaded(open.other, "rotate")).toBeUndefined();
    open.unmount();

    const closed = await turnTree(async ({ button }) => {
      fireEvent.keyDown(button, { key: "Enter" });
      await settle();
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: "Escape",
      });
      await settle();
    });
    expect(closed.button.getAttribute("aria-expanded")).toBe("false");
    expect(partCascaded(closed.icon, "rotate")).toBeUndefined();
    closed.unmount();
  });

  it("eases the turn in 100ms, its own rule, which a relayout's freeze stops", async () => {
    const free = await turnTree(() => {});
    for (const [property, from] of [
      ["transition-property", "transition-transform"],
      ["transition-duration", "duration-100"],
    ] as const) {
      const won = partDeclaration(free.icon, property);
      expect(won?.value, property).toBe(
        drawn("breadcrumb-menu-icon", from, property),
      );
      expect(won?.layer, property).toBe("orz.default");
    }
    free.unmount();
    // In the frame a new layout is drawn in, nothing in the list moves: the ›, and the link.
    const frozen = await turnTree(({ list }) => {
      list.setAttribute("data-relayout", "");
    });
    const won = partDeclaration(frozen.icon, "transition-property");
    expect(won?.value).toBe("none");
    expect(won?.layer).toBe("orz.context");
    expect(buttonCascaded(frozen.link, "transition-property")).toBe("none");
    frozen.unmount();
  });
});

describe("Breadcrumb's menus", () => {
  it("draws a level's menu as wide as its rows, no narrower than 11rem, and its folder's submenu no narrower, the folder placing its mark", async () => {
    render(<Path size="default" />);
    await settle();
    fireEvent.keyDown(trigger("Pages in guides default"), { key: "Enter" });
    await settle();
    const content = document.querySelector(
      "[data-slot=breadcrumb-menu-content]",
    ) as Element;
    expect(readPart(content, "dropdown-menu-content")).not.toBeNull();
    for (const [property, from] of [
      ["width", "w-auto"],
      ["min-width", "min-w-44"],
    ] as const) {
      const won = partDeclaration(content, property);
      expect(won?.value, property).toBe(
        drawn("breadcrumb-menu-content", from, property),
      );
      expect(won?.layer, property).toBe("orz.context");
    }
    const folder = document.activeElement as HTMLElement;
    expect(folder.getAttribute("data-slot")).toBe("dropdown-menu-sub-trigger");
    const place = partDeclaration(folder, "position");
    expect(place?.value).toBe("relative");
    expect(place?.layer).toBe("orz.base");
    expect(place?.selector).toContain("orz-dropdown-menu-mark-room");
    fireEvent.keyDown(folder, { key: "ArrowRight" });
    await settle();
    const sub = document.querySelector(
      "[data-slot=dropdown-menu-sub-content]",
    ) as Element;
    expect(readPart(sub, "breadcrumb-menu-sub-content")).toEqual({});
    const least = partDeclaration(sub, "min-width");
    expect(least?.value).toBe(
      drawn("breadcrumb-menu-sub-content", "min-w-44", "min-width"),
    );
    expect(least?.layer).toBe("orz.context");
    expect(partCascaded(sub, "width")).toBeUndefined();
  });

  it("draws the … menu as wide as its rows, no narrower than 11rem", async () => {
    render(<Path size="default" />);
    await settle();
    await layout.resize(160);
    const more = document.querySelector(
      "[data-slot=breadcrumb-overflow-trigger]",
    ) as HTMLElement;
    expect(more.closest("[inert]")).toBeNull();
    fireEvent.keyDown(more, { key: "Enter" });
    await settle();
    const content = document.querySelector(
      "[data-slot=breadcrumb-overflow-content]",
    ) as Element;
    expect(readPart(content, "breadcrumb-overflow-content")).toEqual({});
    for (const [property, from] of [
      ["width", "w-auto"],
      ["min-width", "min-w-44"],
    ] as const) {
      const won = partDeclaration(content, property);
      expect(won?.value, property).toBe(
        drawn("breadcrumb-overflow-content", from, property),
      );
      expect(won?.layer, property).toBe("orz.context");
    }
  });
});
