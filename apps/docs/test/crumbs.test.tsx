// @vitest-environment happy-dom
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbMenu,
  BreadcrumbText,
} from "@orz/ui/components/breadcrumb";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { rowsUnder, SiteBreadcrumb } from "../src/crumbs.tsx";
import { nav } from "../src/pages.ts";
import { Router } from "../src/router.tsx";
import type { NavNode } from "../src/routes.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

async function draw(route: string, end: "parent" | "page" | "heading") {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial={route}>
        <SiteBreadcrumb route={route} end={end} />
      </Router>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  return host;
}

/** Opens a Radix menu or submenu from its trigger, as the keyboard does. */
const press = (trigger: Element | null | undefined, key: string) =>
  act(async () => {
    if (!trigger) throw new Error("no trigger");
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
  });

const menuRows = (menu: Element | null | undefined) =>
  [...(menu?.querySelectorAll(":scope > [role=menuitem]") ?? [])].map(
    (row) => ({
      name: row.textContent,
      current: row.getAttribute("aria-current"),
      link: row.tagName === "A",
    }),
  );

it("draws a guideline's way down to its parent, each level's menu holding the pages under it", async () => {
  const host = await draw("/guidelines/patterns/navigation/", "parent");
  const crumbs = host.querySelector("nav[aria-label=Breadcrumb]");
  if (!crumbs) throw new Error("no breadcrumb");
  expect(crumbs.hasAttribute("data-pagefind-ignore")).toBe(true);
  const items = [...crumbs.querySelectorAll("[data-slot=breadcrumb-item]")];
  expect(items.map((item) => item.textContent)).toEqual([
    "Guidelines",
    "Patterns",
  ]);
  const guidelines = items[0]?.querySelector("a");
  expect(guidelines?.getAttribute("href")).toBe("/guidelines/");
  expect(items[1]?.querySelector("a")).toBeNull();
  expect(
    items[1]?.querySelector("[data-slot=breadcrumb-text]")?.textContent,
  ).toBe("Patterns");
  // Each level, the last included, ends on its separator.
  expect(
    items.map((item) =>
      item
        .querySelector("[data-slot=breadcrumb-menu-trigger]")
        ?.getAttribute("aria-label"),
    ),
  ).toEqual(["Pages in Guidelines", "Pages in Patterns"]);

  // The section's menu: its pages, its directories as submenus, Patterns marked.
  await press(
    crumbs.querySelector("[aria-label='Pages in Guidelines']"),
    "Enter",
  );
  const menu = document.querySelector("[data-slot=breadcrumb-menu-content]");
  const rows = [
    ...(menu?.querySelectorAll(":scope > [role=menuitem]") ?? []),
  ] as HTMLElement[];
  const patterns = rows.find((row) => row.textContent === "Patterns");
  expect(patterns?.getAttribute("data-slot")).toBe("dropdown-menu-sub-trigger");
  expect(patterns?.getAttribute("aria-current")).toBe("true");
  expect(
    patterns?.querySelector("[data-slot=breadcrumb-menu-mark]"),
  ).not.toBeNull();
  const section = nav.children.find((node) => node.route === "/guidelines/");
  expect(rows.map((row) => row.textContent)).toEqual(
    section?.children.map((node) => node.title),
  );
  await press(document.activeElement, "Escape");

  // The parent's menu: the page and its siblings, the page marked.
  await press(
    crumbs.querySelector("[aria-label='Pages in Patterns']"),
    "Enter",
  );
  const siblings = menuRows(
    document.querySelector("[data-slot=breadcrumb-menu-content]"),
  );
  expect(siblings.every((row) => row.link)).toBe(true);
  expect(siblings.filter((row) => row.current === "page")).toEqual([
    { name: "Navigation", current: "page", link: true },
  ]);
});

it("leads a directory's submenu with its own page, as Overview, marking the way down", async () => {
  const page = (route: string, title: string, children: NavNode[] = []) => ({
    route,
    title,
    order: 0,
    page: true,
    children,
  });
  const guides = page("/guides/", "Guides", [
    page("/guides/setup/", "Setup", [
      page("/guides/setup/install/", "Install"),
      page("/guides/setup/upgrade/", "Upgrade"),
    ]),
    page("/guides/usage/", "Usage"),
  ]);
  const route = "/guides/setup/upgrade/";
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial={route}>
        <Breadcrumb>
          <BreadcrumbItem>
            <BreadcrumbText>Guides</BreadcrumbText>
            <BreadcrumbMenu label="Pages in Guides">
              {rowsUnder(guides, route)}
            </BreadcrumbMenu>
          </BreadcrumbItem>
        </Breadcrumb>
      </Router>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  await press(host.querySelector("[aria-label='Pages in Guides']"), "Enter");
  const setup = document.activeElement;
  expect(setup?.textContent).toBe("Setup");
  expect(setup?.getAttribute("aria-current")).toBe("true");
  await press(setup, "ArrowRight");
  const sub = document.querySelector("[data-slot=dropdown-menu-sub-content]");
  expect(menuRows(sub)).toEqual([
    { name: "Overview", current: null, link: true },
    { name: "Install", current: null, link: true },
    { name: "Upgrade", current: "page", link: true },
  ]);
  expect(sub?.querySelector("a")?.getAttribute("href")).toBe("/guides/setup/");
});

it("draws nothing for a page right under the home page", async () => {
  const host = await draw("/start/", "parent");
  expect(host.querySelector("nav")).toBeNull();
});

it("ends on the page's heading under heading", async () => {
  const host = await draw("/demos/mail/", "heading");
  const heading = host.querySelector("h1");
  expect(heading?.textContent).toBe("Mail");
  expect(heading?.getAttribute("aria-current")).toBe("page");
});
