import { builtinThemes, type Theme } from "@orz/themes";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createThemeStore,
  type ThemePref,
  type ThemeStore,
} from "../src/theme/index.ts";

const html = document.documentElement;
const DARK: ThemePref = { ui: { theme: "github", mode: "dark" } };
const LIGHT: ThemePref = { ui: { theme: "github", mode: "light" } };
const NORD: ThemePref = { ui: { theme: "nord", mode: "dark" } };

const settled = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

/** An animation as far as the store asks one, writing what is done with it to `log`. */
function animationOf(name: string, log: string[], more: object = {}) {
  const made = {
    pause: () => log.push(`pause ${name}`),
    play: () => log.push(`play ${name}`),
    cancel: () => log.push(`cancel ${name}`),
    finish: () => log.push(`finish ${name}`),
    ...more,
  };
  return made as unknown as Animation;
}
const pseudo = (name: string, log: string[]) =>
  animationOf(name, log, { effect: { pseudoElement: name } });

function deferred() {
  let resolve = () => {};
  let reject = (_: unknown) => {};
  const promise = new Promise<void>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** Stands in for the browser's half of a view transition, a step at a time. */
function fakeTransitions() {
  const log: string[] = [];
  /** What the browser animates of a transition of its own accord: the old page's picture. */
  let parts = ["::view-transition-old(root)"];
  let animations: Animation[] = [];
  let current: ReturnType<typeof make> | null = null;
  let started = 0;

  function make(update: () => void) {
    const ready = deferred();
    const finished = deferred();
    let updated = false;
    const transition = {
      ready: ready.promise,
      finished: finished.promise,
      updateCallbackDone: Promise.resolve(),
      skipTransition() {
        if (current !== transition) return;
        current = null;
        animations = [];
        ready.reject(new DOMException("skipped", "AbortError"));
        queueMicrotask(() => {
          if (!updated) update();
          updated = true;
          finished.resolve();
        });
      },
      /** The browser has its picture, and lays it over the page. */
      async picture() {
        updated = true;
        update();
        animations = parts.map((name) => pseudo(name, log));
        ready.resolve();
        await settled();
      },
      async end() {
        if (current === transition) current = null;
        animations = [];
        finished.resolve();
        await settled();
      },
    };
    return transition;
  }

  const matches = html.matches.bind(html);
  vi.spyOn(html, "matches").mockImplementation((selector) =>
    selector === ":active-view-transition"
      ? current !== null
      : matches(selector),
  );
  Object.assign(document, {
    startViewTransition(update: () => void) {
      started++;
      current?.skipTransition();
      current = make(update);
      return current;
    },
    getAnimations: () => animations,
  });
  Object.assign(html, {
    animate(frames: object, options: KeyframeAnimationOptions) {
      const name = String(options.pseudoElement);
      log.push(`animate ${name} ${Object.keys(frames)} ${options.fill}`);
      return pseudo(name, log);
    },
  });
  return {
    log,
    get started() {
      return started;
    },
    get current() {
      if (current === null) throw new Error("no transition is on");
      return current;
    },
    async finish() {
      await current?.picture();
      await current?.end();
    },
    /** What the page's stylesheets name for transitions, beside the page itself. */
    name(part: string) {
      parts = [...parts, `::view-transition-group(${part})`];
    },
  };
}

let browser: ReturnType<typeof fakeTransitions>;
let still = false;
/** Whether the browser can keep the names of the page's parts inside the body. */
let scopes = false;
let store: ThemeStore;
const more: ThemeStore[] = [];

const create = (
  options: Partial<Parameters<typeof createThemeStore>[0]> = {},
) => {
  const made = createThemeStore({
    storageKey: "app-theme",
    themes: builtinThemes,
    ...options,
  });
  more.push(made);
  return made;
};
const shows = () => `${html.dataset.theme} ${html.classList.contains("dark")}`;
const rule = () =>
  document.head.querySelector('style[data-orz-theme=""]')?.textContent ?? "";

beforeEach(() => {
  still = false;
  scopes = false;
  vi.stubGlobal("CSS", {
    supports: (name: string) => scopes && name === "view-transition-scope",
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") && still,
    addEventListener() {},
    removeEventListener() {},
  }));
  store = create();
  store.setPref(LIGHT);
  browser = fakeTransitions();
});
afterEach(async () => {
  // One left waiting would take in the next test's pick.
  await browser.finish();
  for (const each of more.splice(0)) each.dispose();
  for (const name of ["startViewTransition", "getAnimations"])
    Reflect.deleteProperty(document, name);
  for (const name of ["animate", "getAnimations"])
    Reflect.deleteProperty(html, name);
  localStorage.clear();
  document.head.replaceChildren();
  document.body.replaceChildren();
  html.removeAttribute("style");
  html.classList.remove("dark");
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("a pick of a theme for the whole page", () => {
  it("is on screen once the browser has its picture of the page", async () => {
    const before = browser.started;
    const was = rule();
    const told: string[] = [];
    store.subscribe(() => told.push(shows()));
    store.setPref(DARK);

    expect(browser.started).toBe(before + 1);
    // Kept, and told, at once: a reload in between paints it, and a switch pressed twice turns twice.
    expect(store.getPref().ui?.mode).toBe("dark");
    expect(localStorage.getItem("app-theme")).toContain('"dark"');
    expect(told).toEqual(["github false"]);
    // What is on screen, and who says so, is the page the picture is taken of.
    expect(shows()).toBe("github false");
    expect(rule()).toBe(was);
    expect(store.getResolved()?.colorScheme).toBe("light");

    await browser.current.picture();
    expect(shows()).toBe("github true");
    expect(rule()).not.toBe(was);
    expect(store.getResolved()?.colorScheme).toBe("dark");
    expect(told).toEqual(["github false", "github true"]);
  });

  it("changes under the picture, which goes only then", async () => {
    const { log } = browser;
    store.subscribe(() => log.push(`told ${shows()}`));
    store.setPref(DARK);
    log.length = 0;
    await browser.current.picture();
    expect(log).toEqual([
      "cancel ::view-transition-old(root)",
      // Presses go through to the page all the while.
      "animate ::view-transition pointerEvents both",
      "animate ::view-transition-old(root) opacity both",
      "pause ::view-transition",
      "pause ::view-transition-old(root)",
      "told github true",
      "play ::view-transition",
      "play ::view-transition-old(root)",
    ]);
    log.length = 0;
    await browser.current.end();
    // Filled, they would be there for the next transition to find.
    expect(log).toEqual([
      "cancel ::view-transition",
      "cancel ::view-transition-old(root)",
    ]);
  });

  it("keeps the new page out of the transition, and leaves the root as it was", async () => {
    store.setPref(DARK);
    expect(html.hasAttribute("style")).toBe(false);
    const { current } = browser;
    await current.picture();
    expect(html.style.getPropertyValue("view-transition-name")).toBe("none");
    await current.end();
    expect(html.hasAttribute("style")).toBe(false);

    html.style.setProperty("view-transition-name", "page");
    store.setPref(LIGHT);
    await browser.current.picture();
    await browser.current.end();
    expect(html.style.getPropertyValue("view-transition-name")).toBe("page");
  });

  it("lets the picture go, and the rest of the page change, though a subscriber throws", async () => {
    const reported = vi.fn();
    vi.stubGlobal("reportError", reported);
    const root = document.body.appendChild(document.createElement("div"));
    const own = create({ storageKey: "own", persistPref: false, root });
    own.setPref(LIGHT);
    store.setPref(DARK);
    own.setPref(DARK);
    const error = new Error("a subscriber's");
    store.subscribe(() => {
      throw error;
    });
    await browser.current.picture();
    expect(reported).toHaveBeenCalledExactlyOnceWith(error);
    expect(browser.log).toContain("play ::view-transition-old(root)");
    expect(shows()).toBe("github true");
    expect(root.classList.contains("dark")).toBe(true);
  });

  it("starts nothing where it changes nothing on screen", async () => {
    const before = browser.started;
    store.preview(DARK);
    const written = vi.spyOn(
      document.head.querySelector('style[data-orz-theme=""]') as Element,
      "textContent",
      "set",
    );
    store.setPref(DARK);
    expect(browser.started).toBe(before);
    expect(shows()).toBe("github true");
    // The same rule written again would restyle the page.
    expect(written).not.toHaveBeenCalled();
  });
});

describe("one after another", () => {
  it("shows the last pick made before the picture is there, in one transition", async () => {
    const before = browser.started;
    store.setPref(DARK);
    store.setPref(LIGHT);
    store.setPref(NORD);
    expect(browser.started).toBe(before + 1);
    await browser.current.picture();
    expect(shows()).toBe("nord true");
  });

  it("goes back in time for the picture", async () => {
    store.setPref(DARK);
    store.setPref(LIGHT);
    await browser.current.picture();
    expect(shows()).toBe("github false");
    expect(store.getResolved()?.colorScheme).toBe("light");
  });

  it("makes a pick at once under a picture that is going", async () => {
    store.setPref(DARK);
    const { current } = browser;
    await current.picture();
    const { started } = browser;
    store.setPref(NORD);
    expect(shows()).toBe("nord true");
    expect(browser.started).toBe(started);
    expect(browser.current).toBe(current);
  });

  it("shows a preview at once while a pick waits, and keeps it", async () => {
    store.setPref(DARK);
    store.preview(NORD);
    expect(shows()).toBe("nord true");
    await browser.current.picture();
    expect(shows()).toBe("nord true");
    store.preview(null);
    expect(shows()).toBe("github true");
  });

  it("is on screen as the store is disposed of, though no picture came", async () => {
    store.setPref(DARK);
    store.dispose();
    expect(shows()).toBe("github true");
  });
});

describe("changes at once", () => {
  const cases: [string, () => void][] = [
    [
      "in a browser without view transitions",
      () => Reflect.deleteProperty(document, "startViewTransition"),
    ],
    [
      "in a browser that cannot say whether one is on",
      () =>
        vi.spyOn(html, "matches").mockImplementation(() => {
          throw new SyntaxError("unknown pseudo-class");
        }),
    ],
    [
      "for a reader who asked for less motion",
      () => {
        still = true;
      },
    ],
    [
      "in a page out of sight",
      () =>
        vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden"),
    ],
    [
      "while the page loads",
      () =>
        vi.spyOn(document, "readyState", "get").mockReturnValue("interactive"),
    ],
    [
      "in a frame",
      () =>
        vi.spyOn(window, "parent", "get").mockReturnValue({} as typeof window),
    ],
  ];
  it.each(cases)("%s", async (_, set) => {
    const before = browser.started;
    set();
    store.setPref(DARK);
    expect(shows()).toBe("github true");
    expect(browser.started).toBe(before);
  });

  it("inside a transition of the app's, which runs on", async () => {
    const before = browser.started;
    const own = document.startViewTransition(() => {});
    store.setPref(DARK);
    expect(shows()).toBe("github true");
    expect(browser.started).toBe(before + 1);
    expect(browser.current).toBe(own);
  });

  it("for a preview", async () => {
    const before = browser.started;
    store.preview(DARK);
    expect(shows()).toBe("github true");
    store.preview(null);
    expect(shows()).toBe("github false");
    expect(browser.started).toBe(before);
  });

  it("as a store starts", () => {
    localStorage.setItem("other", JSON.stringify(DARK));
    const before = browser.started;
    create({ storageKey: "other" });
    expect(shows()).toBe("github true");
    expect(browser.started).toBe(before);
  });

  it("on a root of its own", async () => {
    const before = browser.started;
    const root = document.body.appendChild(document.createElement("div"));
    const own = create({ storageKey: "own", persistPref: false, root });
    own.setPref(DARK);
    expect(root.classList.contains("dark")).toBe(true);
    own.setPref(LIGHT);
    expect(root.classList.contains("dark")).toBe(false);
    expect(browser.started).toBe(before);
  });
});

describe("beside what else is on the page", () => {
  it("takes a root of its own that follows the pick along with it", async () => {
    const root = document.body.appendChild(document.createElement("div"));
    const own = create({ storageKey: "own", persistPref: false, root });
    own.setPref(LIGHT);
    store.subscribe(() => own.setPref(store.getPref()));
    store.setPref(DARK);
    // Ahead of the page it would stand dark in it for as long as the page takes to be drawn.
    expect(root.classList.contains("dark")).toBe(false);
    await browser.current.picture();
    expect(root.classList.contains("dark")).toBe(true);
    expect(shows()).toBe("github true");
  });

  // Lifted out of the page, it would lie over the menu the theme is picked in for as long as the
  // page fades (UI-707).
  describe("a part named for transitions of the app's", () => {
    /** What the page's stylesheets say of `part`, as the browser works it out with its own styles. */
    const sheet = new Map<Element, { name?: string; display?: string }>();
    const asked = vi.fn((part: Element) => {
      const { style } = part as HTMLElement;
      const { name = "none", display = "block" } = sheet.get(part) ?? {};
      return {
        display,
        viewTransitionName:
          style.getPropertyValue("view-transition-name") || name,
      } as CSSStyleDeclaration;
    });
    const part = (
      parent: Element,
      says: { name?: string; display?: string },
    ) => {
      const made = parent.appendChild(document.createElement("div"));
      sheet.set(made, says);
      return made;
    };
    const nameOf = (each: Element) => asked(each).viewTransitionName;
    beforeEach(() => {
      sheet.clear();
      asked.mockClear();
      vi.stubGlobal("getComputedStyle", asked);
    });

    it("fades with the page, without its name until the browser has its picture", async () => {
      const header = part(document.body, { name: "app-header" });
      const row = part(part(document.body, {}), { name: "match-element" });
      const own = part(document.body, {});
      own.style.setProperty("view-transition-name", "mine", "important");
      const plain = part(document.body, {});
      store.setPref(DARK);
      expect([header, row, own].map(nameOf)).toEqual(["none", "none", "none"]);
      // A name makes a layer of its part, as this does, so nothing in it comes to stand elsewhere.
      expect(header.style.isolation).toBe("isolate");
      expect(plain.hasAttribute("style")).toBe(false);

      const { current } = browser;
      await current.picture();
      expect([header, row, own].map(nameOf)).toEqual([
        "app-header",
        "match-element",
        "mine",
      ]);
      expect(own.style.getPropertyPriority("view-transition-name")).toBe(
        "important",
      );
      expect(own.style.isolation).toBe("");
      expect(header.hasAttribute("style")).toBe(false);
      expect(browser.log).toContain("play ::view-transition-old(root)");
      expect(shows()).toBe("github true");
    });

    it("is left as it is where the names can be kept inside the body", async () => {
      scopes = true;
      const header = part(document.body, { name: "app-header" });
      store.setPref(DARK);
      const scope = () =>
        document.body.style.getPropertyValue("view-transition-scope");
      expect(scope()).toBe("all");
      expect(header.hasAttribute("style")).toBe(false);
      // Asking each part would cost a large page more than the rest of the pick.
      expect(asked).not.toHaveBeenCalled();
      await browser.current.picture();
      expect(document.body.hasAttribute("style")).toBe(false);
    });

    it("has its name again for a transition of the app's that comes in between", async () => {
      for (const each of [false, true]) {
        scopes = each;
        const header = part(document.body, { name: "app-header" });
        const card = part(document.body, { name: "card" });
        store.setPref(each ? LIGHT : DARK);
        // As a framework names what it is about to move.
        card.style.setProperty("view-transition-name", "moved");
        document.startViewTransition(() => {});
        await settled();
        expect(nameOf(header)).toBe("app-header");
        expect(nameOf(card)).toBe("moved");
        expect(document.body.hasAttribute("style")).toBe(false);
        await browser.finish();
      }
    });

    it("is not looked for in what the page does not draw", () => {
      const closed = part(document.body, { name: "panel", display: "none" });
      const inside = part(closed, { name: "row" });
      store.setPref(DARK);
      expect(asked).toHaveBeenCalledWith(closed);
      expect(asked).not.toHaveBeenCalledWith(inside);
    });
  });

  it("does not fade a page with a name it cannot take away, a ::before's", async () => {
    browser.name("app-header");
    store.setPref(DARK);
    const { current } = browser;
    const skip = vi.spyOn(current, "skipTransition");
    await current.picture();
    expect(skip).toHaveBeenCalled();
    expect(shows()).toBe("github true");
    expect(browser.log.filter((each) => each.startsWith("animate"))).toEqual(
      [],
    );
    expect(html.hasAttribute("style")).toBe(false);
  });

  it("makes the change though a transition of the app's cuts it short", async () => {
    store.setPref(DARK);
    document.startViewTransition(() => {});
    await settled();
    expect(shows()).toBe("github true");
    expect(html.hasAttribute("style")).toBe(false);
  });

  it("does not wait for ever on a browser late with its picture, nor ask it again", async () => {
    // A page of its own, as what it finds out holds for as long as the page is open.
    vi.resetModules();
    const { createThemeStore: afresh } = await import("../src/theme/index.ts");
    vi.useFakeTimers();
    const late = afresh({ storageKey: "late", themes: builtinThemes });
    more.push(late);
    late.setPref(DARK);
    vi.advanceTimersByTime(200);
    await settled();
    expect(shows()).toBe("default false");
    vi.advanceTimersByTime(100);
    await settled();
    expect(shows()).toBe("github true");
    expect(late.getResolved()?.colorScheme).toBe("dark");

    const { started } = browser;
    late.setPref(LIGHT);
    expect(shows()).toBe("github false");
    expect(browser.started).toBe(started);
  });

  it("fades to a skin once its stylesheet is there", async () => {
    const before = browser.started;
    const [first] = builtinThemes as [Theme];
    const skinned: Theme = {
      ...first,
      id: "retro",
      dark: { ...(first.dark as object), skin: { name: "retro" } } as never,
    };
    store.setThemes([...builtinThemes, skinned]);
    store.setPref({ ui: { theme: "retro", mode: "dark" } });
    expect(browser.started).toBe(before + 1);
    expect(html.hasAttribute("data-skin")).toBe(false);
    await browser.current.picture();
    expect(html.dataset.skin).toBe("retro");
  });
});

describe("the parts' own transitions", () => {
  /** A page whose parts ease what the rule changes; `sets` come one after another, as each is over. */
  function easing(sets: string[][]) {
    const log: string[] = [];
    let running = [
      animationOf("a menu's slide, on already", log, {
        transitionProperty: "translate",
      }),
      animationOf("a pulse", log, { animationName: "pulse" }),
    ];
    let shown = rule();
    Object.assign(html, {
      getAnimations: () => {
        if (rule() !== shown || log.length > 0) {
          shown = rule();
          const [next = []] = sets.splice(0, 1);
          running = [
            ...running.slice(0, 2),
            ...next.map((name) =>
              animationOf(name, log, { transitionProperty: "color" }),
            ),
          ];
        }
        return running;
      },
    });
    return log;
  }

  it("are over as they start, one inside another too, and what moved before goes on", async () => {
    const log = easing([["row", "button"], ["the button's icon"]]);
    store.preview(DARK);
    expect(log).toEqual([
      "finish row",
      "finish button",
      "finish the button's icon",
    ]);
  });

  it("are left alone as a store starts, with nothing on screen to change", () => {
    const asked = vi.fn(() => []);
    Object.assign(html, { getAnimations: asked });
    create({ storageKey: "another" });
    expect(asked).not.toHaveBeenCalled();
  });
});
