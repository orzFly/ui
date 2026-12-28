/** How long the page as it was takes to go, in milliseconds. */
const FADE_MS = 150;
/** The longest a change is to wait for the browser to have its picture of the page. */
const PICTURE_MS = 250;
/** How many parts that ease an inherited colour may stand in one another, or it is given up on. */
const DEEPEST = 8;

type Change = () => void;
type Keyframes = PropertyIndexedKeyframes;

/** What the page changes once the browser has its picture of it; null while it is asked for none. */
let asked: Set<Change> | null = null;
/**
 * Whether a picture took longer than that, in a browser that paints one on the page's own thread or
 * on a machine short of time: from then on the page changes at once, rather than late each time.
 */
let isSlow = false;

const pseudoOf = (animation: Animation) =>
  (animation.effect as KeyframeEffect | null)?.pseudoElement ?? "";

/** Whether a transition is on, an app's own included, which a new one would cut short. */
function inTransition(page: HTMLElement): boolean {
  try {
    return page.matches(":active-view-transition");
  } catch {
    // A browser that cannot say.
    return true;
  }
}

function canFade(): boolean {
  const { documentElement, readyState, visibilityState } = document;
  return (
    typeof document.startViewTransition === "function" &&
    !isSlow &&
    // A frame changes at once: the page around it, which changes as well, has it in its picture.
    window.parent === window &&
    readyState === "complete" &&
    visibilityState === "visible" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches &&
    !inTransition(documentElement)
  );
}

/** Sets a property on the element itself, over any stylesheet's, and gives what puts back its own. */
function put(
  element: Element & ElementCSSInlineStyle,
  name: string,
  value: string,
): () => void {
  const { style } = element;
  const own = style.getPropertyValue(name);
  const priority = style.getPropertyPriority(name);
  style.setProperty(name, value, "important");
  return () => {
    // Set since, for a transition of the app's that comes in between.
    if (style.getPropertyValue(name) !== value) return;
    if (own) style.setProperty(name, own, priority);
    else style.removeProperty(name);
    if (element.getAttribute("style") === "") element.removeAttribute("style");
  };
}

/** Adds `part` and what is below it to `found`, as far as each has a name for transitions. */
function named(part: Element, found: Element[]): Element[] {
  const style = getComputedStyle(part);
  if (style.viewTransitionName !== "none") found.push(part);
  let below = part.firstElementChild;
  // What is not drawn is in no picture, and its styles would be worked out for this alone. A name
  // in a shadow root is in no transition of the page's.
  if (below === null || style.display === "none") return found;
  for (; below; below = below.nextElementSibling) named(below, found);
  return found;
}

/**
 * Takes from the page's parts the names the app gives them for transitions of its own, and gives
 * what hands them back. A part with a name is lifted out of the page for as long as any transition
 * takes, over the menu or the dialog that lies on it; without one it is in the page's picture, and
 * goes with it.
 */
function withoutNames(body: HTMLElement): () => void {
  // The names hold inside the body alone, which costs nothing: it is no style its parts inherit.
  if (CSS.supports("view-transition-scope", "all"))
    return put(body, "view-transition-scope", "all");
  const undo = named(body, []).flatMap((part) => {
    const own = part as Element & ElementCSSInlineStyle;
    return [
      put(own, "view-transition-name", "none"),
      // A name makes a layer of its part, which what is stacked in it has to stay in.
      put(own, "isolation", "isolate"),
    ];
  });
  return () => {
    for (const each of undo) each();
  };
}

/**
 * Fades the page over to what `change` makes of it: the browser takes a picture of the page as it
 * is and lays it over the page, `change` runs under it, a frame or two from now, and the picture
 * goes. True where `change` is left to that; false where it is for the caller to make, at once.
 *
 * Only a change of the whole page, `<html>`, starts one, for the page stands still while the
 * picture is taken. A part with a theme of its own changes along with the page while one is asked
 * for, or it would be ahead of it by all the time the page takes to be drawn anew.
 */
export function fadeOver(root: HTMLElement, change: Change): boolean {
  if (root.ownerDocument !== document) return false;
  if (asked !== null) {
    asked.add(change);
    return true;
  }
  const page = document.documentElement;
  if (root !== page || !canFade()) return false;

  const changes = new Set([change]);
  asked = changes;
  const nameAgain = withoutNames(document.body);
  const since = performance.now();
  // The new page is kept out of the transition: a browser gives what is in one no press, no wheel
  // and no hover. So it lies live under the old one's picture, which alone fades. Nothing is in
  // reach before the picture lies there, so the change, which takes long, waits for that.
  let rootAgain = () => {};
  const transition = document.startViewTransition(() => {
    rootAgain = put(page, "view-transition-name", "none");
  });
  // A window that draws no frame, as one another covers may, never has its picture taken.
  const late = setTimeout(() => transition.skipTransition(), PICTURE_MS);
  const make = () => {
    clearTimeout(late);
    nameAgain();
    asked = null;
    isSlow = performance.now() - since > PICTURE_MS;
    for (const each of changes) {
      try {
        each();
      } catch (error) {
        // A subscriber's. Thrown from here it would keep the others from their change, and leave
        // the picture standing over the page.
        reportError(error);
      }
    }
  };

  let held: Animation[] = [];
  transition.ready.then(() => {
    const parts = document
      .getAnimations()
      .filter((each) => pseudoOf(each).startsWith("::view-transition"));
    // One whose name was out of reach: a `::before`'s, or given since.
    if (parts.some((each) => !pseudoOf(each).endsWith("(root)"))) {
      transition.skipTransition();
      make();
      return;
    }
    // In place of the browser's, or of what the app's stylesheet has for its own transitions. As
    // animations made here, they need no rule, which would be in the way of those.
    for (const each of parts) each.cancel();
    held = [
      animate(page, "::view-transition", { pointerEvents: ["none", "none"] }),
      animate(page, "::view-transition-old(root)", { opacity: [1, 0] }),
    ];
    for (const each of held) each.pause();
    make();
    for (const each of held) each.play();
  }, make);
  const over = () => {
    // Filled, they would stay with the page, and be taken for parts of the next one.
    for (const each of held) each.cancel();
    rootAgain();
  };
  transition.finished.then(over, over);
  return true;
}

/**
 * Quickest half way, where dark words over light ones are hard to read. `both`, as the browser
 * takes a frame to clear the picture away once it has gone.
 */
const animate = (page: HTMLElement, pseudoElement: string, to: Keyframes) =>
  page.animate(to, {
    duration: FADE_MS,
    easing: "ease-in-out",
    fill: "both",
    pseudoElement,
  });

/**
 * Makes `change` with none of the transitions it sets off below `roots`: each control would ease
 * its own colours, over a ground that has changed already. What moves for another reason goes on.
 */
export function atOnce(roots: readonly HTMLElement[], change: Change): void {
  const moving = () =>
    roots.flatMap((root) => root.getAnimations?.({ subtree: true }) ?? []);
  const before = new Set(moving());
  change();
  // Again while there are any: a part that eases a colour it inherits sets out only once the one
  // around it has got there.
  for (let round = 0; round < DEEPEST; round++) {
    // By its shape, as one in another window is no `CSSTransition` of this one's.
    const started = moving().filter(
      (each) => "transitionProperty" in each && !before.has(each),
    );
    if (started.length === 0) return;
    for (const each of started) each.finish();
  }
}
