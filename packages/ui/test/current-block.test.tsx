import { inksOf } from "@orz/themes";
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { surfacesOf } from "../../themes/src/surfaces.ts";
import { resolvedPalettes as PALETTES } from "../../themes/test/palettes.ts";
import { Button } from "../src/components/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "../src/components/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../src/components/dropdown-menu.tsx";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "../src/components/hover-card.tsx";
import {
  NavList,
  NavListGroup,
  NavListGroupContent,
  NavListGroupRow,
  NavListGroupToggle,
  NavListHeading,
  NavListItem,
  NavListLink,
} from "../src/components/nav-list.tsx";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../src/components/popover.tsx";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "../src/components/segmented-control.tsx";
import { Sheet, SheetContent, SheetTitle } from "../src/components/sheet.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import { MD_UP, POINTER_FINE } from "../src/hooks/use-media-query.ts";
import { partClass } from "../src/names/index.ts";
import { partCascaded, partDeclarations } from "./part-css.ts";
import { contrast, type Lab, mix, oklab, THEME } from "./theme-colour.ts";

// The block that marks the current one of several places, wherever it stands: never darker than its
// ground, as sunk is what holds things and what is held down. On dark what floats is lighter than a
// card, whose colour the block is anywhere else (UI-612).

/** WCAG AA for normal-size text, and WCAG 1.4.11 for an icon. */
const AA = 4.5;
const ICON = 3;

const INTENTS = ["success", "warning", "danger"] as const;

/** As a ThemeEditor's radio says it, which no linter lets a bare element of the test do. */
const CHOSEN = { "aria-checked": "true" } as const;

/** Every part that is a block while it is the current one, each found by its `data-testid`. */
const PLACES = (
  <>
    <NavList>
      <NavListItem>
        <NavListLink href="#inbox" current data-testid="a link in a list">
          Inbox
        </NavListLink>
      </NavListItem>
      <NavListItem>
        <NavListGroup defaultOpen={false}>
          <NavListGroupRow data-testid="a group closed over it">
            <NavListLink href="#project">Project</NavListLink>
            <NavListGroupToggle />
          </NavListGroupRow>
          <NavListGroupContent>
            <NavList>
              <NavListItem>
                <NavListLink href="#issues" depth={1} current>
                  Issues
                </NavListLink>
              </NavListItem>
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
      <NavListItem>
        <NavListGroup defaultOpen={false}>
          <NavListHeading asChild>
            <h2>
              <NavListGroupToggle data-testid="a heading closed over it">
                Labels
              </NavListGroupToggle>
            </h2>
          </NavListHeading>
          <NavListGroupContent>
            <NavList>
              <NavListItem>
                <NavListLink href="#work" current>
                  Work
                </NavListLink>
              </NavListItem>
            </NavList>
          </NavListGroupContent>
        </NavListGroup>
      </NavListItem>
    </NavList>
    <NavList variant="rail">
      <NavListItem>
        <NavListLink href="#usage" current data-testid="a link in a rail">
          Usage
        </NavListLink>
      </NavListItem>
    </NavList>
    <TabNav aria-label="Project">
      <TabNavLink href="#code" current data-testid="a section's link">
        Code
      </TabNavLink>
    </TabNav>
    <Tabs defaultValue="bulk">
      <TabsList>
        <TabsTrigger value="bulk" data-testid="a tab">
          Bulk
        </TabsTrigger>
      </TabsList>
    </Tabs>
    <SegmentedControl aria-label="Layout" value="list">
      <SegmentedControlItem value="list" data-testid="a segment">
        List
      </SegmentedControlItem>
    </SegmentedControl>
    {INTENTS.map((intent) => (
      <SegmentedControl key={intent} aria-label={intent} value={intent}>
        <SegmentedControlItem
          value={intent}
          intent={intent}
          data-testid={`a segment, ${intent}`}
        >
          <svg aria-hidden="true" />
          {intent}
        </SegmentedControlItem>
      </SegmentedControl>
    ))}
    <Button variant="ghost" asChild>
      <a href="#design" aria-current="page" data-testid="a button">
        Design
      </a>
    </Button>
    <div
      className={partClass("tree-row")}
      data-current=""
      data-testid="a tree's row"
    />
    <span
      {...CHOSEN}
      className={partClass("theme-editor-mode-option")}
      data-testid="a mode of a theme"
    />
  </>
);

const DIALOG = (
  <Dialog open>
    <DialogContent data-testid="float">
      <DialogTitle>Places</DialogTitle>
      {PLACES}
    </DialogContent>
  </Dialog>
);

/** What else floats, each empty: it hands down what a dialog does. */
const FLOATS: [name: string, ui: ReactNode][] = [
  [
    "a sheet",
    <Sheet key="" open>
      <SheetContent data-testid="float">
        <SheetTitle>Places</SheetTitle>
      </SheetContent>
    </Sheet>,
  ],
  [
    "a popover",
    <Popover key="" open>
      <PopoverTrigger>Places</PopoverTrigger>
      <PopoverContent data-testid="float" />
    </Popover>,
  ],
  [
    "a menu",
    <DropdownMenu key="" open>
      <DropdownMenuTrigger>Places</DropdownMenuTrigger>
      <DropdownMenuContent data-testid="float" />
    </DropdownMenu>,
  ],
  [
    "a hover card",
    <HoverCard key="" open>
      <HoverCardTrigger>Places</HoverCardTrigger>
      <HoverCardContent data-testid="float" />
    </HoverCard>,
  ],
  [
    "a selection's bar",
    <div
      key=""
      className={partClass("selection-action")}
      data-testid="float"
    />,
  ],
];

const device = { fine: true, wide: true };

beforeEach(() => {
  handed = { dark: new WeakMap(), light: new WeakMap() };
  Object.assign(device, { fine: true, wide: true });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches:
      query === POINTER_FINE
        ? device.fine
        : query === MD_UP
          ? device.wide
          : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const places = () => [
  ...document.querySelectorAll<HTMLElement>(
    "[data-testid]:not([data-testid=float])",
  ),
];

/** What a surface hands down, which a value is worked out in where the part stands. */
const NAMES = [
  "--orz-color-current",
  "--orz-color-raised",
  "--orz-raised-ink",
  "--orz-primary",
];
const HANDED = new RegExp(
  `var\\((${NAMES.join("|")})(?:, ((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*))?\\)`,
);

/** What an element sets of them, read once in each scheme for as long as it is on the page. */
let handed: Record<"dark" | "light", WeakMap<Element, Map<string, string>>>;
function handedBy(el: Element, dark: boolean): Map<string, string> {
  const known = handed[dark ? "dark" : "light"];
  let set = known.get(el);
  if (!set) {
    set = /(^|\s)orz-/.test(el.className)
      ? new Map(
          [...partDeclarations(el, NAMES, { dark })].map(([name, won]) => [
            name,
            won.value,
          ]),
        )
      : new Map();
    known.set(el, set);
  }
  return set;
}

/** `property` of `el` in the theme's tokens, what a surface round it hands down read from it. */
function drawnIn(el: Element, property: string, dark: boolean): string {
  const read = (at: Element, value: string): string => {
    const found = HANDED.exec(value);
    if (!found) return value;
    const [whole, name = "", fallback] = found;
    for (let up: Element | null = at; up; up = up.parentElement) {
      const set = handedBy(up, dark).get(name);
      if (set !== undefined)
        return read(at, value.replace(whole, read(up, set)));
    }
    if (fallback === undefined) throw new Error(`nothing sets ${name}`);
    return read(at, value.replace(whole, fallback));
  };
  const value = partCascaded(el, property, { dark });
  if (value === undefined) throw new Error(`no ${property}`);
  return read(el, value)
    .replace(/\s+/g, " ")
    .replace(/,(?=\S)/g, ", ");
}

/** Each palette's inks, worked out once: that is most of what reading a colour costs. */
const INKS = new Map(
  PALETTES.map((palette): [typeof palette, Record<string, string>] => [
    palette,
    inksOf(palette.tokens, palette.scheme),
  ]),
);

/** A colour in the tokens, `a` or `color-mix(in oklab, a, b 6%)`, in a palette. */
function colour(value: string, palette: (typeof PALETTES)[number]): Lab {
  const { tokens } = palette;
  const inks = INKS.get(palette) ?? {};
  const token = (name: string) =>
    oklab(inks[name] ?? tokens[name as keyof typeof tokens]);
  const [, one] = /^var\(--orz-([\w-]+)\)$/.exec(value) ?? [];
  if (one) return token(one);
  const [, from, to, share] =
    /^color-mix\( ?in oklab, var\(--orz-([\w-]+)\), var\(--orz-([\w-]+)\) (\d+)% ?\)$/.exec(
      value,
    ) ?? [];
  if (!from || !to) throw new Error(`unread: ${value}`);
  return mix(token(to), token(from), Number(share) / 100);
}

const DARK = PALETTES.filter(({ scheme }) => scheme === "dark");

describe("in a dialog on dark", () => {
  it("the current block is lighter than what it stands on, in every palette", () => {
    render(DIALOG);
    const sunk = places().flatMap((el) => {
      const fill = drawnIn(el, "background-color", true);
      return DARK.filter((palette) => {
        const { float, groove } = surfacesOf(palette.tokens, "dark");
        const [lightness] = colour(fill, palette);
        return !(lightness > float[0] + 0.02 && lightness > groove[0] + 0.02);
      }).map(({ name }) => `${el.dataset.testid}, ${name}`);
    });
    expect(places().length).toBeGreaterThanOrEqual(12);
    expect(sunk).toEqual([]);
  });

  it("its words hold AA, and its icon 3:1", () => {
    render(DIALOG);
    const rows = places().flatMap((el) => {
      const fill = drawnIn(el, "background-color", true);
      const words = drawnIn(el, "color", true);
      const icon = el.querySelector("svg:not([class])");
      const drawn: [string, string, number][] = [
        ["words", words, AA],
        // A count at its end, or an icon with no colour of its own.
        ["quiet words", "var(--orz-muted-foreground-raised)", AA],
      ];
      if (icon) drawn.push(["icon", drawnIn(icon, "color", true), ICON]);
      return DARK.flatMap((palette) =>
        drawn.map(([what, ink, floor]) => ({
          name: `${el.dataset.testid}, ${what}, ${palette.name}`,
          ratio: contrast(colour(ink, palette), colour(fill, palette)),
          floor,
        })),
      );
    });
    expect(
      rows
        .filter(({ ratio, floor }) => ratio < floor)
        .map(({ name, ratio }) => `${name} ${ratio.toFixed(2)}`),
    ).toEqual([]);
  });
});

describe("what else floats", () => {
  it.each(FLOATS)("%s hands down what a dialog does", (_name, ui) => {
    const read = () => {
      const float = document.querySelector("[data-testid=float]");
      if (!float) throw new Error("no float");
      const given = [true, false].map((dark) =>
        Object.fromEntries(handedBy(float, dark)),
      );
      cleanup();
      return given;
    };
    render(DIALOG);
    const dialog = read();
    // On dark alone: a card on light is as light as a float.
    expect(dialog).toMatchObject([
      { "--orz-color-current": "var(--orz-color-raised)" },
      {},
    ]);
    expect(dialog[1]).toEqual({});
    render(ui);
    expect(read()).toEqual(dialog);
  });
});

describe("where nothing floats, and on light", () => {
  const CARD =
    /^(?:var\(--orz-card\)|color-mix\(in oklab, var\(--orz-card\), .+ 9%\))$/;

  it.each([
    ["on the page", PLACES, false],
    ["on a dark page", PLACES, true],
    ["in a dialog", DIALOG, false],
  ])("%s the block is the card's colour", (_where, ui, dark) => {
    render(ui);
    expect(
      places()
        .filter((el) => !CARD.test(drawnIn(el, "background-color", dark)))
        .map((el) => el.dataset.testid),
    ).toEqual([]);
  });

  // A theme drawn in a root of its own inside a dialog, light on a dark page, is no float.
  it("a root of its own takes none from the float it is in", () => {
    const block = THEME.split(/\n {2}\}\n/).find(
      (each) =>
        each.includes("[data-orz-theme-root]:where([data-theme]) {") &&
        each.includes("--orz-color-current-ring:"),
    );
    expect(block).toContain("--orz-color-current: initial;");
  });
});
