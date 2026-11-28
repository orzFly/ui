import { Skeleton } from "@orz/ui/components/skeleton";
import { cn } from "@orz/ui/lib/utils";

/**
 * What a renderer draws while a file's contents are on their way: three lines of `Skeleton`,
 * fading in only once the wait is long enough to notice.
 *
 * The wait is an animation delay rather than a timer: a load that settles within it unmounts this
 * before it was ever seen, and nothing has to be cleared. Only the opacity moves, so reduced
 * motion has nothing to take away.
 */
export function ContentLoading({ className }: { className?: string }) {
  return (
    <div
      data-slot="content-loading"
      aria-hidden
      className={cn(
        "grid animate-in gap-2 fill-mode-backwards py-0.5 delay-500 fade-in",
        className,
      )}
    >
      <Skeleton className="h-3 w-11/12" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-3/5" />
    </div>
  );
}
