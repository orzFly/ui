import type { ContentSource } from "@orz/ui-content";
import type { FileSource } from "@orz/ui-content/attachment";
import type { ReactNode } from "react";

/**
 * What the app knows of an address `resolve` turned into a source, read during render: the
 * source as it stands, null when the app knows there is no such file, undefined while it is still
 * looking. Return `source` itself when there is nothing more to know, a failed lookup included.
 * Called as a hook in the component that draws the address, on every render: it may call hooks
 * (a query), always the same ones.
 */
export type SourceLookup = (
  href: string,
  source: ContentSource,
) => ContentSource | null | undefined;

/** How the file plugins turn an address into a source; one object serves all three. */
export type FileResolver = {
  /**
   * What the address alone says: the source to lay it out by, or null to leave it alone.
   * Synchronous and pure: whether a paragraph is a `<p>` is decided from it during render.
   */
  resolve: (href: string) => ContentSource | null;
  /** What the app knows of it now. Without it, `resolve`'s source is drawn as it is. */
  useSource?: SourceLookup;
};

/** What the plugins that draw a file as a link to it take besides; one object serves both. */
export type FileLinkOptions = {
  /**
   * What stands at the end of a file's link, such as `AttachmentLinkDownload`. Called while the app
   * is still looking the file up too, so the words after the link stay where they are once it is
   * found. Not called for a deleted or missing file, nor for one inside a link of the document's
   * own, which can hold no control.
   */
  action?: (file: FileSource) => ReactNode;
};

/** The lookup of a plugin given no `useSource`: `resolve`'s source is all there is. No hook. */
export const asResolved: SourceLookup = (_href, source) => source;

/**
 * The lookup a plugin calls, fixed when the plugin is made, so a component calls the same hooks
 * on every render.
 */
export function lookupOf(useSource: SourceLookup | undefined): SourceLookup {
  return useSource ?? asResolved;
}

/** Where a lookup stands, as the plugins draw it. */
export type Looked =
  /** Still looking: `resolve`'s file, marked `pending`. */
  | { state: "pending"; source: FileSource }
  /** The app knows there is no such file. */
  | { state: "missing" }
  | { state: "deleted"; source: FileSource }
  | { state: "found"; source: ContentSource };

/**
 * Sorts a lookup's answer. Inline text has nothing to load, so a lookup still running on it
 * draws the text `resolve` gave.
 */
export function looked(
  answer: ContentSource | null | undefined,
  resolved: ContentSource,
): Looked {
  if (answer === undefined) {
    return resolved.kind === "file"
      ? { state: "pending", source: { ...resolved, pending: true } }
      : { state: "found", source: resolved };
  }
  if (answer === null) return { state: "missing" };
  if (answer.kind === "file" && answer.deleted) {
    return { state: "deleted", source: answer };
  }
  return { state: "found", source: answer };
}

/** What a mark calls a source the lookup found nothing for. */
export function markName(resolved: ContentSource, href: string): string {
  if (resolved.kind === "file") return resolved.name;
  return resolved.title ?? href;
}
