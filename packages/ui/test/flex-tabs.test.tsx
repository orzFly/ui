import { act, render, screen } from "@testing-library/react";
import type { CSSProperties } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { Tabs, TabsList, TabsTrigger } from "../src/components/tabs.tsx";
import { sel } from "../src/names/index.ts";
import { FakeResizeObserver } from "./fake-resize-observer.ts";

// A tab a class lets grow or shrink is drawn at a share of its strip's room, not at its own
// width. A strip sized from that share kept the least room it ever had: narrowed once, it
// stayed narrow (UI-545).

const LETTER = 10;
/** A tab's own padding, which it never gives up; the ⋯ is as wide. */
const PADDING = 20;
const VIEWS = ["List", "Board", "Insights", "Settings"];
const OWN = VIEWS.map((name) => PADDING + name.length * LETTER);
const FULL = OWN.reduce((sum, width) => sum + width, 0);

const PARTS = `${sel("orz-tabs-trigger")}, ${sel("orz-tab-nav-link")}`;
const LISTS = `${sel("orz-tabs-list")}, ${sel("orz-tab-nav")}`;
const BOXES = `${sel("orz-tabs-strip")}, ${sel("orz-tab-nav")}`;
const MORE = `${sel("orz-tabs-overflow-trigger")}, ${sel("orz-tab-nav-overflow-trigger")}`;

let room = 0;
/** Lays the tabs out as the row their classes make: one line, no wider than the box has room for. */
function width(el: Element): number {
  if (el.matches(MORE)) return PADDING;
  // Its words, drawn past a tab narrower than they are.
  if (!el.matches(PARTS))
    return el.matches(BOXES) ? room : (el.textContent?.length ?? 0) * LETTER;
  const own = PADDING + (el.textContent?.length ?? 0) * LETTER;
  const row = el.closest<HTMLElement>(LISTS);
  const style = (part: Element) => (part as HTMLElement).style;
  if (!row || style(el).position === "absolute") return own;
  const line = [...row.querySelectorAll(PARTS)].filter(
    (part) => style(part).position !== "absolute",
  );
  const widths = line.map(
    (part) => PADDING + (part.textContent?.length ?? 0) * LETTER,
  );
  const sum = widths.reduce((all, each) => all + each, 0);
  const given =
    row.style.width === "max-content"
      ? sum
      : row.style.width === "0" || row.style.width === "0px"
        ? 0
        : Math.min(room, Number.parseFloat(fullOf(row)) || room);
  const spare = given - sum;
  const { flexGrow, flexShrink, minWidth } = style(el);
  if (spare >= 0) return Number(flexGrow) > 0 ? own + spare / line.length : own;
  if (!(Number(flexShrink) > 0)) return own;
  return Math.max(
    Number.parseFloat(minWidth) === 0 ? PADDING : own,
    own + (spare * own) / sum,
  );
}

/** The width the store wrote on the strip, or the row, with every tab laid out. */
const fullOf = (row: Element) => {
  const box = row.closest<HTMLElement>(BOXES) as HTMLElement;
  return (
    box.style.getPropertyValue("--orz-tabs-full") ||
    box.style.getPropertyValue("--orz-tab-nav-full")
  );
};

const client = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  "clientWidth",
);
beforeEach(() => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return DOMRect.fromRect({ width: width(this), height: 28 });
    },
  );
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get(this: Element) {
      return Math.round(width(this));
    },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  FakeResizeObserver.instances = [];
  if (client)
    Object.defineProperty(HTMLElement.prototype, "clientWidth", client);
});

async function resize(next: number) {
  room = next;
  // Until the strip has settled: a layout solved is drawn, and measured again.
  for (let i = 0; i < 3; i++)
    await act(async () => {
      for (const observer of FakeResizeObserver.instances) observer.fire();
    });
}

/** The strip as drawn: its written width, each tab's width, or none for one in the ⋯. */
function drawn() {
  const row = document.querySelector(LISTS) as Element;
  return {
    full: fullOf(row),
    tabs: [...row.querySelectorAll<HTMLElement>(PARTS)].map((el) =>
      el.hasAttribute("data-overflowed") ? null : Math.round(width(el)),
    ),
  };
}

const FORMS: Record<string, CSSProperties> = {
  "tabs of their own width": { flexGrow: 0, flexShrink: 0 },
  "tabs that share the strip, free to shrink": {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  "tabs that share the strip, no narrower than their words": {
    flexGrow: 1,
    flexShrink: 1,
  },
  "tabs that only shrink": { flexGrow: 0, flexShrink: 1, minWidth: 0 },
};

const ROWS = {
  TabsList: (style: CSSProperties) => (
    <Tabs defaultValue="Board">
      <TabsList aria-label="Views">
        {VIEWS.map((name) => (
          <TabsTrigger key={name} value={name} style={style}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  ),
  TabNav: (style: CSSProperties) => (
    <TabNav aria-label="Views">
      {VIEWS.map((name) => (
        <TabNavLink
          key={name}
          href={`#${name}`}
          current={name === "Board"}
          style={style}
        >
          {name}
        </TabNavLink>
      ))}
    </TabNav>
  ),
};

describe.each(Object.keys(ROWS) as (keyof typeof ROWS)[])(
  "%s squeezed and given its room back",
  (row) => {
    it.each(Object.keys(FORMS))("is as it was, with %s", async (form) => {
      room = 600;
      render(ROWS[row](FORMS[form] as CSSProperties));
      await resize(600);
      const rest = drawn();
      expect(rest.full).toBe(`${FULL}px`);
      expect(rest.tabs).not.toContain(null);
      for (const squeezed of [1, 90, 130, 200, 0]) {
        await resize(squeezed);
        await resize(600);
        expect(drawn(), `after ${squeezed}px`).toEqual(rest);
      }
    });

    it.each(Object.keys(FORMS))(
      "draws the same at a width whether it came down or up to it, with %s",
      async (form) => {
        room = 600;
        render(ROWS[row](FORMS[form] as CSSProperties));
        const widths = [600, 260, 200, 150, 130, 90, 60];
        const down = [];
        for (const each of widths) {
          await resize(each);
          down.push(drawn());
        }
        for (const each of [...widths].reverse()) {
          await resize(each);
          expect(drawn(), `at ${each}px`).toEqual(down[widths.indexOf(each)]);
        }
      },
    );
  },
);

it("folds tabs free to shrink only once not even their least widths fit", async () => {
  room = 600;
  render(
    ROWS.TabsList(
      FORMS["tabs that share the strip, free to shrink"] as CSSProperties,
    ),
  );
  await resize(VIEWS.length * PADDING);
  expect(drawn().tabs).not.toContain(null);
  await resize(VIEWS.length * PADDING - 1);
  expect(drawn().tabs).toContain(null);
  // The current one is the last to go.
  expect(drawn().tabs[VIEWS.indexOf("Board")]).not.toBeNull();
});

it("leaves the row's and the tabs' own styles as they were once measured", async () => {
  room = 600;
  render(
    ROWS.TabsList({
      ...(FORMS["tabs that share the strip, free to shrink"] as CSSProperties),
      position: "relative",
    }),
  );
  const row = screen.getByRole("tablist");
  const written = () =>
    ["width", "min-width", "max-width", "flex-grow", "flex-basis"].map((name) =>
      row.style.getPropertyValue(name),
    );
  await resize(200);
  expect(written()).toEqual(["", "", "", "", ""]);
  for (const el of document.querySelectorAll<HTMLElement>(PARTS)) {
    expect(el.style.position).toBe("relative");
    expect(el.style.getPropertyPriority("position")).toBe("");
  }
});
