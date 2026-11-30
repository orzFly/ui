import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { cn } from "@orz/ui/lib/utils";

/**
 * What a renderer draws while a file's contents are on their way: three lines of `Skeleton` in a
 * `DelayedSkeleton`, fading in only once the wait is long enough to notice.
 *
 * Each `<Content>` is a `DelayedSkeletonProvider`, so one that takes over from another in the
 * same commit (the registry's wait for a component giving way to the component's own wait for its
 * text) carries on the same wait rather than starting over.
 */
export function ContentLoading({ className }: { className?: string }) {
  return (
    <DelayedSkeleton
      data-slot="content-loading"
      aria-hidden
      className={cn("grid gap-2 py-0.5", className)}
    >
      <Skeleton className="h-3 w-11/12" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-3/5" />
    </DelayedSkeleton>
  );
}
