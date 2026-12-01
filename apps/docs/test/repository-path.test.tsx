// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { setHash } from "../src/demos/demo-state.ts";
import { Repository } from "../src/demos/repository/repository.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => {
  unmount();
  history.replaceState(null, "", "/demos/repository/");
});

/** Opens a Radix menu from its trigger, as Enter does: a click alone does not. */
const openMenu = (trigger: Element) =>
  act(async () => {
    trigger.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
  });

const closeMenu = () =>
  act(async () => {
    document.activeElement?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
  });

it("lists what each folder on a file's path holds, in its listing's order, the way on marked", async () => {
  history.replaceState(null, "", "/demos/repository/#docs/assets/gradient.png");
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(<Repository />));
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  const path = host.querySelector("nav[aria-label=Path]");
  if (!path) throw new Error("no path");
  const page = path.querySelector("[aria-current=page]");
  expect(page?.textContent).toBe("gradient.png");

  const menus: Record<string, { name: string; href: string | null }[]> = {};
  const marked: Record<string, string[]> = {};
  for (const folder of ["fetch-kit", "docs", "assets"]) {
    const trigger = path.querySelector(`[aria-label="Pages in ${folder}"]`);
    if (!trigger) throw new Error(`no menu for ${folder}`);
    await openMenu(trigger);
    const rows = [
      ...document.querySelectorAll<HTMLElement>(
        "[data-slot=breadcrumb-menu-content] [role=menuitem]",
      ),
    ];
    expect(rows.every((row) => row.tagName === "A")).toBe(true);
    menus[folder] = rows.map((row) => ({
      name: row.textContent ?? "",
      href: row.getAttribute("href"),
    }));
    marked[folder] = rows
      .filter((row) => row.getAttribute("aria-current") === "page")
      .map((row) => row.textContent ?? "");
    for (const row of rows) {
      expect(row.querySelector("svg")).not.toBeNull();
    }
    await closeMenu();
  }

  expect(marked).toEqual({
    "fetch-kit": ["docs"],
    docs: ["assets"],
    assets: ["gradient.png"],
  });

  // In the order each folder's own listing gives, folders first.
  for (const [folder, at] of [
    ["fetch-kit", ""],
    ["docs", "docs/"],
    ["assets", "docs/assets/"],
  ] as const) {
    await act(async () => setHash(at, { push: false }));
    const label = at === "" ? "fetch-kit" : at.slice(0, -1);
    const listing = host.querySelector(`ul[aria-label="${label}"]`);
    const listed = [...(listing?.querySelectorAll("a") ?? [])].map((a) => ({
      name: a.querySelector("span")?.firstChild?.textContent ?? "",
      href: a.getAttribute("href"),
    }));
    expect(listed.length).toBeGreaterThan(1);
    expect(menus[folder]).toEqual(listed);
  }
});
