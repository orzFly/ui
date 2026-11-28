import { LoadFailure } from "@orz/ui/components/load-failure";
import { cn } from "@orz/ui/lib/utils";
import {
  type ComponentType,
  Suspense,
  use,
  useEffect,
  useReducer,
  useState,
  useSyncExternalStore,
} from "react";
import { ContentFallback } from "./fallback.tsx";
import { ContentLoading } from "./loading.tsx";
import type { ContentRenderer, ContentRendererProps } from "./types.ts";

type LazyRenderer = Extract<
  ContentRenderer,
  { loadComponent: () => Promise<unknown> }
>;

type Result =
  | { status: "loaded"; Component: ComponentType<ContentRendererProps> }
  | { status: "failed"; error: Error };

/**
 * One fetch of a renderer's component. `promise` never rejects: a failure is a result to draw,
 * and never travels through a render as a thrown error, so an error the component itself throws
 * still reaches the app's error boundary as one.
 */
type Entry = { promise: Promise<Result>; result?: Result };

const entries = new WeakMap<ContentRenderer, Entry>();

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
  const entry: Entry = {
    promise: fetched.then(
      (Component): Result => {
        entry.result = { status: "loaded", Component };
        return entry.result;
      },
      (cause): Result => {
        entry.result = { status: "failed", error: asError(cause) };
        return entry.result;
      },
    ),
  };
  entries.set(renderer, entry);
  return entry;
}

/** The fetch to wait on: the one under way or done, or a new one in place of a failed one. */
function entryFor(renderer: LazyRenderer): Entry {
  const entry = entries.get(renderer);
  if (entry !== undefined && entry.result?.status !== "failed") return entry;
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
      renderer.loadComponent === undefined ? [] : [entryFor(renderer).promise],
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
        className={cn(
          "grid h-full content-center justify-items-center gap-3 p-4",
          className,
        )}
      >
        <LoadFailure
          orientation="vertical"
          message={MESSAGE}
          detail={error.message}
          onRetry={onRetry}
          retrying={retrying}
        />
        {/* Without a url it is only the file's name, which the viewer's title already shows. */}
        {source.kind === "file" && source.url === undefined ? null : (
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
    <div className={cn("grid gap-1.5", className)}>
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
  const [entry, setEntry] = useState(() => entryFor(renderer));
  const [retrying, setRetrying] = useState(false);
  const [, rerender] = useReducer((count: number) => count + 1, 0);
  // In a browser, suspending would hold the swap back behind React's reveal throttle, so a fresh
  // mount there waits in state instead. On the server and while hydrating it suspends: a server
  // render that waits (`prerender`, the streaming renders) puts the view in its HTML, and
  // hydration keeps that HTML until the view arrives.
  const direct = useRendersDirectly();
  const waiting = entry.result === undefined && direct;
  useEffect(() => {
    if (!waiting) return;
    let live = true;
    void entry.promise.then(() => {
      if (live) rerender();
    });
    return () => {
      live = false;
    };
  }, [entry, waiting]);

  if (waiting) return <Waiting renderer={renderer} {...props} />;
  const result = entry.result ?? use(entry.promise);
  if (result.status === "loaded") return <result.Component {...props} />;
  const retry = () => {
    setRetrying(true);
    const next = entryFor(renderer);
    void next.promise.then(() => {
      setEntry(next);
      setRetrying(false);
    });
  };
  return (
    <Failed
      renderer={renderer}
      {...props}
      error={result.error}
      retrying={retrying}
      onRetry={retry}
    />
  );
}

/**
 * Draws a renderer that has a `loadComponent`. The tree is the same whether it waits, suspends
 * or has the component, so neither the wait ending nor hydration ending remounts the view.
 */
export function LazyStep(props: StepProps) {
  return (
    <Suspense fallback={<Waiting {...props} />}>
      <LazyView {...props} />
    </Suspense>
  );
}
