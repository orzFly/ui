type PaneBreakpoint = "initial" | "sm" | "md" | "lg" | "xl";

/**
 * One value, or the value from each breakpoint up, as
 * `{ initial: "bottom", md: "end" }`: a pane's place moves as the layout
 * puts its panes side by side.
 */
type PaneResponsive<T> = T | Partial<Record<PaneBreakpoint, T>>;

const BREAKPOINTS: readonly PaneBreakpoint[] = [
  "initial",
  "sm",
  "md",
  "lg",
  "xl",
];

/** Each breakpoint a value is given at, smallest first. */
function steps<T extends string>(
  value: PaneResponsive<T>,
): [PaneBreakpoint, T][] {
  if (typeof value === "string") return [["initial", value]];
  return BREAKPOINTS.flatMap((at) => {
    const each = value[at];
    return each === undefined ? [] : [[at, each] as [PaneBreakpoint, T]];
  });
}

/**
 * Whether what a row opens stands beside the list or the table the row is in: always, or from a
 * breakpoint up, where the two are panes side by side there and one at a time below it.
 */
type Beside = boolean | Exclude<PaneBreakpoint, "initial">;

/** The contract's value of `beside`, none where nothing stands there. */
function besideFrom(beside: Beside) {
  return beside === true ? "always" : beside || undefined;
}

export {
  type Beside,
  BREAKPOINTS,
  besideFrom,
  type PaneBreakpoint,
  type PaneResponsive,
  steps,
};
