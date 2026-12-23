import { type RefObject, useEffect, useState } from "react";
import type { Pointer } from "../example.tsx";
import { BASE } from "../router.tsx";
import { useSizes } from "../site-sizes.ts";
import { withoutPageParams } from "./demo-page-state.ts";

/**
 * A demo as the Drafting skin draws it: the page `drafting/` builds for it, in a frame, as a skin
 * turns looks off for a whole build. It opens where the reader was in the demo, and from then on
 * goes its own way; `frame` lets the page read where that was when it switches back.
 */
export function DraftingFrame({
  dir,
  title,
  pointer,
  frame,
}: {
  dir: string;
  title: string;
  pointer: Pointer | undefined;
  frame: RefObject<HTMLIFrameElement | null>;
}) {
  // Read once: given again, the address would load the frame afresh.
  const [src] = useState(
    () => `${BASE}drafting/demos/${dir}/${withoutPageParams(location.search)}`,
  );
  const sizes = useSizes();
  const followPointer = () => {
    const root = frame.current?.contentDocument?.documentElement;
    if (!root) return;
    const forced = pointer ?? document.documentElement.dataset.pointer;
    if (forced === undefined) delete root.dataset.pointer;
    else root.dataset.pointer = forced;
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: `sizes` is what the page's own data-pointer follows
  useEffect(followPointer, [pointer, sizes]);
  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      onLoad={followPointer}
      className="block h-full w-full bg-background"
    />
  );
}
