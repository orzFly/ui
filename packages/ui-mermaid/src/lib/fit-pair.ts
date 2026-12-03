import {
  type DiagramOptions,
  type DiagramResult,
  renderLoaded,
  renderTurnedLoaded,
} from "../render.ts";

export type DiagramPair = { before: DiagramResult; after: DiagramResult };

/** One version laid out within the width as pele would, and as it would without turning it. */
type Ways = { free: DiagramResult; across: DiagramResult };

/**
 * Two versions of a diagram laid out again within one `maxWidth`, so they compare as one layout.
 * pele turns a left-to-right diagram top to bottom when it cannot fit across, and of two versions
 * it may turn the wider alone: then the other is turned too, or, for a type whose direction
 * cannot be set, neither is. Null until the engine and their types are in.
 */
export function fitPair(
  before: string,
  after: string,
  options: DiagramOptions & { maxWidth: number },
): DiagramPair | null {
  const ways = (source: string): Ways | null => {
    const free = renderLoaded(source, options);
    const across = renderLoaded(source, { ...options, turn: false });
    return free === null || across === null ? null : { free, across };
  };
  const old = ways(before);
  const next = ways(after);
  if (old === null || next === null) return null;
  const oldTurned = turned(old);
  if (oldTurned === turned(next)) return { before: old.free, after: next.free };
  const along = renderTurnedLoaded(oldTurned ? after : before, options);
  if (along?.ok !== true) return { before: old.across, after: next.across };
  return oldTurned
    ? { before: old.free, after: along }
    : { before: along, after: next.free };
}

// A layout pele left as it was is the same size whether or not it could have
// turned it.
function turned({ free, across }: Ways): boolean {
  return (
    free.ok &&
    across.ok &&
    (free.width !== across.width || free.height !== across.height)
  );
}
