import "#base/content.css";
import "#look/content.css";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { clsx } from "clsx";
import { partClass } from "./names.ts";

const SKELETON = partClass("content-image-skeleton");
const FILL = partClass("content-image-skeleton-fill");

/**
 * A picture's skeleton, filling the positioned box that holds the picture's place. Spans, as the
 * box may stand in a paragraph, a link or a button.
 */
export function ImageSkeleton({ className }: { className?: string }) {
  return (
    <DelayedSkeleton asChild>
      <span aria-hidden className={clsx(SKELETON, className)}>
        <Skeleton asChild>
          <span className={FILL} />
        </Skeleton>
      </span>
    </DelayedSkeleton>
  );
}
