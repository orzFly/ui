/**
 * Keeps the page as wide as it is while an overlay locks its scrolling, and as the lock comes off, where
 * the scroll bar takes room of its own (UI-732).
 *
 * Radix's lock, react-remove-scroll, hides the bar by `overflow: hidden` on `<body>` and gives `<body>`
 * a margin as wide in its place. That leaves two things to put right.
 *
 * As it takes both away again, the browser lays the page out without a bar, finds that it does not fit,
 * and lays it all out once more beside one, in Firefox and in Chromium. So the bar is asked for by name
 * for that one layout, and the page has the width it had. WebKit is left as it was: there that costs
 * ten times what it saves.
 *
 * Where the bar's gutter is kept on the root (`scrollbar-gutter: stable`), by the app or by an open
 * ModalPage, no room is gained as the bar goes, and the margin would push the whole page aside. A rule
 * in tailwind.css takes it off again, by a mark that is on `<body>` before the lock is: whatever reads
 * the layout as the overlay opens would have the page laid out for the margin first.
 */
const LOCKED = "data-scroll-locked";
const GUTTER = "data-orz-gutter";
/** On `<body>` under the lock, how wide the bar was that it took away. */
const BAR = "--removed-body-scroll-bar-size";

/** `-webkit-hyphens` is WebKit's alone; the others dropped it or never had it. */
const isWebKit = () => CSS.supports("-webkit-hyphens: none");

const watched = new WeakSet<HTMLElement>();

/** Called as a modal overlay opens, before Radix locks the page. */
export function keepPageWidth(): void {
  const { body, documentElement: root } = document;
  const style = getComputedStyle(root);
  const markGutter = () =>
    // Undefined in a browser that has no such property.
    body.toggleAttribute(GUTTER, /^stable/.test(style.scrollbarGutter));
  markGutter();
  if (watched.has(body) || typeof MutationObserver === "undefined") return;
  watched.add(body);

  let locked = false;
  /** Whether the lock took a bar away, which comes back as it goes. */
  let took = false;
  // Told in the turn the lock is changed in, before the frame is laid out.
  const observer = new MutationObserver(() => {
    const now = body.hasAttribute(LOCKED);
    if (now)
      took =
        !markGutter() &&
        // With an `overflow` of its own on the root, `<body>`'s is not the window's.
        style.overflowY === "visible" &&
        Number.parseFloat(getComputedStyle(body).getPropertyValue(BAR)) > 0;
    else if (locked && took && !isWebKit()) {
      const { overflowY } = body.style;
      body.style.overflowY = "scroll";
      // The layout the browser is due to do anyway.
      body.getBoundingClientRect();
      body.style.overflowY = overflowY;
    }
    if (now === locked) return;
    locked = now;
    watch();
  });
  const watch = () => {
    observer.disconnect();
    observer.observe(body, { attributeFilter: [LOCKED] });
    // A ModalPage that opens or closes meanwhile writes the gutter there.
    if (locked) observer.observe(root, { attributeFilter: ["style"] });
  };
  watch();
}
