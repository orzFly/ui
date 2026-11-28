/** Long enough for one sheet closing and the next opening, which takes a few frames and a microtask. */
const HANDOFF_MS = 500;

let until = Number.NEGATIVE_INFINITY;

/**
 * Says that the sheet about to close hands over to one about to open (the ⋯
 * menu to a `FilterMenu` in it, and back): within the next moment neither
 * plays its motion, so the two read as one sheet changing what it holds.
 */
export function markHandoff(): void {
  until = performance.now() + HANDOFF_MS;
}

/** Whether a sheet opening or closing now is one side of a handover. */
export function inHandoff(): boolean {
  return performance.now() < until;
}
