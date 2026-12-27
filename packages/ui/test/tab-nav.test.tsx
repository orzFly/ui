import { act, fireEvent, render, screen } from "@testing-library/react";
import type * as React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Badge } from "../src/components/badge.tsx";
import { TabNav, TabNavLink } from "../src/components/tab-nav.tsx";
import { readPart } from "../src/names/index.ts";
import { drawn, partCascaded, partDeclaration } from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000, "tab-nav");
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});

const SECTIONS = ["List", "Board", "Insights", "Settings"];

/** List 28, Board 35, Insights 56, Settings 56: 175 in all; the ⋯ 16. */
function Sections({
  current = "Board",
  onClick,
  ...props
}: React.ComponentProps<typeof TabNav> & {
  current?: string;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <TabNav aria-label="Sections" {...props}>
      {SECTIONS.map((name) => (
        <TabNavLink
          key={name}
          id={`${name.toLowerCase()}-tab`}
          href={`/${name.toLowerCase()}`}
          current={name === current}
          className="caller-class"
          onClick={onClick}
        >
          {name}
        </TabNavLink>
      ))}
    </TabNav>
  );
}

// A folded link is aria-hidden, which leaves it no accessible name to find it by.
const link = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-slot=tab-nav-link]")].find(
    (el) => el.textContent === name,
  ) as HTMLElement;
const folded = (name: string) => link(name).hasAttribute("data-overflowed");
const cutShort = (name: string) =>
  link(name)
    .querySelector("[data-slot=tab-nav-link-text]")
    ?.hasAttribute("data-cut") ?? false;
const more = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=tab-nav-overflow-trigger]",
  ) as HTMLElement;
const nav = () => screen.getByRole("navigation");

async function openMenu() {
  fireEvent.keyDown(more(), { key: "Enter" });
  await settle();
  return [
    ...document.querySelectorAll<HTMLElement>("[role=menu] [role=menuitem]"),
  ];
}

describe("TabNav", () => {
  it("marks the current link as a block, the others bare, with no rule under the row", async () => {
    render(<Sections />);
    await settle();
    const current = link("Board");
    for (const [property, cls] of [
      ["background-color", "bg-[var(--orz-color-current,var(--orz-card))]"],
      ["font-weight", "font-semibold"],
      ["--tw-shadow", "shadow-raised"],
    ] as const)
      expect(partCascaded(current, property), property).toBe(
        drawn("tab-nav-link", cls, property),
      );
    const other = link("List");
    for (const property of ["background-color", "box-shadow"])
      expect(partCascaded(other, property), property).toBeUndefined();
    expect(partCascaded(nav(), "border-bottom-width")).toBeUndefined();
  });

  // What opens the menu is what it is placed on: it dips where it stands.
  it("sinks a link that is held, and only dips the ⋯", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(120);
    const held = { active: true } as const;
    expect(partCascaded(link("List"), "--tw-translate-y", held)).toBe(
      "var(--orz-translate-press)",
    );
    expect(partCascaded(more(), "--tw-translate-y", held)).toBe("0px");
    for (const el of [link("List"), more()])
      expect(partCascaded(el, "--tw-shadow", held)).toBe(
        drawn("tab-nav-link", "shadow-pressed", "--tw-shadow"),
      );
  });

  it("draws a link's words quiet, in the foreground while current or under the pointer, and the ⋯'s while its menu is open", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(120);
    const plain = link("List");
    expect(partCascaded(plain, "color")).toBe("var(--orz-muted-foreground)");
    expect(partCascaded(plain, "color", { hover: true })).toBe(
      "var(--orz-foreground)",
    );
    expect(partCascaded(link("Board"), "color")).toBe("var(--orz-foreground)");
    expect(partCascaded(plain, "outline-color", { focusVisible: true })).toBe(
      drawn("tab-nav-link", "focus-visible:focus-ring", "outline-color", {
        focusVisible: true,
      }),
    );
    await openMenu();
    expect(more().getAttribute("aria-expanded")).toBe("true");
    expect(more().hasAttribute("data-current")).toBe(false);
    expect(partCascaded(more(), "color")).toBe("var(--orz-foreground)");
  });

  it("sizes an icon in a link to 14px, and leaves one its own class sizes, or a badge in it does", async () => {
    render(
      <TabNav aria-label="Sections">
        <TabNavLink href="/releases" current>
          <svg data-testid="plain" />
          <svg data-testid="sized" className="size-5" />
          Releases
          <Badge variant="secondary">
            <svg data-testid="badged" />3
          </Badge>
        </TabNavLink>
      </TabNav>,
    );
    await settle();
    const plain = screen.getByTestId("plain");
    for (const side of ["width", "height"])
      expect(partCascaded(plain, side), side).toBe(
        drawn("tab-nav-link", "[&_svg:not([class*='size-'])]:size-3.5", side, {
          inside: "svg",
        }),
      );
    for (const [classes, property] of [
      ["[&_svg]:pointer-events-none", "pointer-events"],
      ["[&_svg]:shrink-0", "flex-shrink"],
    ])
      expect(partCascaded(plain, property), classes).toBe(
        drawn("tab-nav-link", classes, property, { inside: "svg" }),
      );
    const sized = screen.getByTestId("sized");
    expect(partDeclaration(sized, "width")?.layer).toBe("utilities");
    // The badge's own icon size weighs more than the link's, which is about any svg in it.
    expect(
      partCascaded(screen.getByTestId("badged"), "width", { utilities: false }),
    ).toBe(drawn("badge", "[&>svg]:size-3", "width", { inside: "svg" }));
  });

  it("folds the links that do not fit into the ⋯, from the end, and brings them back", async () => {
    render(<Sections />);
    await settle();
    expect(more()).toHaveProperty("inert", true);
    // Settings out leaves 119 and 16; Insights too, 63 and 16.
    await layout.resize(120);
    expect(SECTIONS.map(folded)).toEqual([false, false, true, true]);
    expect(link("Settings")).toHaveProperty("inert", true);
    expect(link("Settings").getAttribute("aria-hidden")).toBe("true");
    expect(screen.queryByRole("link", { name: "Settings" })).toBeNull();
    expect(more()).toHaveProperty("inert", false);
    expect(nav().lastElementChild).toBe(more());
    expect(screen.getByRole("button", { name: "More sections" })).toBe(more());
    await layout.resize(1000);
    expect(SECTIONS.map(folded)).toEqual([false, false, false, false]);
    expect(more()).toHaveProperty("inert", true);
  });

  it("passes over the current link, cuts its words short, and folds it only when not even that fits", async () => {
    render(<Sections current="Insights" />);
    await settle();
    // Settings, then Board, then List: Insights and the ⋯ are 72.
    await layout.resize(80);
    expect(SECTIONS.map(folded)).toEqual([true, true, false, true]);
    expect(cutShort("Insights")).toBe(false);
    // Short of that, Insights keeps two letters and an ellipsis: 21 without
    // a canvas to measure on (three letters' share of its 56), and the ⋯.
    await layout.resize(71);
    expect(SECTIONS.map(folded)).toEqual([true, true, false, true]);
    expect(cutShort("Insights")).toBe(true);
    expect(more().hasAttribute("data-current")).toBe(false);
    await layout.resize(37);
    expect(folded("Insights")).toBe(false);
    await layout.resize(36);
    expect(SECTIONS.map(folded)).toEqual([true, true, true, true]);
    expect(more().hasAttribute("data-current")).toBe(true);
    expect(more().getAttribute("aria-label")).toBe(
      "More sections (current: Insights)",
    );
    await layout.resize(1000);
    expect(cutShort("Insights")).toBe(false);
  });

  it("cuts short only the current link's own words, leaving its icon whole", async () => {
    render(
      <TabNav aria-label="Sections">
        <TabNavLink href="/list">List</TabNavLink>
        <TabNavLink href="/board" current>
          <svg aria-hidden />
          Board
        </TabNavLink>
      </TabNav>,
    );
    await settle();
    // Board is its icon 16 and its words 35; List folds, then the words cut.
    await layout.resize(60);
    const board = link("Board");
    const words = board.querySelector(
      "[data-slot=tab-nav-link-text]",
    ) as HTMLElement;
    expect(words.textContent).toBe("Board");
    expect(words.hasAttribute("data-cut")).toBe(true);
    // On one line, clipped, ending in an ellipsis.
    for (const [property, value] of [
      ["min-width", "0"],
      ["overflow", "hidden"],
      ["white-space", "nowrap"],
      ["text-overflow", "ellipsis"],
    ])
      expect(partCascaded(words, property), property).toBe(value);
    expect(board.querySelector("svg")?.parentElement).toBe(board);
    // The link gives its width up down to its words'.
    expect(board.hasAttribute("data-cut")).toBe(true);
    expect(partCascaded(board, "min-width")).toBe("0");
    expect(partCascaded(board, "flex-shrink")).toBe("1");
  });

  it("takes the ⋯'s names from its props", async () => {
    render(
      <Sections
        overflowLabel="More"
        overflowCurrentLabel={(current) => `More, at ${current}`}
      />,
    );
    await settle();
    await layout.resize(120);
    expect(more().getAttribute("aria-label")).toBe("More");
    await layout.resize(20);
    expect(more().getAttribute("aria-label")).toBe("More, at Board");
  });

  it("lists the folded links in the menu as the same links, in order, the current one marked", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(20);
    const rows = await openMenu();
    expect(rows.map((row) => row.textContent)).toEqual(SECTIONS);
    for (const row of rows) {
      expect(row.tagName).toBe("A");
      expect(row.getAttribute("href")).toBe(
        `/${row.textContent?.toLowerCase()}`,
      );
      // The row's own class and id stay on the row.
      expect(row.classList.contains("caller-class")).toBe(false);
      expect(row.id).toBe("");
    }
    expect(rows.map((row) => row.getAttribute("aria-current"))).toEqual([
      null,
      "page",
      null,
      null,
    ]);
    expect(
      rows[1]?.querySelector("[data-slot=tab-nav-menu-mark]"),
    ).not.toBeNull();
  });

  it("opens the ⋯ menu as wide as its rows and at least 11rem", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(20);
    await openMenu();
    const menu = document.querySelector(
      "[data-slot=tab-nav-overflow-content]",
    ) as HTMLElement;
    expect(readPart(menu, "dropdown-menu-content")).not.toBeNull();
    expect(menu.getAttribute("data-form")).not.toBe("sheet");
    expect(partCascaded(menu, "width")).toBe("auto");
    expect(partCascaded(menu, "min-width")).toBe(
      drawn("dropdown-menu-content", "min-w-44", "min-width"),
    );
  });

  it("draws a router's link in the menu under asChild", async () => {
    function RouterLink({
      to,
      ...props
    }: React.ComponentProps<"a"> & { to: string }) {
      return <a href={to} data-router-link="" {...props} />;
    }
    render(
      <TabNav aria-label="Sections">
        <TabNavLink asChild current>
          <RouterLink to="/list">List</RouterLink>
        </TabNavLink>
        <TabNavLink asChild>
          <RouterLink to="/board">Board</RouterLink>
        </TabNavLink>
      </TabNav>,
    );
    await settle();
    await layout.resize(10);
    const rows = await openMenu();
    expect(rows.map((row) => row.getAttribute("href"))).toEqual([
      "/list",
      "/board",
    ]);
    expect(rows.every((row) => row.hasAttribute("data-router-link"))).toBe(
      true,
    );
    expect(rows[0]?.getAttribute("aria-current")).toBe("page");
    expect(rows[0]?.textContent).toBe("List");
    expect(more().getAttribute("aria-label")).toBe(
      "More sections (current: List)",
    );
  });

  it("hands a click in the menu to the link's onClick, and closes on a plain one", async () => {
    const clicked: Array<Element | null> = [];
    const onClick = vi.fn((event: React.MouseEvent<HTMLAnchorElement>) => {
      clicked.push(event.currentTarget);
      event.preventDefault();
    });
    render(<Sections onClick={onClick} />);
    await settle();
    await layout.resize(120);
    const rows = await openMenu();
    expect(rows.map((row) => row.textContent)).toEqual([
      "Insights",
      "Settings",
    ]);
    fireEvent.click(rows[0] as HTMLElement);
    await settle();
    expect(clicked).toEqual([rows[0]]);
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("closes the menu once every link fits again", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(120);
    await openMenu();
    expect(screen.getByRole("menu")).toBeTruthy();
    await layout.resize(1000);
    await settle();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("hands the focus to the ⋯ when the link holding it folds", async () => {
    render(<Sections />);
    await settle();
    act(() => link("Settings").focus());
    await layout.resize(120);
    expect(document.activeElement).toBe(more());
  });

  it("hands the focus the ⋯ held to the link where it stood once nothing is folded", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(120);
    act(() => more().focus());
    await layout.resize(1000);
    expect(more()).toHaveProperty("inert", true);
    expect(document.activeElement).toBe(link("Settings"));
  });

  it("hands the focus in the open menu to a link once nothing is folded", async () => {
    render(<Sections />);
    await settle();
    await layout.resize(120);
    await openMenu();
    expect(screen.getByRole("menu").contains(document.activeElement)).toBe(
      true,
    );
    await layout.resize(1000);
    // Radix hands the focus back a task after the menu has gone.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(link("Settings"));
  });

  it("hands the focus to a link once a link chosen in the menu has made room for every link", async () => {
    render(
      <Sections
        onClick={(event) => {
          event.preventDefault();
          // A panel beside it closes: the row is solved as the menu closes.
          layout.setWidth(1000);
        }}
      />,
    );
    await settle();
    await layout.resize(120);
    const rows = await openMenu();
    fireEvent.click(rows[1] as HTMLElement);
    // Radix hands the focus back a task after the menu has gone.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(more()).toHaveProperty("inert", true);
    expect(document.activeElement).toBe(link("Settings"));
  });

  it("sizes its box from its links once measured", async () => {
    render(<Sections />);
    await settle();
    const box = nav();
    expect(box.hasAttribute("data-measured")).toBe(true);
    expect(box.hasAttribute("data-column")).toBe(false);
    // As wide as its links, down to its least, never past its box.
    expect(partCascaded(box, "width")).toMatch(/^var\(--orz-tab-nav-full\b/);
    expect(partCascaded(box, "max-width")).toMatch(
      /^min\(var\(--orz-tab-nav-full\b.*, 100%\)$/,
    );
    expect(partCascaded(box, "min-width")).toMatch(
      /^min\(var\(--orz-tab-nav-least\b.*, 100%\)$/,
    );
    // Its room in a flex row: none to start from, and first claim on what is spare.
    expect(partCascaded(box, "flex-basis")).toBe("0");
    expect(partCascaded(box, "flex-grow")).toBe("1000");
    expect(partCascaded(box, "overflow-x")).toBeUndefined();
    expect(box.style.getPropertyValue("--orz-tab-nav-full")).toBe("175px");
    // Board and the ⋯.
    expect(box.style.getPropertyValue("--orz-tab-nav-least")).toBe("51px");
  });

  it("takes no flex size in a flex column, where it would be its height", async () => {
    render(
      <div style={{ display: "flex", flexDirection: "column" }}>
        <Sections />
      </div>,
    );
    await settle();
    const box = nav();
    expect(box.hasAttribute("data-measured")).toBe(true);
    expect(box.hasAttribute("data-column")).toBe(true);
    expect(partCascaded(box, "flex-grow")).toBeUndefined();
    expect(partCascaded(box, "flex-basis")).toBeUndefined();
    expect(partCascaded(box, "width")).toMatch(/^var\(--orz-tab-nav-full\b/);
  });

  it("lets the caller's flex win over its own", async () => {
    render(<Sections className="flex-1" />);
    await settle();
    const box = nav();
    expect(box.hasAttribute("data-measured")).toBe(true);
    for (const [property, value] of [
      ["flex-grow", "1"],
      ["flex-basis", "0%"],
    ]) {
      const won = partDeclaration(box, property);
      expect(won?.layer, property).toBe("utilities");
      expect(won?.value, property).toBe(value);
    }
  });

  it("keeps its links on one line, cut off, and no ⋯ in sight before it is measured", () => {
    const html = renderToString(<Sections />);
    const host = document.createElement("div");
    host.innerHTML = html;
    const box = host.querySelector("nav") as HTMLElement;
    expect(box.hasAttribute("data-measured")).toBe(false);
    expect(partCascaded(box, "display")).toBe("flex");
    expect(partCascaded(box, "min-width")).toBe("0");
    expect(partCascaded(box, "overflow-x")).toBe("clip");
    expect(partCascaded(box, "flex-wrap")).toBeUndefined();
    const links = host.querySelectorAll("[data-slot=tab-nav-link]");
    expect(links).toHaveLength(SECTIONS.length);
    for (const each of links)
      expect(partCascaded(each, "white-space")).toBe("nowrap");
    const trigger = host.querySelector(
      "[data-slot=tab-nav-overflow-trigger]",
    ) as HTMLElement;
    expect(trigger.hasAttribute("inert")).toBe(true);
    expect(trigger.hasAttribute("data-out-of-flow")).toBe(true);
    expect(trigger.style.visibility).toBe("hidden");
  });

  it("counts a child it does not know, and never folds it", async () => {
    render(
      <TabNav aria-label="Sections">
        <TabNavLink href="/list" current>
          List
        </TabNavLink>
        <span>Beta</span>
        <TabNavLink href="/board">Board</TabNavLink>
      </TabNav>,
    );
    await settle();
    expect(nav().style.getPropertyValue("--orz-tab-nav-full")).toBe("91px");
    // List, Beta and the ⋯.
    expect(nav().style.getPropertyValue("--orz-tab-nav-least")).toBe("72px");
    await layout.resize(80);
    expect(folded("Board")).toBe(true);
    expect(screen.getByText("Beta").hasAttribute("data-overflowed")).toBe(
      false,
    );
  });
});
