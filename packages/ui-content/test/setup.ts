// A test that runs in node (entry-chunk.test.ts, which bundles) has no window to fix.
if (typeof window !== "undefined") {
  // happy-dom's WheelEvent extends UIEvent rather than MouseEvent, so a wheel
  // fired at a point reads clientX and clientY as undefined, and the viewer
  // zooms about NaN while the zoom itself still looks right. This one carries
  // what the DOM's does.
  class WheelEvent extends window.MouseEvent {
    static readonly DOM_DELTA_PIXEL = 0;
    static readonly DOM_DELTA_LINE = 1;
    static readonly DOM_DELTA_PAGE = 2;
    readonly deltaX: number;
    readonly deltaY: number;
    readonly deltaZ: number;
    readonly deltaMode: number;

    constructor(type: string, init: WheelEventInit = {}) {
      super(type, init);
      this.deltaX = init.deltaX ?? 0;
      this.deltaY = init.deltaY ?? 0;
      this.deltaZ = init.deltaZ ?? 0;
      this.deltaMode = init.deltaMode ?? 0;
    }
  }

  Object.defineProperty(window, "WheelEvent", {
    value: WheelEvent,
    configurable: true,
    writable: true,
  });
}
