import type { Skin } from "@orz/themes";

/** Told once a stylesheet it asked for is on the page, or did not come. */
type OnSettled = (href: string, ok: boolean) => void;

// The page's `<link>`s say which skins it has: every store shares them, and so does the paint
// guard, which adds one before any store is there. Here is only who waits for those on their way.
const waiting = new WeakMap<HTMLLinkElement, Set<OnSettled>>();

const links = () =>
  document.querySelectorAll<HTMLLinkElement>("link[data-orz-skin]");

function linkTo(href: string): HTMLLinkElement | undefined {
  const { href: address } = new URL(href, document.baseURI);
  return [...links()].find((link) => link.href === address);
}

function isLoaded(link: HTMLLinkElement): boolean {
  // Firefox has a `sheet` from the start, and throws on its rules until they are all here; one of
  // another origin throws a SecurityError once it is here.
  try {
    return link.sheet !== null && link.sheet.cssRules !== null;
  } catch (error) {
    return (error as Error).name === "SecurityError";
  }
}

/** Whether the page has the skin's stylesheet, so a root may wear it. */
export function hasSkin({ href }: Skin): boolean {
  if (href === undefined) return true;
  const link = linkTo(href);
  return link !== undefined && isLoaded(link);
}

/**
 * Loads a skin's stylesheet, once for the page however many ask. One that did not come is taken
 * out again, so the next to ask starts afresh. A skin's older address goes once its new one is here.
 */
export function loadSkin(skin: Skin, onSettled?: OnSettled): void {
  const { name, href } = skin;
  if (href === undefined || hasSkin(skin)) return;
  let link = linkTo(href);
  let told = link && waiting.get(link);
  if (told === undefined) {
    told = new Set();
    const isNew = link === undefined;
    link ??= document.createElement("link");
    watch(link, name, href, told);
    if (isNew) {
      link.rel = "stylesheet";
      link.setAttribute("data-orz-skin", name);
      link.href = href;
      // Ahead of every store's rule, which has to stay the last word on the tokens.
      const rule = document.head.querySelector("style[data-orz-theme]");
      if (rule) rule.before(link);
      else document.head.append(link);
    }
  }
  if (onSettled) told.add(onSettled);
}

function watch(
  link: HTMLLinkElement,
  name: string,
  href: string,
  told: Set<OnSettled>,
) {
  waiting.set(link, told);
  const settle = (ok: boolean) => {
    if (!waiting.delete(link)) return;
    if (ok) {
      for (const other of links())
        if (other !== link && other.getAttribute("data-orz-skin") === name)
          other.remove();
    } else {
      link.remove();
      console.warn(
        `orz: the stylesheet of the skin "${name}" did not load (${href}); its theme shows the default look`,
      );
    }
    for (const tell of told) tell(href, ok);
  };
  link.addEventListener("load", () => settle(true));
  link.addEventListener("error", () => settle(false));
}
