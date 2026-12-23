import "#base/content.css";
import "#look/content.css";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import { partClass } from "./names.ts";

const LOADING = partClass("content-loading");
const LINE = partClass("content-loading-line");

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
      data-slot={slotOf("content-loading")}
      aria-hidden
      className={clsx(LOADING, className)}
    >
      <Skeleton className={LINE} />
      <Skeleton className={LINE} />
      <Skeleton className={LINE} />
    </DelayedSkeleton>
  );
}
