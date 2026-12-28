import "#base/sticky-title.css";
import "#look/sticky-title.css";
import { clsx } from "clsx";
import { ArrowUpIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";

import { mergeRefs } from "../lib/utils.ts";
import { partClass, slotOf } from "../names/index.ts";
import { Button } from "./button.tsx";
import { CommandTooltip } from "./toolbar/command.tsx";

/** The line a sticky box stops at, its `top` as the browser works it out, in pixels. */
function stopLine(box: HTMLElement): number {
  const top = Number.parseFloat(getComputedStyle(box).top);
  return Number.isFinite(top) ? top : 0;
}

/**
 * Whether `watch` has scrolled wholly above `box`, which sticks at a line
 * down the window. False until an observer says otherwise, so the server's
 * render and the first frame agree, and always where the browser has no
 * IntersectionObserver.
 */
function useScrolledPast(
  box: React.RefObject<HTMLElement | null>,
  watch: React.RefObject<Element | null>,
): boolean {
  const [past, setPast] = React.useState(false);
  React.useEffect(() => {
    const element = box.current;
    const target = watch.current;
    if (!element || !target || typeof IntersectionObserver === "undefined") {
      return;
    }
    let line = stopLine(element);
    let observer: IntersectionObserver | undefined;
    // A new observer answers once by itself, after a frame's layout: where
    // the box stops by then is read there, and costs no layout of its own.
    const observe = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry) return;
          const now = stopLine(element);
          if (now !== line) {
            // Asked about a line the box has left.
            line = now;
            observe();
            return;
          }
          // Past the box, not only out of sight: below the window is not
          // past it, and in a box that scrolls of its own, the heading
          // leaves sight at that box's edge, not at the window's line.
          setPast(
            !entry.isIntersecting &&
              entry.boundingClientRect.bottom <=
                element.getBoundingClientRect().top + 1,
          );
        },
        { rootMargin: `${-line}px 0px 0px 0px` },
      );
      observer.observe(target);
    };
    observe();
    // The line is the caller's, often worked out from the window (a header
    // sized to the safe area, a breakpoint): a new window may move it.
    const onResize = () => {
      const next = stopLine(element);
      if (next === line) return;
      line = next;
      observe();
    };
    addEventListener("resize", onResize);
    // Nor does it stand still under a header that slides away as the reader
    // scrolls (`belowHeader`): the box is given each step of the slide in its
    // own style, and settles with the header by a transition of its `top`. The
    // heading goes up with the header, past the old line while the box is
    // still above it, and an observer of that line has no more to say (UI-713).
    const steps = new MutationObserver(observe);
    steps.observe(element, { attributeFilter: ["class", "style"] });
    const onSettled = (event: TransitionEvent) => {
      if (event.target === element && event.propertyName === "top") observe();
    };
    element.addEventListener("transitionend", onSettled);
    return () => {
      removeEventListener("resize", onResize);
      element.removeEventListener("transitionend", onSettled);
      steps.disconnect();
      observer?.disconnect();
    };
  }, [box, watch]);
  return past;
}

/**
 * A page's title, held at the top of the box it is placed first in once the
 * page's own heading (`watch`) has scrolled wholly past its `top`. The box is
 * a sticky one of no height, the bar hangs below it, so neither its coming
 * nor its going moves the page; `className` gives the box its `top`, below
 * anything stuck above it, and `barClassName` the bar's inline padding, to
 * stand its words over the column's.
 *
 * The text that runs under the bar fades out in a short stretch below it. In
 * the window's own scroll, hand `ref` to `useScrollInsets` after the header's,
 * and a jump lands clear of both.
 */
function StickyTitle({
  watch,
  barClassName,
  className,
  children,
  ref,
  ...props
}: React.ComponentProps<"div"> & {
  /** The page's own heading: the bar shows once it is wholly above the box's `top`. */
  watch: React.RefObject<Element | null>;
  /** The bar's classes: its inline padding, to line its words up with the column's. */
  barClassName?: string;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  const refs = React.useMemo(() => mergeRefs(box, ref), [ref]);
  const shown = useScrolledPast(box, watch);
  return (
    <div
      ref={refs}
      data-slot={slotOf("sticky-title")}
      data-state={shown ? "shown" : "hidden"}
      className={clsx(partClass("sticky-title"), className)}
      {...props}
    >
      <div
        data-slot={slotOf("sticky-title-bar")}
        inert={!shown}
        className={clsx(partClass("sticky-title-bar"), barClassName)}
      >
        {children}
      </div>
    </div>
  );
}

/** The page's title, cut short where it does not fit. The page already says it, so a screen reader is not told it again. */
function StickyTitleText({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("sticky-title-text")}
      aria-hidden
      className={clsx(partClass("sticky-title-text"), className)}
      {...props}
    />
  );
}

/**
 * The section being read, after a › of its own, in quiet words, cut short
 * first where the bar is short of room. Hidden from a screen reader, as the
 * title is.
 */
function StickyTitleSection({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot={slotOf("sticky-title-section")}
      aria-hidden
      className={clsx(partClass("sticky-title-section"), className)}
      {...props}
    >
      <ChevronRightIcon
        data-slot={slotOf("sticky-title-section-icon")}
        className={partClass("sticky-title-section-icon")}
      />
      <span
        data-slot={slotOf("sticky-title-section-text")}
        className={partClass("sticky-title-section-text")}
      >
        {children}
      </span>
    </span>
  );
}

/** The commands at the bar's end. */
function StickyTitleActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot={slotOf("sticky-title-actions")}
      className={clsx(partClass("sticky-title-actions"), className)}
      {...props}
    />
  );
}

const reducedMotion = () =>
  typeof matchMedia === "function" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Back to the top of the page: a bare icon button, its name in its tooltip. */
function StickyTitleTop({
  label = "Back to the top",
  onClick,
  ...props
}: Omit<
  React.ComponentProps<typeof Button>,
  "children" | "variant" | "size"
> & {
  /** The button's name and its tooltip's words. */
  label?: string;
}) {
  return (
    <CommandTooltip enabled text={label}>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={label}
        data-slot={slotOf("sticky-title-top")}
        onClick={(event) => {
          onClick?.(event);
          if (event.defaultPrevented) return;
          scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
        }}
        {...props}
      >
        <ArrowUpIcon />
      </Button>
    </CommandTooltip>
  );
}

export {
  StickyTitle,
  StickyTitleActions,
  StickyTitleSection,
  StickyTitleText,
  StickyTitleTop,
};
