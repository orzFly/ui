// @vitest-environment happy-dom

import { readPart, sel } from "@orz/ui/names";
import { act, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { DemoPage } from "../src/demos/demo-page.tsx";
import { pages } from "../src/pages.ts";
import { Router } from "../src/router.tsx";
import { setSizes } from "../src/site-sizes.ts";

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

// A demo's guidelines and components run past a phone's window, and the way out has to stay.
it("scrolls the About sheet under its title and its X, and hands the focus back", async () => {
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
  const button = host.querySelector<HTMLElement>(
    "button[aria-label='About this demo']",
  );
  await act(async () => button?.click());
  const sheet = document.querySelector("[role=dialog]");
  const body = sheet?.querySelector(sel("orz-sheet-body"));
  const close = sheet?.querySelector<HTMLElement>("[aria-label=Close]");
  expect(body?.textContent).toContain("Components");
  expect(body?.contains(sheet?.querySelector("h2") ?? null)).toBe(false);
  expect(body?.contains(close ?? null)).toBe(false);
  await act(async () => close?.click());
  expect(document.querySelector("[role=dialog]")).toBeNull();
  expect(document.activeElement).toBe(button);
});

// Vitest gives a stylesheet no address.
vi.mock("../drafting/skin/index.css?url", () => ({
  default: "/drafting/skin/index.css",
}));

/** Unmounted, or mounted anew, a demo loses what the reader did in it. */
let mounts = 0;
function Demo() {
  useEffect(() => {
    mounts++;
  }, []);
  return (
    <p>
      The demo <input aria-label="Draft" />
    </p>
  );
}

const skinLink = () =>
  document.head.querySelector<HTMLLinkElement>(
    'link[href*="drafting/skin/index.css"]',
  );
/**
 * Has the skin's stylesheet come, or not, when the test says: happy-dom loads none, and answers a
 * `<link>` as it is added. It stays for the tests after, as it stays on the page.
 */
let settle: (type: "load" | "error") => Promise<void>;
beforeAll(() => {
  const { settings } = (
    window as unknown as {
      happyDOM: { settings: { handleDisabledFileLoadingAsSuccess: boolean } };
    }
  ).happyDOM;
  // Its other answer is an error in the console.
  settings.handleDisabledFileLoadingAsSuccess = true;
  let told: Event | undefined;
  const hold = (event: Event) => {
    if (event.target instanceof HTMLLinkElement && event !== told)
      event.stopImmediatePropagation();
  };
  document.addEventListener("load", hold, true);
  settle = (type) =>
    act(async () => {
      told = new Event(type);
      skinLink()?.dispatchEvent(told);
    });
  return () => document.removeEventListener("load", hold, true);
});

async function open(route: string, drafting: boolean) {
  history.replaceState(null, "", route);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <Router initial={route.replace(/\?.*/, "")}>
        <DemoPage drafting={drafting}>
          <Demo />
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
  /** The skin on the demo, and on what portals out of it. */
  const worn = () => [
    host
      .querySelector("[data-demo-preview] > div")
      ?.getAttribute("data-skin") ?? null,
    ...[...document.querySelectorAll("body > [data-skin]")].map((each) =>
      each.getAttribute("data-skin"),
    ),
  ];
  return { host, segment, worn };
}

it("offers the skin only on a demo it draws", async () => {
  const { host, worn } = await open("/demos/mail/?look=drafting", false);
  expect(host.querySelector("[aria-label=Look]")).toBeNull();
  // The address alone does not bring it either.
  expect(worn()).toEqual([null]);
  expect(host.textContent).toContain("The demo");
});

it("stays in the default look until the skin's stylesheet is here, and goes back to it when none comes", async () => {
  const { segment, worn } = await open("/demos/tasks/?look=drafting", true);
  // Until then nothing would draw the parts whose looks are off.
  expect(worn()).toEqual([null]);
  await settle("error");
  expect(worn()).toEqual([null]);
  expect(location.search).toBe("");
  expect(segment("Default")?.getAttribute("aria-pressed")).toBe("true");
  expect(skinLink()).toBeNull();
  // The next switch asks for it again.
  await act(async () => segment("Drafting")?.click());
  expect(worn()).toEqual([null]);
  await settle("load");
  expect(worn()).toEqual(["drafting", "drafting"]);
});

it("switches a demo to the skin and back in place, what the reader did in it and the address kept", async () => {
  mounts = 0;
  const { host, segment, worn } = await open(
    "/demos/releases/?release=web@v5.11.1&q=env:prod",
    true,
  );
  const draft = host.querySelector<HTMLInputElement>("[aria-label=Draft]");
  if (!draft) throw new Error("no draft");
  draft.value = "not saved";
  const query = () => Object.fromEntries(new URLSearchParams(location.search));
  const place = { release: "web@v5.11.1", q: "env:prod" };
  await act(async () => segment("Drafting")?.click());
  expect(query()).toEqual({ ...place, look: "drafting" });
  expect(worn()).toEqual(["drafting", "drafting"]);
  await act(async () => segment("Default")?.click());
  expect(query()).toEqual(place);
  expect(worn()).toEqual([null]);
  expect(host.querySelector("[aria-label=Draft]")).toBe(draft);
  expect(draft.value).toBe("not saved");
  expect(mounts).toBe(1);
});

it("forces the page's pointer, or the site's, on the skin's box and on what portals out of it", async () => {
  setSizes("touch");
  try {
    const { host } = await open("/demos/tasks/?look=drafting", true);
    const pointers = () =>
      [
        host.querySelector("[data-demo-preview] > div"),
        document.querySelector("body > [data-skin]"),
      ].map((each) => each?.getAttribute("data-pointer"));
    expect(pointers()).toEqual(["coarse", "coarse"]);
    const pointer = [...host.querySelectorAll("button")].find(
      (each) => each.textContent === "Pointer",
    );
    await act(async () => pointer?.click());
    expect(pointers()).toEqual(["fine", "fine"]);
  } finally {
    setSizes("auto");
  }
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
