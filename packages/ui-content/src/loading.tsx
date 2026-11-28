import { Skeleton } from "@orz/ui/components/skeleton";
import { cn } from "@orz/ui/lib/utils";
import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

/**
 * One wait as a reader sees it, across the `ContentLoading`s one `<Content>` draws in turn:
 * fetching a renderer's component, looking a file up, reading its text. Mutable, and touched only
 * in layout effects, so a render never reads it.
 */
type WaitClock = {
  /** The `ContentLoading`s showing now. */
  showing: number;
  /** When the wait the showing ones belong to began, by `performance.now()`. */
  startedAt: number;
  /**
   * The last one just went, in a commit that may yet mount its successor: React runs a commit's
   * unmount cleanups before its new layout effects, all before a microtask can run.
   */
  handingOver: boolean;
};

const WaitClockContext = createContext<WaitClock | null>(null);

/** Gives the `ContentLoading`s below one wait between them; each `<Content>` has one. */
export function WaitClockProvider({ children }: { children: ReactNode }) {
  const [clock] = useState<WaitClock>(() => ({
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
 * What a renderer draws while a file's contents are on their way: three lines of `Skeleton`,
 * fading in only once the wait is long enough to notice.
 *
 * The wait is an animation delay rather than a timer: a load that settles within it unmounts this
 * before it was ever seen, and nothing has to be cleared. Only the opacity moves, so reduced
 * motion has nothing to take away.
 *
 * Inside a `<Content>`, one that takes over from another in the same commit (the registry's wait
 * for a component giving way to the component's own wait for its text) carries on the same wait
 * rather than starting over, so the skeleton fades in once and never blinks out and back.
 */
export function ContentLoading({ className }: { className?: string }) {
  const clock = useContext(WaitClockContext);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (clock === null) return;
    const now = performance.now();
    const element = ref.current;
    if (clock.showing === 0 && !clock.handingOver) {
      clock.startedAt = now;
    } else if (element !== null) {
      // Read from the element rather than repeated here: its class is the one place the delay
      // is written.
      const delay = milliseconds(getComputedStyle(element).animationDelay);
      element.style.animationDelay = `${delay - (now - clock.startedAt)}ms`;
    }
    clock.showing += 1;
    return () => {
      clock.showing -= 1;
      if (clock.showing > 0) return;
      clock.handingOver = true;
      queueMicrotask(() => {
        clock.handingOver = false;
      });
    };
  }, [clock]);
  return (
    <div
      ref={ref}
      data-slot="content-loading"
      aria-hidden
      className={cn(
        "grid animate-in gap-2 fill-mode-backwards py-0.5 delay-500 fade-in",
        className,
      )}
    >
      <Skeleton className="h-3 w-11/12" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-3/5" />
    </div>
  );
}
