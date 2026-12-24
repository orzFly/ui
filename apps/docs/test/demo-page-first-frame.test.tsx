// @vitest-environment happy-dom
// The Drafting skin on a page opened at `?look=drafting`, before the page's scripts have run and
// as they take over (demo-page-first-frame.tsx).
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { RenderedPage } from "../scripts/html.ts";
import { hydrate, prerendered } from "./hydrate.tsx";

const ROUTE = "/demos/releases/";
let served: Map<string, RenderedPage>;
beforeAll(async () => {
  served = await prerendered([ROUTE, "/demos/tasks/", "/demos/mail/"]);
}, 300_000);

const html = () => served.get(ROUTE)?.html ?? "";
const box = () =>
  document.querySelector<HTMLElement>("[data-demo-preview] > div");
const pressed = () =>
  document.querySelector("[aria-label=Look] [aria-pressed=true]")?.textContent;
const links = () => document.querySelectorAll("link[data-drafting]");

/** Runs the script in the demo's box as the parser does, the skin's stylesheet here or not. */
function parse(sheet: object | null) {
  const link = document.createElement("link");
  link.setAttribute("data-drafting", "");
  Object.defineProperty(link, "sheet", { value: sheet });
  document.head.append(link);
  const script = box()?.querySelector("script");
  if (!script) throw new Error(`${ROUTE} has no script in the demo's box`);
  vi.spyOn(document, "currentScript", "get").mockReturnValue(script);
  new Function(script.textContent)();
}

afterEach(() => {
  for (const link of links()) link.remove();
});

it("is asked for by the pages it draws, and by no other", () => {
  expect(
    [...served]
      .filter(([, { head }]) => head.includes("data-drafting"))
      .map(([route]) => route),
  ).toEqual([ROUTE, "/demos/tasks/"]);
});

it("is on the demo before React is here, and stays on the one stylesheet", async () => {
  const errors = await hydrate(ROUTE, html(), {
    search: "?look=drafting",
    opened: () => {
      parse({});
      expect(box()?.dataset.skin).toBe("drafting");
      expect(pressed()).toBe("Drafting");
    },
  });
  expect(errors).toEqual([]);
  expect(box()?.dataset.skin).toBe("drafting");
  expect(pressed()).toBe("Drafting");
  expect(links()).toHaveLength(1);
  expect(box()?.querySelector("script")).toBeNull();
});

it("is not put on without its stylesheet", () => {
  const host = document.createElement("div");
  host.innerHTML = html();
  document.body.append(host);
  parse(null);
  expect(box()?.dataset.skin).toBeUndefined();
  expect(pressed()).toBe("Default");
});
