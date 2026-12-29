/** Writes a property of an element's inline style, and keeps what was there to be put back. */
export type Write = (el: HTMLElement, name: string, value: string) => void;

/** What is written over in inline styles for a while. */
export class WrittenOver {
  #was: [HTMLElement, name: string, value: string][] = [];

  write: Write = (el, name, value) => {
    this.#was.unshift([el, name, el.style.getPropertyValue(name)]);
    el.style.setProperty(name, value);
  };

  /** Puts all of it back. */
  undo(): void {
    for (const [el, name, value] of this.#was.splice(0))
      el.style.setProperty(name, value);
  }
}

/**
 * Has `el` no taller than `most`, and then moves it into `strip` by as little as that takes. It is for a size
 * or a place that is not the library's own to give, so it is the inline style that says it. On its way in `el`
 * is somewhere else for a moment, and `again` is called once it is there.
 */
export function giveWay(
  el: HTMLElement,
  most: number,
  strip: { top: number; foot: number },
  write: Write,
  again: () => void,
): void {
  if (el.offsetHeight > most + 1) write(el, "max-height", `${most}px`);
  if (el.offsetHeight > most + 1) write(el, "min-height", "0");
  const { top, bottom } = el.getBoundingClientRect();
  // Under the foot of it, or, less than nothing, over its top.
  const off = Math.min(top - strip.top, Math.max(0, bottom - strip.foot));
  if (Math.abs(off) <= 1) return;
  const motion = el
    .getAnimations?.()
    .find(({ playState }) => playState === "running");
  if (motion !== undefined) {
    motion.finished.then(again, () => {});
    return;
  }
  const { translate } = getComputedStyle(el);
  const [, x = "0px", y = "0px"] =
    /^(calc\(.*?\)|\S+)(?: (.+))?$/.exec(translate.replace("none", "")) ?? [];
  write(el, "translate", `${x} calc(${y} - ${off}px)`);
}
