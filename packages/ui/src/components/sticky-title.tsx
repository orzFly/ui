import { ArrowUpIcon, ChevronRightIcon } from "lucide-react";
import * as React from "react";

import { cn, mergeRefs } from "../lib/utils.ts";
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
    const observe = () => {
      observer?.disconnect();
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry) return;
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
    return () => {
      removeEventListener("resize", onResize);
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
  // The bar reads the state by the title's slot, never `group-…/sticky-title:`, whose
  // `.part:is(… *)` restyled everything under any element whose `data-state` changed.
  return (
    <div
      ref={refs}
      data-slot="sticky-title"
      data-state={shown ? "shown" : "hidden"}
      className={cn("group/sticky-title sticky top-0 z-30 h-0", className)}
      {...props}
    >
      {/* The ground of the surface it is placed on, which a document hands down
          (under raymond the window colour, as its well is). Under raymond it
          stands on a shadow line and comes and goes at once, as nothing slides
          in Windows 2000. */}
      <div
        data-slot="sticky-title-bar"
        inert={!shown}
        className={cn(
          "absolute inset-x-0 top-0 flex items-center gap-1.5 border-b border-border/60 bg-background py-2 text-ui transition-[opacity,translate,visibility] duration-150 ease-out [:where([data-slot=sticky-title])[data-state=hidden]_&]:invisible [:where([data-slot=sticky-title])[data-state=hidden]_&]:-translate-y-1 [:where([data-slot=sticky-title])[data-state=hidden]_&]:opacity-0 motion-reduce:transition-none raymond:border-(--3d-shadow) raymond:transition-none",
          barClassName,
        )}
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
      data-slot="sticky-title-text"
      aria-hidden
      className={cn("min-w-0 truncate font-semibold", className)}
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
      data-slot="sticky-title-section"
      aria-hidden
      className={cn(
        "flex min-w-0 shrink-[100] items-center gap-1.5 overflow-hidden text-muted-foreground",
        className,
      )}
      {...props}
    >
      <ChevronRightIcon className="size-3.5 shrink-0" />
      <span className="truncate">{children}</span>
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
      data-slot="sticky-title-actions"
      className={cn("ml-auto flex shrink-0 items-center gap-1", className)}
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
        data-slot="sticky-title-top"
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
