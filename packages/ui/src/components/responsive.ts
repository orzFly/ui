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

export { BREAKPOINTS, type PaneBreakpoint, type PaneResponsive, steps };
