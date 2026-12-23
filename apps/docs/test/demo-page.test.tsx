// @vitest-environment happy-dom

import { readPart } from "@orz/ui/names";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { DemoPage } from "../src/demos/demo-page.tsx";
import { pages } from "../src/pages.ts";
import { Router } from "../src/router.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

// A trigger given a button through `asChild` (a sheet's, a menu's) carries the trigger's slot.
const CONTROLS = "button:not([role=tab]), input, [data-slot=segmented-control]";

/**
 * The control size a part is drawn at, `control-sm` from `h-control-sm` or `size-control-sm`. A
 * Button and a SegmentedControl draw their size's from their CSS (`sm` and `icon-sm` are
 * `control-sm`), unless a class of the caller's, which comes after, sets one.
 */
function heightOf(el: Element): string {
  const found = el.className
    .split(/\s+/)
    .map((name) => /^(?:h|size)-(control(?:-\w+)?)$/.exec(name)?.[1])
    .filter((size) => size !== undefined);
  const size =
    readPart(el, "button")?.size.replace(/^icon-?/, "") ??
    readPart(el, "segmented-control")?.size;
  if (found.length === 0 && size !== undefined) {
    return size === "default" || size === "" ? "control" : `control-${size}`;
  }
  expect(found, el.outerHTML.slice(0, 120)).toHaveLength(1);
  return found[0] ?? "";
}

// What stands side by side on the bar is one size, so their tops and bottoms line up, whichever
// of them the window's width shows.
it("draws every control on a demo's bar at one size", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial="/demos/mail/">
        <DemoPage>
          <p>The demo</p>
        </DemoPage>
      </Router>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  const bar = host
    .querySelector("[role=tablist]")
    ?.closest("[data-slot=tabs-strip]")?.parentElement;
  if (!bar) throw new Error("no bar");
  const controls = [...bar.querySelectorAll(CONTROLS)].filter(
    // A part held out of sight for the ⋯ menu's measure, or a part's own part.
    (el) => !el.closest("[inert]") && !el.parentElement?.closest(CONTROLS),
  );
  expect(controls.length).toBeGreaterThanOrEqual(3);
  expect(new Set(controls.map(heightOf))).toEqual(new Set(["control-sm"]));
});

// The bar names the demo by the way down to it, and its separator goes to any other demo.
it("leads a demo's bar with the way down to it, the demos in its menu", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial="/demos/mail/">
        <DemoPage>
          <p>The demo</p>
        </DemoPage>
      </Router>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  const crumbs = host.querySelector("nav[aria-label=Breadcrumb]");
  if (!crumbs) throw new Error("no breadcrumb");
  const demos = crumbs.querySelector("a");
  expect(demos?.textContent).toBe("Demos");
  expect(demos?.getAttribute("href")).toBe("/demos/");
  const heading = crumbs.querySelector("h1");
  expect(heading?.textContent).toBe("Mail");
  expect(heading?.getAttribute("aria-current")).toBe("page");
  const trigger = crumbs.querySelector("[aria-label='Pages in Demos']");
  await act(async () => {
    trigger?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });
  const rows = [
    ...document.querySelectorAll(
      "[data-slot=breadcrumb-menu-content] [role=menuitem]",
    ),
  ];
  const routes = pages
    .map((page) => page.route)
    .filter((route) => route.startsWith("/demos/") && route !== "/demos/");
  expect(rows.map((row) => row.getAttribute("href")).sort()).toEqual(
    routes.sort(),
  );
  expect(rows.every((row) => row.tagName === "A")).toBe(true);
  expect(
    rows
      .filter((row) => row.getAttribute("aria-current") === "page")
      .map((row) => row.getAttribute("href")),
  ).toEqual(["/demos/mail/"]);
});

// happy-dom loads no page into a frame, and logs that it did not.
async function open(route: string, drafting: boolean) {
  history.replaceState(null, "", route);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial={route.replace(/\?.*/, "")}>
        <DemoPage drafting={drafting}>
          <p>The demo</p>
        </DemoPage>
      </Router>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
    history.replaceState(null, "", "/");
  };
  const segment = (name: string) =>
    [...host.querySelectorAll<HTMLElement>("[aria-label=Look] button")].find(
      (each) => each.textContent === name,
    );
  return { host, segment, frame: () => host.querySelector("iframe") };
}

it("offers the skin only on a demo it draws", async () => {
  const { host, frame } = await open("/demos/mail/?look=drafting", false);
  expect(host.querySelector("[aria-label=Look]")).toBeNull();
  // The address alone does not bring it either.
  expect(frame()).toBeNull();
  expect(host.textContent).toContain("The demo");
});

it("switches a demo to the skin and back, the place in the address kept", async () => {
  const place = "release=web@v5.11.1&q=env:prod";
  const { host, segment, frame } = await open(
    `/demos/releases/?${place}`,
    true,
  );
  expect(frame()).toBeNull();
  await act(async () => segment("Drafting")?.click());
  const query = () => new URLSearchParams(location.search);
  expect(query().get("look")).toBe("drafting");
  expect(query().get("release")).toBe("web@v5.11.1");
  expect(host.textContent).not.toContain("The demo");
  const src = new URL(frame()?.getAttribute("src") ?? "", "http://site");
  expect(src.pathname).toBe("/drafting/demos/releases/");
  expect(Object.fromEntries(src.searchParams)).toEqual({
    release: "web@v5.11.1",
    q: "env:prod",
  });
  // Where the reader went in the frame comes back with them.
  Object.defineProperty(frame(), "contentWindow", {
    value: { location: { search: "?release=api@v2.48.0" } },
  });
  await act(async () => segment("Default")?.click());
  expect(location.search).toBe("?release=api@v2.48.0");
  expect(frame()).toBeNull();
  expect(host.textContent).toContain("The demo");
});

it("keeps the bar's controls one size with the look's switch among them", async () => {
  const { host } = await open("/demos/releases/", true);
  const bar = host
    .querySelector("[role=tablist]")
    ?.closest("[data-slot=tabs-strip]")?.parentElement;
  const controls = [...(bar?.querySelectorAll(CONTROLS) ?? [])].filter(
    (el) => !el.closest("[inert]") && !el.parentElement?.closest(CONTROLS),
  );
  expect(controls.length).toBeGreaterThanOrEqual(4);
  expect(new Set(controls.map(heightOf))).toEqual(new Set(["control-sm"]));
});
