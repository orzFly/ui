// @vitest-environment happy-dom
import { builtinThemes } from "@orz/themes";
import { createThemeStore, ThemeProvider } from "@orz/ui/theme";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { CharacterKeysSetting, SizesSetting } from "../src/site-settings.tsx";
import { setSizes } from "../src/site-sizes.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => {
  unmount();
  localStorage.clear();
});

function draw(settings: ReactNode) {
  const store = createThemeStore({
    storageKey: "settings-test",
    themes: builtinThemes,
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() =>
    root.render(<ThemeProvider store={store}>{settings}</ThemeProvider>),
  );
  unmount = () => {
    act(() => root.unmount());
    container.remove();
    store.dispose();
  };
  return { store, container };
}

describe("SizesSetting", () => {
  afterEach(() => setSizes("auto"));

  it("offers Auto, Pointer and Touch, Auto checked until one is picked", () => {
    const { container } = draw(<SizesSetting />);
    const radios = [...container.querySelectorAll("[role=radio]")];
    expect(radios.map((r) => r.nextElementSibling?.textContent)).toEqual([
      "Auto",
      "Pointer",
      "Touch",
    ]);
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual([
      "true",
      "false",
      "false",
    ]);
  });

  it("sizes the whole site for the pointer picked, and back to the device on Auto", () => {
    const { container } = draw(<SizesSetting />);
    const radios = () => [
      ...container.querySelectorAll<HTMLElement>("[role=radio]"),
    ];
    act(() => radios()[2]?.click());
    expect(document.documentElement.getAttribute("data-pointer")).toBe(
      "coarse",
    );
    expect(radios()[2]?.getAttribute("aria-checked")).toBe("true");
    act(() => radios()[1]?.click());
    expect(document.documentElement.getAttribute("data-pointer")).toBe("fine");
    act(() => radios()[0]?.click());
    expect(document.documentElement.hasAttribute("data-pointer")).toBe(false);
  });

  it("follows a pick made elsewhere, a command say", () => {
    const { container } = draw(<SizesSetting />);
    act(() => setSizes("touch"));
    const checked = container.querySelector("[role=radio][aria-checked=true]");
    expect(checked?.nextElementSibling?.textContent).toBe("Touch");
  });
});

describe("the settings' explanations", () => {
  it("sit behind an (i) right after each label, with no line under it", () => {
    const { container } = draw(
      <>
        <SizesSetting />
        <CharacterKeysSetting />
      </>,
    );
    const infos = [
      ...container.querySelectorAll("[data-slot=info-popover-trigger]"),
    ];
    expect(infos.map((info) => info.getAttribute("aria-label"))).toEqual([
      "About sizes",
      "About character keys",
    ]);
    expect(
      infos.map((info) => info.previousElementSibling?.textContent),
    ).toEqual(["Sizes", "Character keys"]);
    expect(container.querySelector("p, [aria-describedby]")).toBeNull();
  });
});
