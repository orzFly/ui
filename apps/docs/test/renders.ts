// Counts what React renders, as its DevTools do: from the hook they leave on the window, which React
// calls after each commit. It looks for the hook once, as react-dom loads, so a test loads this file
// ahead of its imports, in `vi.hoisted`.

interface Fiber {
  tag: number;
  type: unknown;
  flags: number;
  alternate: Fiber | null;
  child: Fiber | null;
  sibling: Fiber | null;
}

/** React's mark for a component that ran in this commit (`PerformedWork`). */
const RAN = 1;
/** Its tags for a function, a class, a `forwardRef` and a `memo`. */
const COMPONENTS = new Set([0, 1, 11, 14, 15]);

let counting: Map<string, number> | null = null;

function nameOf(type: unknown): string {
  const named = type as
    | { displayName?: string; name?: string; render?: unknown; type?: unknown }
    | undefined;
  if (!named) return "?";
  return (
    named.displayName ||
    named.name ||
    (named.render || named.type ? nameOf(named.render ?? named.type) : "?")
  );
}

/** Goes down only where React did: a child kept from the last commit was not looked at. */
function walk(fiber: Fiber, before: Fiber) {
  if (COMPONENTS.has(fiber.tag) && fiber.flags & RAN) {
    const name = nameOf(fiber.type);
    counting?.set(name, (counting.get(name) ?? 0) + 1);
  }
  if (fiber.child === before.child) return;
  for (let child = fiber.child; child !== null; child = child.sibling)
    if (child.alternate !== null) walk(child, child.alternate);
}

Object.assign(globalThis, {
  __REACT_DEVTOOLS_GLOBAL_HOOK__: {
    renderers: new Map(),
    supportsFiber: true,
    inject: () => 1,
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id: number, { current }: { current: Fiber }) {
      if (counting !== null && current.alternate !== null)
        walk(current, current.alternate);
    },
  },
});

/** How often each component already on the page renders again while `act` runs, by its name. */
export async function rendersOf(
  act: () => void | Promise<void>,
): Promise<{ count: number; by: ReadonlyMap<string, number> }> {
  const by = new Map<string, number>();
  counting = by;
  try {
    await act();
  } finally {
    counting = null;
  }
  return { count: [...by.values()].reduce((sum, n) => sum + n, 0), by };
}
