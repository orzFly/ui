/**
 * happy-dom's ResizeObserver never calls back, so a held landing can
 * only be watched through one the test fires by hand.
 */
export class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  private readonly callback: ResizeObserverCallback;
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback;
    FakeResizeObserver.instances.push(this);
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    this.observed = [];
  }
  /** `entries` name the targets that resized; most callers read none. */
  fire(entries: Pick<ResizeObserverEntry, "target">[] = []) {
    // The real one never fires past disconnect(), until it observes again.
    if (this.observed.length === 0) return;
    this.callback(
      entries as ResizeObserverEntry[],
      this as unknown as ResizeObserver,
    );
  }
}

/** Every resize of the page that a live hold would hear. */
export function resizePage(): void {
  for (const observer of FakeResizeObserver.instances) {
    if (observer.observed.includes(document.body)) observer.fire();
  }
}
