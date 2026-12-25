// @vitest-environment happy-dom
import { builtinThemes } from "@orz/themes";
import { Toaster } from "@orz/ui/components/sonner";
import { sel } from "@orz/ui/names";
import {
  createThemeStore,
  ThemeProvider,
  type ThemeStore,
} from "@orz/ui/theme";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SiteHeader } from "../src/layout.tsx";
import { Router } from "../src/router.tsx";
import { setShortcutsEnabled } from "../src/shortcuts.ts";
import { setSizes } from "../src/site-sizes.ts";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const HISTORY_KEY = "orz-docs-search";

let store: ThemeStore;
let unmount = () => {};
beforeEach(() => {
  store = createThemeStore({
    storageKey: "search-box-test",
    themes: builtinThemes,
    terminalThemes: builtinThemes,
  });
});
afterEach(() => {
  unmount();
  store.dispose();
  setSizes("auto");
  setShortcutsEnabled(true);
  localStorage.clear();
  document.body.replaceChildren();
});

async function draw() {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () =>
    root.render(
      <ThemeProvider store={store}>
        <Router initial="/start/">
          <SiteHeader section={undefined} />
          <Toaster />
        </Router>
      </ThemeProvider>,
    ),
  );
  unmount = () => {
    act(() => root.unmount());
    host.remove();
  };
  const box = host.querySelector("header input[role=combobox]");
  if (!(box instanceof HTMLInputElement)) throw new Error("no box");
  return { host, box };
}

/** Types into a React-controlled input as the browser does. */
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    input.focus();
    const set = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.setSelectionRange(value.length, value.length);
    input.dispatchEvent(new Event("select", { bubbles: true }));
  });
}

async function press(target: EventTarget, key: string, init = {}) {
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );
  });
}

const options = () =>
  [...document.querySelectorAll("[role=listbox] [role=option]")].map(
    (o) => o.textContent ?? "",
  );
const headings = () =>
  [...document.querySelectorAll("[data-slot=query-group-heading]")].map(
    (h) => h.textContent,
  );

describe("the header's box", () => {
  it("offers three examples in an empty box", async () => {
    const { box } = await draw();
    await act(async () => box.focus());
    expect(options().slice(0, 3)).toEqual([
      "/theme draculaDracula theme",
      "/touchTouch sizes",
      "in:demos mailMail demo",
    ]);
    expect(headings()).toEqual([]);
  });

  it("puts the reader's own first, and fills up to four with examples", async () => {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify({
        site: [
          { q: "toast", t: Date.now() },
          { q: "/dark", t: Date.now() - 1 },
        ],
      }),
    );
    const { box } = await draw();
    await act(async () => box.focus());
    expect(options().slice(0, 4)).toEqual([
      "toast",
      "/dark",
      "/theme draculaDracula theme",
      "/touchTouch sizes",
    ]);
  });

  it("finds a page by its title, and a command by a word", async () => {
    const { box } = await draw();
    await type(box, "theme");
    expect(headings()[0]).toBe("Pages");
    expect(options()[0]).toContain("Theming");
    await type(box, "dracula");
    expect(headings()).toContain("Commands");
    expect(options()).toContain("/theme draculaDracula theme");
  });

  it("finds a command by a word after the slash too", async () => {
    const { box } = await draw();
    await type(box, "/drac");
    expect(headings()).toContain("Commands");
    expect(options()).toContain("/theme draculaDracula theme");
  });

  it("runs a command, says so with an undo, and keeps it", async () => {
    const { box } = await draw();
    await type(box, "/dark");
    await press(box, "Enter");
    expect(store.getPref().ui?.mode).toBe("dark");
    expect(box.value).toBe("");
    const toast = await appearing(() =>
      document.querySelector("[data-sonner-toast]"),
    );
    expect(toast.textContent).toContain("Mode: Dark");
    const undo = [...toast.querySelectorAll("button")].find(
      (b) => b.textContent === "Undo",
    );
    await act(async () => undo?.click());
    expect(store.getPref().ui?.mode).toBe("system");
    const kept = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "{}");
    expect(kept.site.map((e: { q: string }) => e.q)).toEqual(["/dark"]);
  });

  it("keeps nothing a command refused, and says why", async () => {
    const { box } = await draw();
    await type(box, "/thme");
    await press(box, "Enter");
    expect(
      document.querySelector("[data-slot=query-status]")?.textContent,
    ).toBe("No command /thme. Did you mean /theme?");
    expect(localStorage.getItem(HISTORY_KEY)).toBeNull();
  });

  it("says which sections there are for one `in:` does not know", async () => {
    const { box } = await draw();
    await type(box, "in:demo mail");
    expect(
      document.querySelector("[data-slot=query-status]")?.textContent,
    ).toBe(
      "“demo” is not one of start, guidelines, demos. Did you mean “demos”?",
    );
  });

  it("draws an example that finds a page as a link to it", async () => {
    const { box } = await draw();
    await act(async () => box.focus());
    const mail = [...document.querySelectorAll("[role=option]")].find((o) =>
      o.textContent?.startsWith("in:demos mail"),
    );
    expect(mail?.tagName).toBe("A");
    expect(mail?.getAttribute("href")).toBe("/demos/mail/");
  });

  it("is reached by Ctrl+K, with character keys off as well", async () => {
    setShortcutsEnabled(false);
    const { box } = await draw();
    await press(document.body, "k", { ctrlKey: true });
    expect(document.activeElement).toBe(box);
  });

  it("leaves Ctrl+K to a field that takes it", async () => {
    const { box } = await draw();
    const field = document.createElement("textarea");
    field.addEventListener("keydown", (event) => event.preventDefault());
    document.body.append(field);
    field.focus();
    await press(field, "k", { ctrlKey: true });
    expect(document.activeElement).toBe(field);
    expect(document.activeElement).not.toBe(box);
  });
});

describe("the phone nav's box", () => {
  it("leaves the nav under an empty box, and takes its place once typed in", async () => {
    const { host } = await draw();
    const menu = host.querySelector("button[aria-label=Menu]") as HTMLElement;
    await act(async () => menu.click());
    const sheet = document.querySelector("[role=dialog]") as HTMLElement;
    const box = sheet.querySelector("input[role=combobox]") as HTMLInputElement;
    const nav = () => sheet.querySelector("nav[aria-label=Site]");
    await act(async () => box.focus());
    expect(nav()).not.toBeNull();
    expect(sheet.querySelector("[role=listbox]")).not.toBeNull();
    await type(box, "touch");
    expect(nav()).toBeNull();
    await type(box, "");
    expect(nav()).not.toBeNull();
  });

  // Several groups open run past a phone's window, and the way out has to stay.
  it("scrolls with the nav, under the title and the X, and ends above a keyboard", async () => {
    const { host } = await draw();
    const menu = host.querySelector("button[aria-label=Menu]") as HTMLElement;
    await act(async () => menu.click());
    const sheet = document.querySelector("[role=dialog]") as HTMLElement;
    const body = sheet.querySelector(sel("orz-sheet-body")) as HTMLElement;
    expect(body.contains(sheet.querySelector("nav[aria-label=Site]"))).toBe(
      true,
    );
    expect(body.contains(sheet.querySelector("input[role=combobox]"))).toBe(
      true,
    );
    expect(body.contains(sheet.querySelector("h2"))).toBe(false);
    expect(body.contains(sheet.querySelector("[aria-label=Close]"))).toBe(
      false,
    );
    expect(body.hasAttribute("data-vv-follow")).toBe(true);
    expect(body.style.marginBottom).toContain("--orz-vv-bottom");
  });
});

/** Polls under act until `find` gives an element. */
async function appearing(find: () => Element | null): Promise<Element> {
  for (let i = 0; i < 50; i++) {
    const found = find();
    if (found) return found;
    await act(async () => new Promise((r) => setTimeout(r, 20)));
  }
  throw new Error("never appeared");
}
