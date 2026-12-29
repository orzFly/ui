import { vi } from "vitest";

/** What an iPhone gives a page, in CSS pixels. */
export interface PhoneNumbers {
  innerHeight: number;
  /** `visualViewport.height`. */
  height: number;
  /** `visualViewport.offsetTop`. */
  offsetTop: number;
  /** Where a box that is `fixed` at `top: 0` stands, by `getBoundingClientRect`. */
  fixedTop: number;
  /** How tall one is that is `fixed` at both ends: the layout viewport's, which no number gives, or late. */
  fixedHeight: number;
  /** The root's, which keeps the height the window has with Safari's bars out. */
  clientHeight: number;
}

const LAYOUT = { fixedHeight: 714, clientHeight: 714 };

/** With no keyboard. */
export const AT_REST: PhoneNumbers = {
  ...LAYOUT,
  innerHeight: 714,
  height: 714,
  offsetTop: 0,
  fixedTop: 0,
};
/** Its keyboard up, the page at its foot. */
export const TYPING: PhoneNumbers = {
  ...LAYOUT,
  innerHeight: 442,
  height: 377,
  offsetTop: 337,
  fixedTop: -337,
};

/** The page dragged back by 60 under it. */
export const DRAGGED: PhoneNumbers = {
  ...LAYOUT,
  innerHeight: 502,
  height: 376,
  offsetTop: 277,
  fixedTop: -277,
};

/**
 * An iPhone 17 on iOS 26.4 (UI-730): `phone(numbers, ...events)` gives the page other numbers, and
 * then the events of `visualViewport` they come with, none where Safari sends none. Undone by
 * `vi.unstubAllGlobals` and `vi.restoreAllMocks`.
 */
export function iphone(view: Window & typeof globalThis = window) {
  const now = { ...AT_REST };
  const vv = new EventTarget();
  Object.defineProperties(vv, {
    height: { get: () => now.height },
    offsetTop: { get: () => now.offsetTop },
    scale: { value: 1 },
  });
  vi.stubGlobal("CSS", {
    supports: (property: string, value: string) =>
      property === "-webkit-touch-callout" && value === "none",
  });
  if (view === window) {
    vi.stubGlobal("visualViewport", vv);
    vi.spyOn(window, "innerHeight", "get").mockImplementation(
      () => now.innerHeight,
    );
  } else {
    Object.defineProperty(view, "visualViewport", { value: vv });
    Object.defineProperty(view, "innerHeight", { get: () => now.innerHeight });
  }
  vi.spyOn(
    view.document.documentElement,
    "clientHeight",
    "get",
  ).mockImplementation(() => now.clientHeight);
  // Over another stub, what that one says of everything else stands.
  const { getBoundingClientRect } = view.Element.prototype;
  const other =
    vi.mocked(getBoundingClientRect).getMockImplementation?.() ??
    getBoundingClientRect;
  const read = vi
    .spyOn(view.Element.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: Element) {
      return this.localName === "orz-viewport"
        ? new DOMRect(0, now.fixedTop, 0, now.fixedHeight)
        : other.call(this);
    });
  const phone = (
    numbers: Partial<PhoneNumbers>,
    ...events: ("resize" | "scroll")[]
  ) => {
    Object.assign(now, numbers);
    for (const type of events) vv.dispatchEvent(new Event(type));
  };
  /** How often the layout viewport has been measured. */
  phone.measured = () =>
    read.mock.contexts.filter(
      (el) => (el as Element).localName === "orz-viewport",
    ).length;
  return phone;
}
