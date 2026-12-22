import {
  createContext,
  type ReactNode,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

type Wrap = (children: ReactNode) => ReactNode;

/** The `wrap` of an `AttachmentViewerScope` as it stands, and the scope around that one. */
export type ViewerScope = {
  subscribe(listener: () => void): () => void;
  wrap(): Wrap;
  outer: ViewerScope | null;
};

const ViewerScopeContext = createContext<ViewerScope | null>(null);

/**
 * Takes a context into the viewer. The viewer draws where its `AttachmentViewerProvider` stands,
 * so a provider between that and what opens it, one around a comment's text say, is not above
 * what the viewer draws. Such a provider renders its children in this, with a `wrap` that renders
 * the provider again: whatever is opened from below is drawn in it, and in each new `wrap` for as
 * long as it is open.
 *
 * It covers what the opener hands over: every item of `open`, and of `show` the file itself, not
 * the others its `group` pages through, which may come from elsewhere. A comparison is drawn
 * from the elements its page made, and an app that opens the viewer through `state` alone opens
 * from no scope.
 */
export function AttachmentViewerScope({
  wrap,
  children,
}: {
  /** Renders `children` in the provider. Its element's type stays the same, or the item remounts. */
  wrap: (children: ReactNode) => ReactNode;
  children?: ReactNode;
}) {
  const outer = useContext(ViewerScopeContext);
  const [listeners] = useState(() => new Set<() => void>());
  const latest = useRef(wrap);
  useLayoutEffect(() => {
    if (latest.current === wrap) return;
    latest.current = wrap;
    for (const notify of listeners) notify();
  }, [listeners, wrap]);
  const scope = useMemo<ViewerScope>(
    () => ({
      subscribe: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      wrap: () => latest.current,
      outer,
    }),
    [listeners, outer],
  );
  return (
    <ViewerScopeContext.Provider value={scope}>
      {children}
    </ViewerScopeContext.Provider>
  );
}

/** The scope an opener stands in, or null outside any. */
export function useViewerScope(): ViewerScope | null {
  return useContext(ViewerScopeContext);
}

/** `children` in everything `scope` and the scopes around it wrap them in, the nearest innermost. */
export function InViewerScope({
  scope,
  children,
}: {
  scope: ViewerScope;
  children: ReactNode;
}) {
  const wrap = useSyncExternalStore(scope.subscribe, scope.wrap, scope.wrap);
  const inner = wrap(children);
  return scope.outer === null ? (
    inner
  ) : (
    <InViewerScope scope={scope.outer}>{inner}</InViewerScope>
  );
}

/** The scope the viewer was opened from, and the items it is for (`openingKey`). */
export type OpenedFrom = { scope: ViewerScope; keys: readonly string[] };
