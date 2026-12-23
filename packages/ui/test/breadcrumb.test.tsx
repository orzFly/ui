import { act, fireEvent, render, screen } from "@testing-library/react";
import type * as React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
import {
  Toolbar,
  ToolbarButton,
  ToolbarItem,
} from "../src/components/toolbar.tsx";
import { readPart } from "../src/names/index.ts";
import { buttonPx } from "./button-css.ts";
import { token } from "./control-box.ts";
import {
  drawn as drawnFrom,
  partCascaded,
  partDeclaration,
} from "./part-css.ts";
import { stubToolbarLayout } from "./stub-toolbar-layout.ts";

let layout: ReturnType<typeof stubToolbarLayout>;
beforeEach(() => {
  layout = stubToolbarLayout(1000, "breadcrumb-list");
});
afterEach(() => layout.restore());

const settle = () => act(async () => {});

/**
 * Guidelines (a link: 20 + 70, its separator 28), Patterns (words: 56, its
 * separator 28) and Navigation (the page: 70): 272 in all; the … 28.
 */
function Path(props: React.ComponentProps<typeof Breadcrumb>) {
  return (
    <Breadcrumb {...props}>
      <BreadcrumbItem>
        <BreadcrumbLink href="/guidelines/">Guidelines</BreadcrumbLink>
        <BreadcrumbMenu label="Pages in Guidelines">
          <BreadcrumbMenuLink href="/guidelines/principles/">
            Principles
          </BreadcrumbMenuLink>
          <BreadcrumbMenuSub label="Patterns" current>
            <BreadcrumbMenuLink href="/guidelines/patterns/forms/">
              Forms
            </BreadcrumbMenuLink>
            <BreadcrumbMenuLink href="/guidelines/patterns/navigation/" current>
              Navigation
            </BreadcrumbMenuLink>
          </BreadcrumbMenuSub>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbText>Patterns</BreadcrumbText>
        <BreadcrumbMenu label="Pages in Patterns">
          <BreadcrumbMenuLink href="/guidelines/patterns/forms/">
            Forms
          </BreadcrumbMenuLink>
          <BreadcrumbMenuLink href="/guidelines/patterns/navigation/" current>
            Navigation
          </BreadcrumbMenuLink>
        </BreadcrumbMenu>
      </BreadcrumbItem>
      <BreadcrumbItem>
        <BreadcrumbPage>Navigation</BreadcrumbPage>
      </BreadcrumbItem>
    </Breadcrumb>
  );
}

const nav = () => screen.getByRole("navigation");
const items = () => [
  ...document.querySelectorAll<HTMLElement>("[data-slot=breadcrumb-item]"),
];
const more = () =>
  document.querySelector<HTMLElement>(
    "[data-slot=breadcrumb-overflow-trigger]",
  ) as HTMLElement;
const separator = (name: string) =>
  screen.getByRole("button", { name }) as HTMLElement;
const rows = () => [
  ...document.querySelectorAll<HTMLElement>(
    "[role=menu] > [role=menuitem], [role=menu] > [role=group] > [role=menuitem], [role=menu] > [data-slot=dropdown-menu-label]",
  ),
];

describe("Breadcrumb", () => {
  it("draws a list of levels in a nav, the page current and each separator a menu button", async () => {
    render(<Path />);
    await settle();
    expect(nav().getAttribute("aria-label")).toBe("Breadcrumb");
    const list = nav().querySelector("ol") as HTMLElement;
    expect(list.getAttribute("data-slot")).toBe("breadcrumb-list");
    expect(items().every((item) => item.parentElement === list)).toBe(true);
    expect(items().map((item) => item.tagName)).toEqual(["LI", "LI", "LI"]);
    const page = screen.getByText("Navigation").closest("[aria-current]");
    expect(page?.getAttribute("aria-current")).toBe("page");
    expect(page?.tagName).toBe("SPAN");
    const trigger = separator("Pages in Guidelines");
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.keyDown(trigger, { key: "Enter" });
    await settle();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("takes its name from aria-label", async () => {
    render(<Path aria-label="Path" />);
    await settle();
    expect(nav().getAttribute("aria-label")).toBe("Path");
  });

  it("draws every link as a link, a router's under asChild with its props merged", async () => {
    function RouterLink({
      to,
      ...props
    }: React.ComponentProps<"a"> & { to: string }) {
      return <a href={to} data-router-link="" {...props} />;
    }
    render(
      <Breadcrumb>
        <BreadcrumbItem>
          <BreadcrumbLink asChild className="caller-class">
            <RouterLink to="/docs/">Docs</RouterLink>
          </BreadcrumbLink>
          <BreadcrumbMenu label="Pages in Docs">
            <BreadcrumbMenuLink asChild current>
              <RouterLink to="/docs/setup/">Setup</RouterLink>
            </BreadcrumbMenuLink>
            <BreadcrumbMenuLink href="/docs/usage/">Usage</BreadcrumbMenuLink>
          </BreadcrumbMenu>
        </BreadcrumbItem>
        <BreadcrumbItem>
          <BreadcrumbLink href="/docs/setup/">Setup</BreadcrumbLink>
        </BreadcrumbItem>
      </Breadcrumb>,
    );
    await settle();
    const docs = screen.getByRole("link", { name: "Docs" });
    expect(docs.getAttribute("href")).toBe("/docs/");
    expect(docs.hasAttribute("data-router-link")).toBe(true);
    expect(docs.getAttribute("data-slot")).toBe("breadcrumb-link");
    expect(docs.classList.contains("caller-class")).toBe(true);
    expect(screen.getByRole("link", { name: "Setup" }).tagName).toBe("A");
    fireEvent.keyDown(separator("Pages in Docs"), { key: "Enter" });
    await settle();
    const menu = screen.getByRole("menu");
    const setup = [...menu.querySelectorAll<HTMLElement>("[role=menuitem]")];
    expect(setup.map((row) => row.tagName)).toEqual(["A", "A"]);
    expect(setup[0]?.getAttribute("href")).toBe("/docs/setup/");
    expect(setup[0]?.hasAttribute("data-router-link")).toBe(true);
    expect(setup[0]?.getAttribute("aria-current")).toBe("page");
    expect(
      setup[0]?.querySelector("[data-slot=breadcrumb-menu-mark]"),
    ).not.toBeNull();
    expect(setup[1]?.getAttribute("href")).toBe("/docs/usage/");
    expect(setup[1]?.hasAttribute("aria-current")).toBe(false);
  });

  for (const key of ["Enter", " ", "ArrowDown"]) {
    it(`opens a separator's menu on ${JSON.stringify(key)} at the current row, and closes it back on Escape`, async () => {
      render(<Path />);
      await settle();
      const trigger = separator("Pages in Patterns");
      act(() => trigger.focus());
      fireEvent.keyDown(trigger, { key });
      await settle();
      expect(screen.getByRole("menu")).toBeTruthy();
      expect(document.activeElement?.textContent).toBe("Navigation");
      expect(document.activeElement?.getAttribute("aria-current")).toBe("page");
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: "Escape",
      });
      await settle();
      expect(screen.queryByRole("menu")).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });
  }

  it("opens at a submenu the path goes through, marked and current", async () => {
    render(<Path />);
    await settle();
    fireEvent.keyDown(separator("Pages in Guidelines"), { key: "Enter" });
    await settle();
    const sub = document.activeElement as HTMLElement;
    expect(sub.getAttribute("data-slot")).toBe("dropdown-menu-sub-trigger");
    expect(sub.textContent).toBe("Patterns");
    expect(sub.getAttribute("aria-current")).toBe("true");
    expect(
      sub.querySelector("[data-slot=breadcrumb-menu-mark]"),
    ).not.toBeNull();
  });

  it("opens at the first row when none is current", async () => {
    render(
      <Breadcrumb>
        <BreadcrumbItem>
          <BreadcrumbLink href="/a/">A</BreadcrumbLink>
          <BreadcrumbMenu label="Pages in A">
            <BreadcrumbMenuLink href="/a/one/">One</BreadcrumbMenuLink>
            <BreadcrumbMenuLink href="/a/two/">Two</BreadcrumbMenuLink>
          </BreadcrumbMenu>
        </BreadcrumbItem>
      </Breadcrumb>,
    );
    await settle();
    fireEvent.keyDown(separator("Pages in A"), { key: "Enter" });
    await settle();
    expect(document.activeElement?.textContent).toBe("One");
  });

  it("folds the levels that do not fit into a …, which lists them in order", async () => {
    render(<Path />);
    await settle();
    expect(more().closest("li")?.hasAttribute("inert")).toBe(true);
    // Patterns folds, its separator staying: 118 + 28 + 28 + 70 = 244.
    await layout.resize(250);
    const [guidelines, patterns, navigation] = items() as HTMLElement[];
    expect(guidelines.hasAttribute("inert")).toBe(false);
    expect(patterns.hasAttribute("inert")).toBe(false);
    const name = screen
      .getByText("Patterns")
      .closest("[data-slot=breadcrumb-text]");
    expect(name?.hasAttribute("inert")).toBe(true);
    expect(name?.getAttribute("aria-hidden")).toBe("true");
    // The … stands where Patterns stood, its separator after it.
    const overflow = more().closest("li") as HTMLElement;
    expect(overflow.hasAttribute("inert")).toBe(false);
    expect(overflow.nextElementSibling).toBe(patterns);
    expect(more().getAttribute("aria-label")).toBe("More levels");
    expect(more().getAttribute("aria-haspopup")).toBe("menu");
    expect(separator("Pages in Patterns")).toBeTruthy();
    // Guidelines goes too: 28 + 28 + 70 = 126.
    await layout.resize(130);
    expect(guidelines.hasAttribute("inert")).toBe(true);
    expect(guidelines.getAttribute("aria-hidden")).toBe("true");
    expect(more().closest("li")?.nextElementSibling).toBe(guidelines);
    expect(navigation.hasAttribute("inert")).toBe(false);
    fireEvent.keyDown(more(), { key: "Enter" });
    await settle();
    const listed = rows();
    expect(listed.map((row) => row.textContent)).toEqual([
      "Guidelines",
      "Patterns",
    ]);
    expect(listed[0]?.tagName).toBe("A");
    expect(listed[0]?.getAttribute("href")).toBe("/guidelines/");
    expect(listed[1]?.getAttribute("data-slot")).toBe("dropdown-menu-label");
    fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: "Escape",
    });
    await settle();
    // The separator of Patterns still opens its own menu.
    fireEvent.keyDown(separator("Pages in Patterns"), { key: "Enter" });
    await settle();
    expect(document.activeElement?.textContent).toBe("Navigation");
    await layout.resize(1000);
    expect(items().every((item) => !item.hasAttribute("inert"))).toBe(true);
    expect(more().closest("li")?.hasAttribute("inert")).toBe(true);
  });

  it("keeps the focus on the … as it moves to stand before the first level too", async () => {
    render(<Path />);
    await settle();
    await layout.resize(250);
    const was = more();
    act(() => was.focus());
    await layout.resize(130);
    expect(more()).not.toBe(was);
    expect(document.activeElement).toBe(more());
  });

  it("hands the focus the … held to the level where it stood once nothing is folded", async () => {
    render(<Path />);
    await settle();
    await layout.resize(130);
    act(() => more().focus());
    await layout.resize(1000);
    expect(more().closest("li")?.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Guidelines" }),
    );
  });

  it("hands the focus to the level where the … stood when its menu closes on a row that has room for every level", async () => {
    render(<Path />);
    await settle();
    await layout.resize(130);
    fireEvent.keyDown(more(), { key: "Enter" });
    await settle();
    // The row widens unheard; the menu closing solves it again.
    layout.setWidth(1000);
    fireEvent.keyDown(document.activeElement as HTMLElement, {
      key: "Escape",
    });
    // Radix hands the focus back a task after the menu has gone.
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(screen.queryByRole("menu")).toBeNull();
    expect(more().closest("li")?.hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Guidelines" }),
    );
  });

  it("cuts the page's name short once everything else has folded", async () => {
    render(<Path />);
    await settle();
    // Navigation keeps two letters and an ellipsis: 21 without a canvas to
    // measure on (three letters' share of its 70); the … and a separator 56.
    await layout.resize(100);
    const words = () =>
      screen
        .getByText("Navigation")
        .closest("[data-slot=breadcrumb-words]") as HTMLElement;
    const page = () =>
      words().closest("[data-slot=breadcrumb-page]") as Element;
    expect(words().hasAttribute("data-cut")).toBe(true);
    expect(page().hasAttribute("data-squeeze")).toBe(true);
    // Cut, its words clip on one line and end in an ellipsis; the page gives
    // its width up down to nothing.
    for (const [property, value] of [
      ["text-overflow", "ellipsis"],
      ["overflow", "hidden"],
      ["white-space", "nowrap"],
      ["min-width", "0"],
    ])
      expect(partCascaded(words(), property), property).toBe(value);
    expect(partCascaded(page(), "min-width")).toBe("0");
    expect(partCascaded(page(), "flex-shrink")).toBe("1");
    await layout.resize(1000);
    expect(words().hasAttribute("data-cut")).toBe(false);
    expect(page().hasAttribute("data-squeeze")).toBe(false);
    expect(partCascaded(words(), "text-overflow")).toBeUndefined();
    expect(partCascaded(words(), "overflow")).toBeUndefined();
    expect(partCascaded(page(), "flex-shrink")).toBe("0");
  });

  it("sizes its nav from its levels once measured", async () => {
    render(<Path />);
    await settle();
    expect(nav().hasAttribute("data-measured")).toBe(true);
    expect(nav().hasAttribute("data-column")).toBe(false);
    expect(nav().style.getPropertyValue("--orz-breadcrumb-full")).toBe("272px");
    // The …, Patterns's separator and Navigation.
    expect(nav().style.getPropertyValue("--orz-breadcrumb-least")).toBe(
      "126px",
    );
    // As wide as its levels, down to its least; in a row, from no room, with
    // first claim on what is spare.
    for (const [property, value] of [
      ["width", "var(--orz-breadcrumb-full, auto)"],
      ["max-width", "min(var(--orz-breadcrumb-full, 100%), 100%)"],
      ["min-width", "min(var(--orz-breadcrumb-least, 0px), 100%)"],
      ["flex-grow", "1000"],
      ["flex-basis", "0"],
    ]) {
      const won = partDeclaration(nav(), property);
      expect(won?.value, property).toBe(value);
      expect(won?.layer, property).toBe("orz.base");
    }
  });

  it("sizes its nav by its width alone in a parent's flex column", async () => {
    render(
      <div style={{ display: "flex", flexDirection: "column" }}>
        <Path />
      </div>,
    );
    await settle();
    expect(nav().hasAttribute("data-measured")).toBe(true);
    expect(nav().hasAttribute("data-column")).toBe(true);
    expect(partCascaded(nav(), "width")).toBe(
      "var(--orz-breadcrumb-full, auto)",
    );
    expect(partCascaded(nav(), "flex-grow")).toBeUndefined();
    expect(partCascaded(nav(), "flex-basis")).toBeUndefined();
  });

  it("folds nothing before it is measured, every name free to cut short", () => {
    const html = renderToString(<Path />);
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.append(host);
    try {
      const levels = [
        ...host.querySelectorAll<HTMLElement>("[data-slot=breadcrumb-item]"),
      ];
      expect(levels.map((level) => level.textContent)).toEqual([
        "Guidelines",
        "Patterns",
        "Navigation",
      ]);
      for (const level of levels) {
        expect(level.hasAttribute("inert")).toBe(false);
        expect(level.hasAttribute("data-squeeze")).toBe(true);
        expect(partCascaded(level, "min-width")).toBe("0");
        expect(partCascaded(level, "flex-shrink")).toBe("1");
        const words = level.querySelector(
          "[data-slot=breadcrumb-words]",
        ) as Element;
        expect(words.hasAttribute("data-cut")).toBe(true);
        expect(partCascaded(words, "text-overflow")).toBe("ellipsis");
      }
      const overflow = host.querySelector(
        "[data-slot=breadcrumb-overflow]",
      ) as HTMLElement;
      expect(overflow.hasAttribute("inert")).toBe(true);
      expect(overflow.hasAttribute("data-out-of-flow")).toBe(true);
      expect(overflow.style.visibility).toBe("hidden");
      // One line, shrinking to nothing, with no width of its own yet.
      const nav = host.querySelector("nav") as Element;
      expect(nav.hasAttribute("data-measured")).toBe(false);
      expect(partCascaded(nav, "width")).toBeUndefined();
      expect(partCascaded(nav, "flex-grow")).toBeUndefined();
      expect(partCascaded(nav, "min-width")).toBe("0");
    } finally {
      host.remove();
    }
  });

  it("is a Tab stop at each link and separator on its own, not at the page or a level without one", async () => {
    render(<Path />);
    await settle();
    const stops = [...nav().querySelectorAll<HTMLElement>("a, button")]
      .filter((el) => el.tabIndex >= 0 && !el.closest("[inert]"))
      .map((el) => el.getAttribute("aria-label") ?? el.textContent);
    expect(stops).toEqual([
      "Guidelines",
      "Pages in Guidelines",
      "Pages in Patterns",
    ]);
  });

  it("joins a toolbar's arrow keys, one Tab stop for the bar", async () => {
    render(
      <Toolbar aria-label="File">
        <ToolbarItem flex>
          <Path />
        </ToolbarItem>
        <ToolbarButton>Download</ToolbarButton>
      </Toolbar>,
    );
    await settle();
    const bar = screen.getByRole("toolbar", { name: "File" });
    const stops = [...bar.querySelectorAll<HTMLElement>("*")].filter(
      (el) => el.getAttribute("tabindex") === "0" && !el.closest("[inert]"),
    );
    expect(stops).toHaveLength(1);
    act(() => screen.getByRole("link", { name: "Guidelines" }).focus());
    const visited: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      fireEvent.keyDown(document.activeElement as HTMLElement, {
        key: "ArrowRight",
      });
      await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
      visited.push(
        document.activeElement?.getAttribute("aria-label") ??
          document.activeElement?.textContent ??
          null,
      );
    }
    expect(visited).toEqual([
      "Pages in Guidelines",
      "Pages in Patterns",
      "Download",
    ]);
  });

  it("takes the toolbar's size when given none, the default elsewhere", async () => {
    render(
      <>
        <Toolbar aria-label="File" size="sm">
          <ToolbarItem flex>
            <Path aria-label="In bar" />
          </ToolbarItem>
        </Toolbar>
        <Path aria-label="Alone" />
      </>,
    );
    await settle();
    const inBar = screen.getByRole("navigation", { name: "In bar" });
    const alone = screen.getByRole("navigation", { name: "Alone" });
    expect(readPart(inBar, "breadcrumb")?.size).toBe("sm");
    expect(readPart(alone, "breadcrumb")?.size).toBe("default");
    // A name that is no link draws its words at the root's size.
    const text = (root: HTMLElement) =>
      root.querySelector("[data-slot=breadcrumb-text]") as Element;
    expect(partCascaded(text(inBar), "font-size")).toBe(
      drawnFrom("breadcrumb-text", "text-ui-sm", "font-size"),
    );
    expect(partCascaded(text(alone), "font-size")).toBe(
      drawnFrom("breadcrumb-text", "text-ui", "font-size"),
    );
    // A Button draws its size from its CSS: its size, and the height the
    // cascade gives it there.
    const drawn = (root: HTMLElement, slot: string) => {
      const el = root.querySelector(`[data-slot=${slot}]`);
      if (!el) throw new Error(`no ${slot}`);
      return {
        size: readPart(el, "button")?.size,
        height: buttonPx(el, "height"),
      };
    };
    expect(drawn(inBar, "breadcrumb-link")).toEqual({
      size: "sm",
      height: token("spacing-control-sm"),
    });
    expect(drawn(inBar, "breadcrumb-menu-trigger")).toEqual({
      size: "icon-sm",
      height: token("spacing-control-sm"),
    });
    expect(drawn(alone, "breadcrumb-link")).toEqual({
      size: "default",
      height: token("spacing-control"),
    });
    expect(drawn(alone, "breadcrumb-menu-trigger")).toEqual({
      size: "icon",
      height: token("spacing-control"),
    });
  });

  it("draws a level without a menu with a plain separator, hidden from a screen reader", async () => {
    render(
      <Breadcrumb>
        <BreadcrumbItem>
          <BreadcrumbLink href="/a/">A</BreadcrumbLink>
          <BreadcrumbSeparator />
        </BreadcrumbItem>
        <BreadcrumbItem>
          <BreadcrumbPage>B</BreadcrumbPage>
        </BreadcrumbItem>
      </Breadcrumb>,
    );
    await settle();
    const plain = document.querySelector(
      "[data-slot=breadcrumb-separator]",
    ) as HTMLElement;
    expect(plain.getAttribute("aria-hidden")).toBe("true");
    expect(plain.querySelector("svg")).not.toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("puts the page on the caller's heading under asChild", async () => {
    render(
      <Breadcrumb>
        <BreadcrumbItem>
          <BreadcrumbPage asChild>
            <h1>Mail</h1>
          </BreadcrumbPage>
        </BreadcrumbItem>
      </Breadcrumb>,
    );
    await settle();
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.getAttribute("aria-current")).toBe("page");
    expect(heading.textContent).toBe("Mail");
  });
});
