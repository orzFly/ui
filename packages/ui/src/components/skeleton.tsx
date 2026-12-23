import "#base/skeleton.css";
import "#look/skeleton.css";
import { clsx } from "clsx";
import { Slot } from "radix-ui";
import * as React from "react";
import { mergeRefs } from "../lib/utils.ts";
import { partClass, slotOf } from "../names/index.ts";

/** With `asChild` the child is the block, such as a `span` where a `div` cannot stand. */
function Skeleton({
  className,
  asChild = false,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      data-slot={slotOf("skeleton")}
      className={clsx(partClass("skeleton"), className)}
      {...props}
    />
  );
}

/**
 * One wait as a reader sees it, across the `DelayedSkeleton`s one provider draws in turn. Mutable,
 * and touched only in layout effects, so a render never reads it.
 */
type WaitClock = {
  /** The `DelayedSkeleton`s showing now. */
  showing: number;
  /** When the wait the showing ones belong to began, by `performance.now()`. */
  startedAt: number;
  /**
   * The last one just went, in a commit that may yet mount its successor: React runs a commit's
   * unmount cleanups before its new layout effects, all before a microtask can run.
   */
  handingOver: boolean;
};

const WaitClockContext = React.createContext<WaitClock | null>(null);

/**
 * Makes the `DelayedSkeleton`s inside one wait between them, for a place whose placeholder passes
 * from one owner to the next: a route's skeleton that the page's own replaces once the page has
 * mounted, or a file's card whose renderer arrives before its text. One mounting while another
 * inside shows, or in the same commit that unmounted the last, carries on that wait, so the
 * skeleton fades in once and never blinks out and back. One mounting after the place showed
 * something else starts a new wait.
 */
function DelayedSkeletonProvider({ children }: { children: React.ReactNode }) {
  const [clock] = React.useState<WaitClock>(() => ({
    showing: 0,
    startedAt: 0,
    handingOver: false,
  }));
  return (
    <WaitClockContext.Provider value={clock}>
      {children}
    </WaitClockContext.Provider>
  );
}

function milliseconds(time: string): number {
  const first = time.split(",")[0]?.trim() ?? "";
  const value = Number.parseFloat(first);
  if (Number.isNaN(value)) return 0;
  return first.endsWith("ms") ? value : value * 1000;
}

/**
 * Skeletons that wait to be seen: a wait that ends within half a second shows nothing, and a
 * longer one fades them in. Lay out the `Skeleton`s it holds in the shape of what is coming, as
 * its children; the box holds their place from the start, so nothing moves when they appear.
 * With `asChild` the child is the box, a list's or a table body's own element.
 *
 * The wait is an animation delay rather than a timer: a load that settles within it unmounts this
 * before it was ever seen, nothing has to be cleared, and a page rendered on the server waits the
 * same before any script runs. Only the opacity moves, so reduced motion keeps the wait and the
 * fade. Inside a `DelayedSkeletonProvider`, one that takes over from another carries on its wait.
 */
function DelayedSkeleton({
  className,
  asChild = false,
  ref,
  ...props
}: React.ComponentProps<"div"> & { asChild?: boolean }) {
  const clock = React.useContext(WaitClockContext);
  const own = React.useRef<HTMLDivElement>(null);
  // Its own cleanup ran in this same task. StrictMode, in development, takes the effect down and
  // runs it again at once on the same mounted skeleton, which is no takeover: deciding afresh, a
  // new wait would read as carrying on its own, and one that took over would read back the delay
  // it had just written and take the time gone off it a second time.
  const leaving = React.useRef(false);
  React.useLayoutEffect(() => {
    if (clock === null) return;
    const resumed = leaving.current;
    leaving.current = false;
    const now = performance.now();
    const element = own.current;
    if (!resumed && clock.showing === 0 && !clock.handingOver) {
      clock.startedAt = now;
    } else if (!resumed && element !== null) {
      // Read from the element rather than repeated here: its class is the one place the delay
      // is written.
      const delay = milliseconds(getComputedStyle(element).animationDelay);
      element.style.animationDelay = `${delay - (now - clock.startedAt)}ms`;
    }
    clock.showing += 1;
    return () => {
      clock.showing -= 1;
      leaving.current = true;
      queueMicrotask(() => {
        leaving.current = false;
      });
      if (clock.showing > 0) return;
      clock.handingOver = true;
      queueMicrotask(() => {
        clock.handingOver = false;
      });
    };
  }, [clock]);
  const merged = React.useMemo(() => mergeRefs(own, ref), [ref]);
  const Comp = asChild ? Slot.Root : "div";
  return (
    <Comp
      ref={merged}
      data-slot={slotOf("delayed-skeleton")}
      className={clsx(partClass("delayed-skeleton"), className)}
      {...props}
    />
  );
}

export { DelayedSkeleton, DelayedSkeletonProvider, Skeleton };
