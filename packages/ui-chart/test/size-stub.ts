// happy-dom lays nothing out: every box is 0 × 0 and ResizeObserver never reports, so recharts,
// which draws only once it has measured its box, would draw nothing. Every element measures
// 400 × 160 here, and an observer reports that size as soon as it watches.
export const WIDTH = 400;
export const HEIGHT = 160;

if (typeof window !== "undefined") {
  const size = { width: WIDTH, height: HEIGHT };

  class SizedResizeObserver {
    readonly #callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.#callback = callback;
    }
    observe(target: Element) {
      const box = [{ inlineSize: WIDTH, blockSize: HEIGHT }];
      this.#callback(
        [
          {
            target,
            contentRect: DOMRectReadOnly.fromRect(size),
            borderBoxSize: box,
            contentBoxSize: box,
            devicePixelContentBoxSize: box,
          } as ResizeObserverEntry,
        ],
        this as unknown as ResizeObserver,
      );
    }
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = SizedResizeObserver;

  const proto = HTMLElement.prototype;
  proto.getBoundingClientRect = () => DOMRect.fromRect(size);
  for (const [key, value] of [
    ["clientWidth", WIDTH],
    ["clientHeight", HEIGHT],
    ["offsetWidth", WIDTH],
    ["offsetHeight", HEIGHT],
  ] as const) {
    Object.defineProperty(proto, key, { configurable: true, get: () => value });
  }
}
