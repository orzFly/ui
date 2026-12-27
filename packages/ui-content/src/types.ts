import type { ComponentType } from "react";

/** A width and a height in px, both above zero. */
export type Dimensions = { width: number; height: number };

export type ContentSource =
  | {
      kind: "inline";
      text: string;
      lang?: string;
      /** A filename the text is known by, such as a fence's `title="…"`; a renderer may offer it as a download. */
      title?: string;
      /**
       * Whether a long block may be capped to scroll in its frame, behind Expand. Default true;
       * false where every line has to stay on the page, as for a review that annotates lines.
       */
      collapse?: boolean;
    }
  | {
      kind: "file";
      name: string;
      mime?: string;
      size?: number;
      /**
       * An image's natural size in CSS px, as an `<img>` of it reports: turned as its EXIF
       * orientation says. Given it, a document holds the image's place before it arrives and
       * loads it once the reader scrolls near; without it, the image takes no room until it is
       * there, and loads at once. Leave it out where the app does not know: an image of another
       * size is drawn at its own once it arrives, moving what is below it.
       */
      dimensions?: Dimensions;
      /**
       * Where the page shows the file in place: what an `<img>`, a player or a frame loads, and
       * where a link to it goes when the viewer gives no `viewHref`. It stands in for
       * `downloadUrl` and `rawUrl` when they are not given.
       */
      url?: string;
      /** Where Download saves the file from (`downloadUrlOf`). Default: `url`. */
      downloadUrl?: string;
      /**
       * Where the page's own scripts fetch the file's bytes (`rawUrlOf`): a renderer's text when
       * there is no `load`, a mail message's bytes, a hex dump. Default: `url`.
       */
      rawUrl?: string;
      /**
       * The text, for renderers that need it; `useSourceText` falls back to fetching `rawUrl`, else
       * `url`.
       */
      load?: (signal: AbortSignal) => Promise<string>;
      /**
       * The text itself, where the app has it already: a renderer draws it in its first frame, one
       * rendered on a server included, and neither calls `load` nor fetches anything.
       */
      text?: string;
      /**
       * Whether a card will cut the text, where the app knows: while it is on its way, the card is
       * then as tall as it will be, and nothing below moves when it comes. Default: whether `size`
       * is `LONG_TEXT_BYTES` or more, except for a message, whose size is mostly headers and
       * attachments, and a diagram, whose drawing its source does not tell.
       */
      long?: boolean;
      /**
       * The file was deleted. Links and embeds of it draw it struck through, as deleted, instead
       * of a link to nothing or a broken image.
       */
      deleted?: boolean;
      /**
       * The app's own key for the file, as its `AttachmentItem`s carry it: what `group` finds the
       * file by, and what tells the viewer two copies of one file are the same file.
       */
      key?: string | number;
      /**
       * The app is still looking the file up: draw it as far as its name and address tell, and
       * load nothing. Renderers draw it as they draw a file whose contents are on their way; the
       * viewer does not open it, and a link to it is its `url` as written.
       */
      pending?: boolean;
      /**
       * The page is shown without running its scripts, and has some: `htmlContent` frames it with
       * none, whatever its `sandbox` says, and says so over it. For an app that knows a page has
       * scripts and will not run them in place; a tab still shows what `viewHref` gives.
       */
      scriptsOff?: boolean;
      /**
       * What the document embedding the file says it shows, as an `<img>`'s alt: a markdown
       * image's alt text, say. An empty string says the picture adds nothing to the text around
       * it. Default: the file's name. The viewer names the file by its name, whatever this says.
       */
      alt?: string;
    };

/** "document": inside a flow of other content (a fence, an embed). "viewer": owns the surface. */
export type Placement = "document" | "viewer";

export type ContentProps = {
  source: ContentSource;
  placement: Placement;
  /**
   * Put on the renderer's root element. Decoration passes mark the element a source was
   * written as (an embedded `<img>`), and the class has to survive the swap to a renderer.
   */
  className?: string;
};

export type ContentDisplay = "block" | "inline";

/** What a renderer's component is handed: the source, its placement, and the renderers after it. */
export type ContentRendererProps = ContentProps & {
  Next: ComponentType<ContentProps>;
};

export type ContentRenderer = {
  name: string;
  /**
   * Synchronous and pure: decided from the descriptor alone. Layout decisions upstream
   * (a paragraph becoming a `<div>`) are made from it during render and must not flip
   * when data arrives later.
   */
  accepts(source: ContentSource, placement: Placement): boolean;
  /** "block" content cannot sit inside a `<p>`. Default "block". */
  display?: ContentDisplay;
} & (
  | {
      /** `Next` draws the same source with the renderers after this one. */
      Component: ComponentType<ContentRendererProps>;
      loadComponent?: never;
    }
  | {
      /**
       * The component, fetched the first time the renderer draws: an `import()` of a module
       * nothing else imports statically, so a bundler leaves it out of the entry chunk. Called
       * once per renderer object, and again only after it failed.
       */
      loadComponent: () => Promise<ComponentType<ContentRendererProps>>;
      Component?: never;
    }
);
