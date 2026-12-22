import { cn } from "@orz/ui/lib/utils";
import {
  type ComponentProps,
  type ReactNode,
  useCallback,
  useState,
} from "react";
import { ImageSkeleton } from "../image-skeleton.tsx";
import type { Dimensions } from "../types.ts";

/** What the picture's `<img>` takes from its place; nothing where the size is not known. */
export type PlacedImageProps = Pick<
  ComponentProps<"img">,
  "ref" | "width" | "height" | "loading" | "onLoad" | "onError"
>;

export type ImagePlaceProps = {
  /** The address the `<img>` loads; undefined while there is none to load, and the place is held. */
  src: string | undefined;
  /** The picture's natural size, or undefined where the app does not know it: then no place is held. */
  dimensions: Dimensions | undefined;
  /** What the picture shows, for as long as there is no `<img>` to say it. */
  alt?: string;
  /** Draws the `<img>`, with the props its place gives it. */
  children(image: PlacedImageProps): ReactNode;
};

const UNPLACED: PlacedImageProps = {};

/**
 * Holds the room a picture will take in a document, so that nothing below it moves when it
 * arrives. The picture loads once the reader scrolls near, a skeleton in its place until it is
 * there. Loaded, it is drawn at its own size, whatever `dimensions` said; one that fails leaves
 * its place, framed, around the browser's broken picture.
 *
 * Where `dimensions` is not known the `<img>` is drawn as it is and loads at once: one that
 * waited for the reader would only then take its room, and push away what they had scrolled to.
 */
export function ImagePlace({
  src,
  dimensions,
  alt,
  children,
}: ImagePlaceProps) {
  const [settled, setSettled] = useState<{ src: string; failed: boolean }>();
  // A server-rendered <img> can finish, or fail, before React listens for it.
  const ref = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img?.complete || src === undefined) return;
      if (img.naturalWidth > 0) setSettled({ src, failed: false });
      else img.decode().catch(() => setSettled({ src, failed: true }));
    },
    [src],
  );
  if (dimensions === undefined) return children(UNPLACED);

  const { width, height } = dimensions;
  const arrived = src !== undefined && settled?.src === src;
  const loaded = arrived && !settled.failed;
  const failed = arrived && settled.failed;
  return (
    <span
      data-slot="image-place"
      data-state={loaded ? "loaded" : failed ? "failed" : "waiting"}
      className={cn(
        // A block the picture's width, as preflight draws a bare <img>.
        "relative isolate block w-fit max-w-full",
        failed &&
          "rounded-item outline-1 outline-border -outline-offset-1 [&>:not(svg)]:absolute [&>:not(svg)]:inset-0 [&>:not(svg)]:size-full",
      )}
      {...(src === undefined && alt !== ""
        ? { role: "img", "aria-label": alt }
        : undefined)}
    >
      {!arrived && <ImageSkeleton className="-z-1" />}
      {/* Keeps the shape where no <img> does: there is none yet, or it is
          broken, which WebKit draws as a square where it has an alt. An
          <svg>, since it is sized as an <img> is: a box of that width would
          hold a grid column or a table cell open to it, and let go of it
          once the picture came. */}
      {(src === undefined || failed) && (
        <svg
          aria-hidden
          data-slot="image-place-spacer"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block h-auto max-w-full"
        />
      )}
      {src !== undefined &&
        children(
          loaded
            ? UNPLACED
            : {
                ref,
                width,
                height,
                loading: "lazy",
                onLoad: () => setSettled({ src, failed: false }),
                onError: () => setSettled({ src, failed: true }),
              },
        )}
    </span>
  );
}
