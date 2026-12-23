import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render } from "@testing-library/react";
import { Fragment, StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DelayedSkeleton,
  DelayedSkeletonProvider,
  Skeleton,
} from "../src/components/skeleton.tsx";

const read = (path: string) =>
  readFileSync(join(import.meta.dirname, "..", path), "utf8");

const ANIMATE = read("node_modules/tw-animate-css/dist/tw-animate.css");
const REDUCED = (() => {
  const styles = read("tailwind.css");
  return styles.slice(
    styles.indexOf("@media (prefers-reduced-motion: reduce)"),
  );
})();

// The classes a DelayedSkeleton draws with are the @apply list of its part's look.
const LOOK = read("src/css/skeleton.css");

/** The classes `el` draws with: its own, and its part's from the look. */
function drawnClasses(el: HTMLElement): string[] {
  const classes = [...el.classList];
  if (!classes.includes("orz-delayed-skeleton")) return classes;
  const list = /\.orz-delayed-skeleton\s*\{\s*@apply ([^;]+);/.exec(LOOK)?.[1];
  if (list === undefined) throw new Error("skeleton.css: no delayed skeleton");
  return [...list.split(/\s+/), ...classes];
}

function found(pattern: RegExp, text = ANIMATE): string {
  const match = pattern.exec(text)?.[1];
  if (match === undefined) throw new Error(`tw-animate-css: no ${pattern}`);
  return match;
}

function ms(time: string): number {
  const value = Number.parseFloat(time);
  return time.trim().endsWith("ms") ? value : value * 1000;
}

/** Whether the reduced-motion block puts `variable` back to nothing. */
const reducedResets = (variable: string) =>
  new RegExp(`${variable}:\\s*initial`).test(REDUCED);

/**
 * How opaque tw-animate-css's classes on `el` draw it `t` ms after it mounted, as a browser plays
 * them: `animate-in` runs `enter` from `--tw-enter-opacity` (`fade-in`'s) to 1 once its delay
 * (`delay-*`, or a delay written on the element) has passed, and `fill-mode-backwards` holds the
 * start until then. Linear in between, which is enough to tell before, during and after apart.
 * Under reduced motion whatever @orz/ui's tailwind.css puts back to nothing is left out.
 */
function opacityAt(el: HTMLElement, t: number, reduced = false): number {
  const classes = drawnClasses(el);
  if (!classes.includes("animate-in")) return 1;
  expect(found(/@keyframes enter\s*\{\s*from\s*\{\s*opacity:\s*([^;]+);/)).toBe(
    "var(--tw-enter-opacity,1)",
  );
  const fades =
    classes.includes("fade-in") &&
    !(reduced && reducedResets("--tw-enter-opacity"));
  const from = fades
    ? Number(found(/@utility fade-in\{--tw-enter-opacity:\s*([\d.]+);/))
    : 1;
  const step = classes.find((name) => /^delay-\d+$/.test(name));
  const delay =
    reduced && reducedResets("--tw-animation-delay")
      ? 0
      : el.style.animationDelay !== ""
        ? ms(el.style.animationDelay)
        : step === undefined
          ? 0
          : ms(
              found(
                new RegExp(`--animation-delay-${step.slice(6)}:\\s*([^;]+);`),
              ),
            );
  const duration = ms(
    found(
      /--animate-in: enter var\(--tw-animation-duration,var\(--tw-duration,([\d.]+m?s)\)\)/,
    ),
  );
  const backwards =
    classes.includes("fill-mode-backwards") &&
    found(/--animation-fill-mode-backwards:\s*([^;]+);/) === "backwards";
  if (t < delay) return backwards ? from : 1;
  if (t >= delay + duration) return 1;
  return from + ((1 - from) * (t - delay)) / duration;
}

const DURATION = ms(
  found(
    /--animate-in: enter var\(--tw-animation-duration,var\(--tw-duration,([\d.]+m?s)\)\)/,
  ),
);

const drawn = (root: ParentNode, id: string) => {
  const el = root.querySelector<HTMLElement>(`[data-testid=${id}]`);
  if (el === null) throw new Error(`${id} not drawn`);
  return el;
};

describe("DelayedSkeleton", () => {
  it("draws nothing for half a second, then fades in", () => {
    const { container } = render(
      <DelayedSkeleton data-testid="wait">
        <Skeleton className="h-4 w-40" />
      </DelayedSkeleton>,
    );
    const wait = drawn(container, "wait");
    expect(wait.dataset.slot).toBe("delayed-skeleton");
    expect(wait.querySelectorAll("[data-slot=skeleton]")).toHaveLength(1);
    for (const t of [0, 250, 499]) expect(opacityAt(wait, t)).toBe(0);
    const fading = opacityAt(wait, 500 + DURATION / 2);
    expect(fading).toBeGreaterThan(0);
    expect(fading).toBeLessThan(1);
    expect(opacityAt(wait, 500 + DURATION)).toBe(1);
  });

  it("waits and fades the same under reduced motion, as nothing in it moves", () => {
    const { container } = render(<DelayedSkeleton data-testid="wait" />);
    const wait = drawn(container, "wait");
    for (const t of [0, 499, 500 + DURATION / 2, 500 + DURATION]) {
      expect(opacityAt(wait, t, true)).toBe(opacityAt(wait, t));
    }
    expect(
      drawnClasses(wait).filter((name) =>
        /^(slide-in|zoom-in|spin-in|blur-in)/.test(name),
      ),
    ).toEqual([]);
  });

  it("takes the caller's element with asChild, and the caller's ref", () => {
    // Typed as the div it draws without asChild, as every asChild part types it.
    const ref = { current: null as HTMLDivElement | null };
    const { container } = render(
      <table>
        <DelayedSkeleton asChild ref={ref} className="marked">
          <tbody data-testid="rows" />
        </DelayedSkeleton>
      </table>,
    );
    const rows = drawn(container, "rows");
    expect(rows.tagName).toBe("TBODY");
    expect(rows.classList).toContain("marked");
    expect(drawnClasses(rows)).toContain("animate-in");
    expect(ref.current).toBe(rows);
  });

  // StrictMode, in development, unmounts and mounts every effect once more on the spot; what the
  // wait does must not change with it, as a production build never does it.
  describe.each([
    ["in one DelayedSkeletonProvider", Fragment],
    ["in one DelayedSkeletonProvider, under StrictMode", StrictMode],
  ])("%s", (_, wrapper) => {
    // The look's delay, which one that takes over reads from its element: skeleton.css's
    // `delay-500`, as Tailwind compiles it.
    let sheet: HTMLStyleElement;
    let now = 0;
    beforeEach(() => {
      expect(
        drawnClasses(
          Object.assign(document.createElement("div"), {
            className: "orz-delayed-skeleton",
          }),
        ),
      ).toContain("delay-500");
      sheet = document.createElement("style");
      sheet.textContent = `.orz-delayed-skeleton { animation-delay: ${found(/--animation-delay-500:\s*([^;]+);/)}; }`;
      document.head.append(sheet);
      now = 1000;
      vi.spyOn(performance, "now").mockImplementation(() => now);
    });
    afterEach(() => {
      sheet.remove();
      vi.restoreAllMocks();
    });

    /** A place whose skeleton passes from the route to the page, then gives way to the page. */
    function Place({ step }: { step: "route" | "page" | "done" }) {
      return (
        <DelayedSkeletonProvider>
          {step === "done" ? (
            <p>Loaded</p>
          ) : (
            <DelayedSkeleton key={step} data-testid={step}>
              <Skeleton className="h-4" />
            </DelayedSkeleton>
          )}
        </DelayedSkeletonProvider>
      );
    }

    /** A place that draws a second skeleton beside the first, both one wait. */
    function Pair({ second }: { second: boolean }) {
      return (
        <DelayedSkeletonProvider>
          <DelayedSkeleton data-testid="first" />
          {second && <DelayedSkeleton data-testid="second" />}
        </DelayedSkeletonProvider>
      );
    }

    it("carries on the wait when another takes over in the same commit", () => {
      const { container, rerender } = render(<Place step="route" />, {
        wrapper,
      });
      const route = drawn(container, "route");
      expect(opacityAt(route, 499)).toBe(0);
      now = 1300;
      rerender(<Place step="page" />);
      const page = drawn(container, "page");
      expect(page).not.toBe(route);
      // 300ms of the wait are gone already: 200ms to go, not 500ms.
      expect(opacityAt(page, 199)).toBe(0);
      expect(opacityAt(page, 200 + DURATION)).toBe(1);
    });

    it("shows a successor at once when the wait had shown, rather than blinking out", () => {
      const { container, rerender } = render(<Place step="route" />, {
        wrapper,
      });
      now = 1800;
      rerender(<Place step="page" />);
      expect(opacityAt(drawn(container, "page"), 0)).toBe(1);
    });

    it("starts a new wait after something else was drawn in between", async () => {
      const { container, rerender } = render(<Place step="route" />, {
        wrapper,
      });
      now = 1200;
      await act(async () => rerender(<Place step="done" />));
      now = 5000;
      rerender(<Place step="page" />);
      const page = drawn(container, "page");
      expect(page.style.animationDelay).toBe("");
      expect(opacityAt(page, 499)).toBe(0);
    });

    it("writes no delay for a wait that starts afresh", () => {
      const { container } = render(<Place step="route" />, { wrapper });
      expect(drawn(container, "route").style.animationDelay).toBe("");
    });

    it("carries on the wait for one that mounts while another shows", () => {
      const { container, rerender } = render(<Pair second={false} />, {
        wrapper,
      });
      now = 1300;
      rerender(<Pair second />);
      expect(drawn(container, "first").style.animationDelay).toBe("");
      const second = drawn(container, "second");
      expect(opacityAt(second, 199)).toBe(0);
      expect(opacityAt(second, 200 + DURATION)).toBe(1);
    });

    it("keeps one wait for each place outside a provider", () => {
      const { container, rerender } = render(
        <DelayedSkeleton key="route" data-testid="route" />,
        { wrapper },
      );
      now = 1300;
      rerender(<DelayedSkeleton key="page" data-testid="page" />);
      const page = drawn(container, "page");
      expect(page.style.animationDelay).toBe("");
      expect(opacityAt(page, 499)).toBe(0);
    });
  });
});

describe("Skeleton", () => {
  it("is its child with asChild, where a div cannot stand", () => {
    const { container } = render(
      <p>
        <Skeleton asChild className="h-4">
          <span />
        </Skeleton>
      </p>,
    );
    const block = container.querySelector("[data-slot=skeleton]");
    expect(block?.tagName).toBe("SPAN");
    expect(block?.className).toBe("orz-skeleton h-4");
    expect(container.querySelector("div div")).toBeNull();
  });
});
