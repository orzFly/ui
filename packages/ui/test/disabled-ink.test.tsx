import { inksOf } from "@orz/themes";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { Button } from "../src/components/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import { Toggle } from "../src/components/toggle.tsx";
import {
  Toolbar,
  ToolbarButton,
  ToolbarGroup,
  ToolbarMenu,
} from "../src/components/toolbar.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { sel } from "../src/names/index.ts";
import { partCascaded } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";
import { contrast, type Lab, mix, oklab, over } from "./theme-colour.ts";

// A control that is off beside the same one that is not, in a bar of quiet ink (a dialog's title
// bar, a frame's lid), where a bare command rests in the ink a disabled one is made from. On dark the
// two were one colour (UI-615).

/**
 * How far apart the two inks stand, by WCAG 2's ratio of one to the other. The library's own: it is
 * what the fade on light comes to in the palette where it is least.
 */
const APART = 1.7;

const LAYERS = ["shell", "paper", "groove", "block", "float"] as const;

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000);
  // A menu, not a phone's sheet.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === POINTER_FINE || query === MD_UP,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  layout.restore();
});

/** The colour the cascade gives `el`, its own or what it inherits, up to its control; none past it. */
function colourOf(el: Element, control: Element, dark: boolean): string | null {
  for (let at: Element | null = el; at; at = at.parentElement) {
    const own = partCascaded(at, "color", { dark });
    if (own !== undefined && own !== "inherit")
      return own.replace(/\s+/g, " ").replace(/,(?=\S)/g, ", ");
    if (at === control) break;
  }
  return null;
}

function opacityOf(el: Element, control: Element, dark: boolean): number {
  let opacity = 1;
  for (let at: Element | null = el; at; at = at.parentElement) {
    const own = partCascaded(at, "opacity", { dark });
    if (own !== undefined)
      opacity *= own.endsWith("%") ? Number.parseFloat(own) / 100 : Number(own);
    if (at === control) break;
  }
  return opacity;
}

/** What `el`'s ink comes to on `ground`, its control standing in quiet ink. */
function drawnOn(
  ink: { colour: string | null; opacity: number },
  tokens: Record<string, string>,
  quiet: Lab,
  ground: Lab,
): Lab {
  const read = (name: string) =>
    /^(?:currentcolor|var\(--orz-muted-foreground\))$/i.test(name)
      ? quiet
      : oklab(tokens[/^var\(--orz-([\w-]+)\)$/.exec(name)?.[1] ?? name] ?? "");
  let colour: Lab;
  let alpha = ink.opacity;
  const value = ink.colour;
  const thin = /^color-mix\(in oklab, (.+) ([\d.]+)%, transparent\)$/.exec(
    value ?? "",
  );
  const mixed = /^color-mix\( ?in oklab, (.+), (.+) ([\d.]+)% ?\)$/.exec(
    value ?? "",
  );
  if (thin) {
    colour = read(thin[1] ?? "");
    alpha *= Number(thin[2]) / 100;
  } else if (mixed)
    colour = mix(
      read(mixed[2] ?? ""),
      read(mixed[1] ?? ""),
      Number(mixed[3]) / 100,
    );
  else colour = value === null ? quiet : read(value);
  return over(colour, alpha, ground);
}

/** Each palette with its inks and its layers, worked out once for every case. */
const DRAWN = PALETTES.map(({ name, tokens, scheme }) => ({
  name,
  scheme,
  tokens: { ...tokens, ...inksOf(tokens, scheme) },
  surfaces: surfacesOf(tokens, scheme),
}));

type Case = [what: string, ui: (disabled: boolean) => ReactNode, at: string];

const inBar = (children: ReactNode) => (
  <Toolbar aria-label="View">{children}</Toolbar>
);
const ICON = <svg aria-hidden="true" />;

// A link-looking button rests in the primary's ink rather than the bar's, and off it turns grey.
const CASES: Case[] = [
  ...(
    [
      ["ghost", "a ghost button"],
      ["outline", "an outline button"],
    ] as const
  ).map(
    ([variant, name]): Case => [
      name,
      (disabled) => (
        <Button variant={variant} disabled={disabled} aria-label="Zoom out">
          {ICON}
        </Button>
      ),
      "svg",
    ],
  ),
  [
    "a toolbar's command",
    (disabled) =>
      inBar(
        <ToolbarButton aria-label="Zoom out" disabled={disabled}>
          {ICON}
        </ToolbarButton>,
      ),
    "svg",
  ],
  [
    "a toolbar's command that is on",
    (disabled) =>
      inBar(
        <ToolbarGroup selection="single" value="wrap" label="Lines">
          <ToolbarButton value="wrap" aria-label="Wrap" disabled={disabled}>
            {ICON}
          </ToolbarButton>
        </ToolbarGroup>,
      ),
    "[data-state=on] svg",
  ],
  [
    "a toolbar's menu, its value",
    (disabled) =>
      inBar(
        <ToolbarMenu label="Sort" value="Newest" disabled={disabled}>
          <DropdownMenuItem>Newest</DropdownMenuItem>
        </ToolbarMenu>,
      ),
    sel("orz-toolbar-label"),
  ],
  [
    "a toolbar's menu, its ▾",
    (disabled) =>
      inBar(
        <ToolbarMenu label="Sort" value="Newest" disabled={disabled}>
          <DropdownMenuItem>Newest</DropdownMenuItem>
        </ToolbarMenu>,
      ),
    sel("orz-toolbar-menu-chevron"),
  ],
  [
    "a toggle",
    (disabled) => (
      <Toggle disabled={disabled} aria-label="Bold">
        {ICON}
      </Toggle>
    ),
    "svg",
  ],
  [
    "a menu's item",
    (disabled) => (
      <DropdownMenu open>
        <DropdownMenuTrigger>View</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem disabled={disabled}>
            <span className="words">Zoom out</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
    ".words",
  ],
];

/** The ink of what `at` finds in the control, on light and on dark. */
function inksIn(ui: ReactNode, at: string) {
  render(ui);
  const el = document.querySelector(at);
  const control = el?.closest(`button, ${sel("orz-dropdown-menu-item")}`);
  if (!el || !control) throw new Error(`no ${at}`);
  const read = (dark: boolean) => ({
    colour: colourOf(el, control, dark),
    opacity: opacityOf(el, control, dark),
  });
  const inks = { light: read(false), dark: read(true) };
  cleanup();
  return inks;
}

describe("a control that is off", () => {
  it.each(CASES)(
    "%s fades beside one that is on, on every layer of every palette",
    (_what, ui, at) => {
      const on = inksIn(ui(false), at);
      const off = inksIn(ui(true), at);
      const close = DRAWN.flatMap(({ name, tokens, scheme, surfaces }) => {
        return LAYERS.flatMap((layer) => {
          const quiet = oklab(
            layer === "float"
              ? tokens["muted-foreground-raised"]
              : tokens["muted-foreground"],
          );
          const [is, isNot] = [on, off].map((ink) =>
            drawnOn(ink[scheme], tokens, quiet, surfaces[layer]),
          ) as [Lab, Lab];
          const ratio = contrast(is, isNot);
          return ratio >= APART ? [] : [`${name} ${layer} ${ratio.toFixed(2)}`];
        });
      });
      expect(close).toEqual([]);
    },
  );

  // With a face, flat and without its lift, it is told by that, and its words stay whole on the patch.
  it.each(["default", "destructive", "secondary"] as const)(
    "a %s button keeps its words whole on its flat face on dark",
    (variant) => {
      render(
        <Button variant={variant} disabled>
          Save
        </Button>,
      );
      const button = screen.getByRole("button");
      expect(partCascaded(button, "color", { dark: true })).toBe(
        "var(--orz-muted-foreground)",
      );
      expect(partCascaded(button, "background-color", { dark: true })).toBe(
        "var(--orz-color-tone-1)",
      );
    },
  );
});
