// @vitest-environment happy-dom
import type { ThemePref } from "@orz/ui/theme";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { OwnTheme } from "../src/own-theme.tsx";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const DRACULA: ThemePref = { ui: { theme: "dracula", mode: "dark" } };
const RAYMOND: ThemePref = {
  ui: { theme: "windows-standard", mode: "light" },
  style: "raymond",
};

let unmount = () => {};
afterEach(() => unmount());

/** Mounts an OwnTheme wearing `pref`; `render` gives it another. */
async function draw(pref: ThemePref) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = (next: ThemePref) =>
    root.render(
      <OwnTheme pref={next} data-testid="own">
        <p data-testid="child">inside</p>
      </OwnTheme>,
    );
  unmount = () => {
    act(() => root.unmount());
    container.remove();
  };
  await act(async () => render(pref));
  return render;
}

const own = () => document.querySelector<HTMLElement>("[data-testid=own]");
const child = () => document.querySelector("[data-testid=child]");

describe("OwnTheme", () => {
  it("wears its pick on its own root and leaves <html> alone", async () => {
    const html = document.documentElement;
    const before = { theme: html.dataset.theme, className: html.className };
    await draw(DRACULA);
    expect(own()?.dataset.theme).toBe("dracula");
    expect(own()?.classList.contains("dark")).toBe(true);
    expect(html.dataset.theme).toBe(before.theme);
    expect(html.className).toBe(before.className);
  });

  it("follows a new pick, its style included", async () => {
    const render = await draw(DRACULA);
    await act(async () => render(RAYMOND));
    expect(own()?.dataset.style).toBe("raymond");
    expect(own()?.dataset.theme).toBe("windows-standard");
    expect(own()?.classList.contains("dark")).toBe(false);
  });

  it("draws its children before its store only when eager", async () => {
    // On the server no effect runs, so what it draws there is what it draws before the store.
    const drawn = (eager: boolean) =>
      renderToString(
        <OwnTheme pref={DRACULA} eager={eager}>
          <p>inside</p>
        </OwnTheme>,
      );
    expect(drawn(true)).toContain("inside");
    expect(drawn(false)).not.toContain("inside");
    await draw(DRACULA);
    expect(child()).not.toBeNull();
  });

  it("forces its pointer on the overlays it opens, which portal out of it", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const render = (pointer?: "fine" | "coarse") =>
      root.render(
        <OwnTheme pref={DRACULA} pointer={pointer} data-testid="own">
          <p>inside</p>
        </OwnTheme>,
      );
    unmount = () => {
      act(() => root.unmount());
      container.remove();
    };
    const portal = () =>
      document.querySelector<HTMLElement>("[data-orz-theme-portal]");
    await act(async () => render("coarse"));
    expect(own()?.dataset.pointer).toBe("coarse");
    expect(portal()?.dataset.theme).toBe("dracula");
    expect(portal()?.dataset.pointer).toBe("coarse");
    await act(async () => render(undefined));
    expect(own()?.hasAttribute("data-pointer")).toBe(false);
    expect(portal()?.hasAttribute("data-pointer")).toBe(false);
  });

  it("takes its rule out of <head> when it goes", async () => {
    const rules = () =>
      document.head.querySelectorAll("style[data-orz-theme]").length;
    const before = rules();
    await draw(DRACULA);
    expect(rules()).toBe(before + 1);
    unmount();
    unmount = () => {};
    expect(rules()).toBe(before);
  });
});
