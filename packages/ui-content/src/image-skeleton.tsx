import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { cn } from "@orz/ui/lib/utils";

/**
 * A picture's skeleton, filling the positioned box that holds the picture's place. Spans, as the
 * box may stand in a paragraph, a link or a button.
 */
export function ImageSkeleton({ className }: { className?: string }) {
  return (
    <DelayedSkeleton asChild>
      <span aria-hidden className={cn("absolute inset-0", className)}>
        <Skeleton asChild>
          <span className="block size-full" />
        </Skeleton>
      </span>
    </DelayedSkeleton>
  );
}
