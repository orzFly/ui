import "#base/content.css";
import "#look/content.css";
import { LoadFailure } from "@orz/ui/components/load-failure";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import {
  type ComponentType,
  memo,
  Suspense,
  use,
  useEffect,
  useReducer,
  useState,
  useSyncExternalStore,
} from "react";
import { ContentFallback } from "./fallback.tsx";
import { downloadUrlOf } from "./file-url.ts";
import { ContentLoading } from "./loading.tsx";
import { partClass } from "./names.ts";
import type { ContentRenderer, ContentRendererProps } from "./types.ts";

type LazyRenderer = Extract<
  ContentRenderer,
  { loadComponent: () => Promise<unknown> }
>;

type Result =
  | { status: "loaded"; Component: ComponentType<ContentRendererProps> }
  | { status: "failed"; error: Error };

/**
 * One fetch of a renderer's component. It never rejects: a failure is a result to draw, and never
 * travels through a render as a thrown error, so an error the component itself throws still
 * reaches the app's error boundary as one. Once settled it carries its result in `status` and
 * `value`, the fields `use()` reads, so `use()` returns it in the same render rather than
 * suspending once more on a promise that has already settled.
 */
type Entry = Promise<Result> &
  (
    | { status?: undefined; value?: undefined }
    | { status: "fulfilled"; value: Result }
  );

const entries = new WeakMap<ContentRenderer, Entry>();

const suspendedOn = new WeakSet<Entry>();

// Carries the fields use() reads, so use() returns at once rather than suspending for a tick.
const SETTLED = Object.assign(Promise.resolve(), {
  status: "fulfilled" as const,
  value: undefined,
});

function asError(cause: unknown): Error {
  return cause instanceof Error ? cause : new Error(String(cause));
}

function load(renderer: LazyRenderer): Entry {
  let fetched: Promise<ComponentType<ContentRendererProps>>;
  try {
    fetched = Promise.resolve(renderer.loadComponent());
  } catch (cause) {
    fetched = Promise.reject(cause);
  }
  const settle = (result: Result): Result => {
    entry.status = "fulfilled";
    entry.value = result;
    return result;
  };
  const entry: Entry = fetched.then(
    (Component) => settle({ status: "loaded", Component }),
    (cause) => settle({ status: "failed", error: asError(cause) }),
  );
  entries.set(renderer, entry);
  return entry;
}

/** The fetch to wait on: the one under way or done, or a new one in place of a failed one. */
function entryFor(renderer: LazyRenderer): Entry {
  const entry = entries.get(renderer);
  if (entry !== undefined && entry.value?.status !== "failed") return entry;
  return load(renderer);
}

/**
 * Fetches the components of these renderers now, for a server render with `renderToString`, a
 * test that reads the view at once, or an app that fetches ahead. Resolves once every one has
 * arrived or failed; never rejects. A renderer whose component arrived draws at once from then
 * on; one whose fetch failed is fetched again when it next draws. Renderers with a `Component`
 * are skipped.
 */
export async function preloadRenderers(
  renderers: readonly ContentRenderer[],
): Promise<void> {
  await Promise.all(
    renderers.flatMap((renderer) =>
      renderer.loadComponent === undefined ? [] : [entryFor(renderer)],
    ),
  );
}

type StepProps = ContentRendererProps & { renderer: LazyRenderer };

function Waiting({ renderer, placement, className }: StepProps) {
  // A paragraph has no room for a block of skeleton lines.
  if (placement === "document" && renderer.display === "inline") return null;
  return <ContentLoading className={className} />;
}

const MESSAGE = "Couldn't load the preview.";

function Failed({
  renderer,
  source,
  placement,
  className,
  error,
  retrying,
  onRetry,
}: StepProps & { error: Error; retrying: boolean; onRetry: () => void }) {
  if (placement === "viewer") {
    return (
      <div
        data-slot={slotOf("content-failure")}
        className={clsx(partClass("content-failure", { placement }), className)}
      >
        <LoadFailure
          orientation="vertical"
          message={MESSAGE}
          detail={error.message}
          onRetry={onRetry}
          retrying={retrying}
        />
        {/* With nothing to download it is only the file's name, which the viewer's title already shows. */}
        {source.kind === "file" &&
        downloadUrlOf(source) === undefined ? null : (
          <ContentFallback source={source} placement={placement} />
        )}
      </div>
    );
  }
  if (renderer.display === "inline") {
    return (
      <ContentFallback
        source={source}
        placement={placement}
        className={className}
      />
    );
  }
  return (
    <div
      data-slot={slotOf("content-failure")}
      className={clsx(partClass("content-failure", { placement }), className)}
    >
      <LoadFailure
        size="xs"
        message={MESSAGE}
        detail={error.message}
        onRetry={onRetry}
        retrying={retrying}
      />
      <ContentFallback source={source} placement={placement} />
    </div>
  );
}

const subscribeToNothing = () => () => {};

/**
 * Whether this render is in a browser and not hydrating: the server's snapshot is used on the
 * server and while hydrating, and the client's from then on.
 */
function useRendersDirectly(): boolean {
  return useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
}

function LazyView({ renderer, ...props }: StepProps) {
  // In a browser, suspending would hold the swap back behind React's reveal throttle, so a view
  // that mounts there waits in state instead. One that mounts on the server or while hydrating
  // suspends: a server render that waits (`prerender`, the streaming renders) puts the view in
  // its HTML, and hydration keeps that HTML until the view arrives. Chosen once, at mount, for
  // the use() below.
  const direct = useRendersDirectly();
  const [suspends] = useState(!direct);
  const [entry, setEntry] = useState(() => entryFor(renderer));
  // HACK: a boundary that gives up hydrating for an update mounts a new view where the hydrating
  // one suspended in use(), and React's development check takes the two for one. A view that
  // mounts while that fetch is pending may be the new one, so it calls use() too, on SETTLED.
  const [followsSuspended] = useState(
    () => direct && entry.value === undefined && suspendedOn.has(entry),
  );
  const [retrying, setRetrying] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  const value = entry.value;
  const waiting = !suspends && value === undefined;
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    void entry.then(() => {
      if (live) rerender();
    });
    return () => {
      live = false;
    };
  }, [entry, waiting]);

  const retry = () => {
    setRetrying(true);
    const next = entryFor(renderer);
    void next.then(() => {
      setEntry(next);
      setRetrying(false);
    });
  };
  const draw = (result: Result) =>
    result.status === "loaded" ? (
      <result.Component {...props} />
    ) : (
      <Failed
        renderer={renderer}
        {...props}
        error={result.error}
        retrying={retrying}
        onRetry={retry}
      />
    );
  // A view that suspends calls use() on every render, those after its result arrived included:
  // React's development build reports a place in the tree that suspended in use() and later
  // finished a render without calling it. One that waits calls it only for that check: a test's
  // synchronous act() stops flushing after a render that called use(), settled or not, and so
  // would leave a dialog around the view unopened.
  if (suspends) {
    if (value === undefined) suspendedOn.add(entry);
    return draw(use(entry));
  }
  if (followsSuspended) use(SETTLED);
  if (value === undefined) return <Waiting renderer={renderer} {...props} />;
  return draw(value);
}

function sameFields(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && Object.is(a[key], b[key]))
  );
}

function sameStep(
  { source: a, ...restA }: StepProps,
  { source: b, ...restB }: StepProps,
): boolean {
  return sameFields(restA, restB) && sameFields(a, b);
}

/**
 * Draws a renderer that has a `loadComponent`. The tree is the same whether it waits, suspends
 * or has the component, so neither the wait ending nor hydration ending remounts the view.
 *
 * Memoised, the source compared field by field: a boundary still hydrating gives the server's
 * HTML up for any update that reaches it, and a view that mounts in a browser waits in state, so
 * a host that renders again right after hydrating, rebuilding the same source, would swap each
 * view whose component is still on its way for the wait.
 */
export const LazyStep = memo(function LazyStep(props: StepProps) {
  return (
    <Suspense fallback={<Waiting {...props} />}>
      <LazyView {...props} />
    </Suspense>
  );
}, sameStep);
