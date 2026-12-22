import "#base/content.css";
import "#look/content.css";
import { DelayedSkeleton, Skeleton } from "@orz/ui/components/skeleton";
import { partClass } from "./names.ts";

const SKELETON = partClass("content-image-skeleton");
const FILL = partClass("content-image-skeleton-fill");

/**
 * A picture's skeleton, filling the positioned box that holds the picture's place. Spans, as the
 * box may stand in a paragraph, a link or a button.
 */
export function ImageSkeleton() {
  return (
    <DelayedSkeleton asChild>
      <span aria-hidden className={SKELETON}>
        <Skeleton asChild>
          <span className={FILL} />
        </Skeleton>
      </span>
    </DelayedSkeleton>
  );
}
