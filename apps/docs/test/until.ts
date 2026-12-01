import { act } from "react";
import { expect } from "vitest";

/**
 * Waits for `found` to hold, a few seconds at most: what a demo fetches, and the renderers it
 * loads, arrive after the first render, and later still on a busy machine. Each wait is inside
 * `act`, so what arrived meanwhile is drawn before the next look.
 */
export async function until(found: () => boolean, what: string) {
  for (let tries = 0; tries < 100 && !found(); tries++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  }
  expect(found(), what).toBe(true);
}
