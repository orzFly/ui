// The pointer a headless Chromium presents to a page, for visual-check.ts's captures of the docs
// site, which has no pointer toggle and follows the media queries as a phone or a desktop would.
//
// `Emulation.setEmulatedMedia` cannot set `pointer` or `hover`: given `pointer: coarse`,
// `matchMedia("(pointer: coarse)")` stays false and every `touch:` rule stays off. Chromium
// takes them only at launch, from `--blink-settings`, for the whole browser, so a capture under
// either pointer runs in a browser launched as that pointer. Storybook's captures force the
// pointer with a `data-pointer` ancestor instead (`globals=pointer:…`), and keep the browser's
// own settings.

export type Pointer = "fine" | "coarse";

// Blink's bit masks: a pointer none 1, coarse 2, fine 4; hover none 1, hover 2.
const SETTINGS: Record<Pointer, string> = {
  fine: "primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4",
  coarse:
    "primaryHoverType=1,availableHoverTypes=1,primaryPointerType=2,availablePointerTypes=2",
};

/** The launch arguments that make the browser's only pointer `pointer`; none for no pointer. */
export function pointerArgs(pointer: Pointer | undefined): string[] {
  return pointer === undefined ? [] : [`--blink-settings=${SETTINGS[pointer]}`];
}

/**
 * An expression for the page: null when it is drawn for `pointer`, else what is wrong. It asks
 * the media queries, then a rule the site's own stylesheet holds: an empty element with
 * `touch:min-h-touch`, which a coarse pointer makes the touch spacing tall, and a fine one
 * leaves with no height. The element goes before anything is drawn.
 */
export function pointerCheck(pointer: Pointer): string {
  const coarse = pointer === "coarse";
  return `(() => {
    const wrong = [];
    if (matchMedia("(pointer: coarse)").matches !== ${coarse}) wrong.push("(pointer: coarse) is " + matchMedia("(pointer: coarse)").matches);
    if (matchMedia("(hover: hover)").matches !== ${!coarse}) wrong.push("(hover: hover) is " + matchMedia("(hover: hover)").matches);
    const probe = document.createElement("div");
    probe.className = "touch:min-h-touch";
    probe.style.cssText = "position: absolute; visibility: hidden";
    document.body.append(probe);
    const height = probe.getBoundingClientRect().height;
    probe.remove();
    if ((height > 0) !== ${coarse}) wrong.push("a touch:min-h-touch box is " + height + "px tall");
    return wrong.length === 0 ? null : "not drawn for a ${pointer} pointer: " + wrong.join(", ");
  })()`;
}
