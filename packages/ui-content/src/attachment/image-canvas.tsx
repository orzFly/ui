import "#base/zoom-canvas.css";
import "#look/zoom-canvas.css";
import { slotOf } from "@orz/ui/names";
import { clsx } from "clsx";
import { useState } from "react";
import { partClass } from "../names.ts";
import type { ContentTitleBarSlot } from "../title-bar.tsx";
import type { ImageLook } from "./image-look.ts";
import { releaseWidth } from "./use-zoom-pan.ts";
import { useViewerImage } from "./viewer-image.ts";
import { ZoomCanvas } from "./zoom-canvas.tsx";

const STILL = partClass("zoom-canvas-still");

/**
 * The attachment viewer's image: a ZoomCanvas over an `<img>`, sized when it
 * loads, with the background and scaling choices in its zoom menu. Mount it
 * keyed by the image so paging starts every image at fit. An image that
 * fails to load is drawn as the browser draws it, its alt text and
 * broken-image icon being the error.
 */
export function ImageCanvas({
  src,
  alt,
  toolbar,
  look,
  onLookChange,
  className,
}: {
  src: string;
  alt: string;
  toolbar: ContentTitleBarSlot;
  look: ImageLook;
  onLookChange(look: ImageLook): void;
  className?: string;
}) {
  const viewer = useViewerImage();
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <img
        data-slot={slotOf("zoom-canvas-still")}
        src={src}
        alt={alt}
        className={clsx(STILL, className)}
      />
    );
  }

  return (
    <ZoomCanvas
      size={size}
      toolbar={toolbar}
      look={look}
      onLookChange={onLookChange}
      className={className}
      data-testid="image-canvas"
    >
      <img
        src={src}
        alt={alt}
        draggable={false}
        onError={() => {
          // Nothing to measure: back to the size a body that does not zoom
          // has, at once.
          if (viewer !== null) {
            viewer.lastHeight.current = null;
            releaseWidth(viewer.dialog, viewer.widening);
          }
          setFailed(true);
        }}
        onLoad={(e) =>
          setSize({
            width: e.currentTarget.naturalWidth,
            height: e.currentTarget.naturalHeight,
          })
        }
      />
    </ZoomCanvas>
  );
}
