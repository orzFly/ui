import { useState, useSyncExternalStore } from "react";

// Storybook's a11y check (axe's color-contrast) runs over whatever a story
// shows when it renders, which for a long file is its stand-in: it held the
// tab 51 ms over 500 lines, 4 s over 10,000, and past a minute over the
// CodeWorkerProvider story's 45,000 (UI-134).
/** How many lines of a text in a box that caps its height are drawn before pierre draws it. */
export const STAND_IN_LINES = 500;

const never = () => () => {};

/** Whether this was written by a server: true there, and for good in what hydrates it. */
export function useServed(): boolean {
  const hydrating = useSyncExternalStore(
    never,
    () => false,
    () => true,
  );
  const [served] = useState(hydrating);
  return served;
}
