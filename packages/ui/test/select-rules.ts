import { onTestFinished, vi } from "vitest";

// What a browser answers for `user-select` and for the name with a prefix, which happy-dom answers neither of as any
// browser does. Measured for UI-805 in Chrome, Firefox and WebKitGTK, and for `none` on iOS 26.4 and 27.3; the rest of
// what 27.3 does is as WebKit's source has it.

export const ENGINES = [
  "Chrome",
  "Firefox",
  "Safari 26",
  "Safari 27.3",
] as const;
export type Engine = (typeof ENGINES)[number];

type Written = { rule?: string; prefixed?: string };

const NAMES = { rule: "user-select", prefixed: "-webkit-user-select" };

/** What the `style` attribute of `el` says of the two names. */
function writtenAt(el: Element, isPaired: boolean): Written {
  const style = el.getAttribute("style") ?? "";
  const of = (name: string) =>
    new RegExp(`(?:^|[;\\s])${name}:\\s*([a-z]+)`).exec(style)?.[1];
  const rule = of(NAMES.rule);
  return {
    rule,
    prefixed: of(NAMES.prefixed) ?? (isPaired ? rule : undefined),
  };
}

/** The element `el` has what is handed down from. */
const around = (el: Element): Element | null =>
  el.assignedSlot ??
  el.parentElement ??
  (el.parentNode as ShadowRoot | null)?.host ??
  null;

type Answers = { userSelect?: string; webkitUserSelect: string };

function answersOf(el: Element, engine: Engine, isPaired: boolean): Answers {
  const { rule, prefixed } = writtenAt(el, isPaired);
  const up = around(el);
  const handed = () =>
    up === null ? undefined : answersOf(up, engine, isPaired);
  switch (engine) {
    case "Chrome":
    case "Firefox": {
      // Two names for one; what is written last goes, and no test here writes the two apart.
      const one =
        rule ??
        prefixed ??
        (engine === "Chrome" ? handed()?.userSelect : undefined) ??
        "auto";
      return { userSelect: one, webkitUserSelect: one };
    }
    case "Safari 26":
      return {
        webkitUserSelect:
          (prefixed === "auto" ? "text" : prefixed) ??
          handed()?.webkitUserSelect ??
          "text",
      };
    case "Safari 27.3":
      return {
        userSelect: rule ?? "auto",
        webkitUserSelect: prefixed ?? handed()?.webkitUserSelect ?? "text",
      };
  }
}

/**
 * Has the page answer as `engine` does, until the test is over. `isPaired` has a `user-select` written alone stand for
 * the two names, as a build writes them.
 */
export function answerAs(engine: Engine, isPaired = true): void {
  const real = window.getComputedStyle.bind(window);
  const computed = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation((el, pseudo) => {
      const answers = answersOf(el, engine, isPaired);
      return new Proxy(real(el, pseudo), {
        get: (style, name) =>
          name === "userSelect" || name === "webkitUserSelect"
            ? answers[name]
            : Reflect.get(style, name, style),
      });
    });
  // Where the two names are one property, an element's own style has what is set by either in both.
  const proto = CSSStyleDeclaration.prototype;
  if (engine === "Chrome" || engine === "Firefox")
    Object.defineProperty(proto, "webkitUserSelect", {
      configurable: true,
      get(this: CSSStyleDeclaration) {
        return this.getPropertyValue("user-select");
      },
      set(this: CSSStyleDeclaration, value: string) {
        this.setProperty("user-select", value);
      },
    });
  const css = globalThis.CSS;
  const supports = (name: string, value: string) =>
    engine === "Firefox" && name === "-moz-orient" && value === "inline";
  Object.defineProperty(globalThis, "CSS", {
    configurable: true,
    writable: true,
    value: { ...css, supports },
  });
  onTestFinished(() => {
    computed.mockRestore();
    Reflect.deleteProperty(proto, "webkitUserSelect");
    Object.defineProperty(globalThis, "CSS", {
      configurable: true,
      writable: true,
      value: css,
    });
  });
}

/** Whether `engine` lets a reader select the words straight in `el`, by what is written at it and round it. */
export function letsSelect(
  el: Element | null,
  engine: Engine,
  isPaired = true,
): boolean {
  if (el === null) return true;
  const { rule, prefixed } = writtenAt(el, isPaired);
  const isRound = () => letsSelect(around(el), engine, isPaired);
  switch (engine) {
    case "Chrome": {
      const one = rule ?? prefixed;
      return one === undefined ? isRound() : one !== "none";
    }
    case "Firefox": {
      const one = rule ?? prefixed ?? "auto";
      return one === "auto" ? isRound() : one !== "none";
    }
    case "Safari 26":
      return prefixed === undefined ? isRound() : prefixed !== "none";
    case "Safari 27.3": {
      // WebKit's `adjustUsedUserSelect`: the prefixed name goes only where it is written and the other is not.
      if (rule === undefined && prefixed !== undefined)
        return prefixed !== "none";
      return (rule ?? "auto") === "auto" ? isRound() : rule !== "none";
    }
  }
}
